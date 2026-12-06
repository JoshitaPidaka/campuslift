"""Email-code login.

dev mode:      the API issues a 6-digit code, keeps only its hash, and signs its own session token.
supabase mode: the API asks Supabase Auth to email the code and to check it, then links the
               Supabase user to a local row by email and signs its own session token, so the
               website works the same in both modes. Supabase access tokens are accepted too.
"""

import hashlib
import hmac
import logging
import secrets
import time
from datetime import datetime, timedelta, timezone

import httpx
import jwt
from fastapi import Depends, Header, HTTPException, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from .config import get_settings
from .db import get_db
from .models import Document, LoginCode, User

log = logging.getLogger("campuslift.auth")
CODE_TTL = timedelta(minutes=10)
MAX_ATTEMPTS = 5


def _hash(code: str, email: str) -> str:
    key = get_settings().jwt_secret.encode()
    return hmac.new(key, f"{email}:{code}".encode(), hashlib.sha256).hexdigest()


def normalise_email(email: str) -> str:
    return email.strip().lower()


def check_domain(email: str) -> None:
    domain = get_settings().allowed_email_domain.strip().lower()
    if domain and not email.endswith("@" + domain):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"Use your @{domain} email.")


async def issue_code(db: AsyncSession, email: str) -> str:
    """Create a code. Throttled to one every 30 seconds per address."""
    recent = await db.scalar(
        select(LoginCode)
        .where(LoginCode.email == email, LoginCode.created_at > datetime.now(timezone.utc) - timedelta(seconds=30))
        .limit(1)
    )
    if recent:
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "Wait 30 seconds before asking for another code.")
    code = f"{secrets.randbelow(1_000_000):06d}"
    db.add(LoginCode(email=email, code_hash=_hash(code, email), expires_at=datetime.now(timezone.utc) + CODE_TTL))
    await db.commit()
    log.warning("Login code for %s: %s (dev mode only)", email, code)
    return code


async def verify_code(db: AsyncSession, email: str, code: str) -> None:
    row = await db.scalar(
        select(LoginCode)
        .where(LoginCode.email == email, LoginCode.used.is_(False))
        .order_by(LoginCode.created_at.desc())
        .limit(1)
    )
    if not row or row.expires_at < datetime.now(timezone.utc):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "That code has expired. Ask for a new one.")
    if row.attempts >= MAX_ATTEMPTS:
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "Too many tries. Ask for a new code.")
    row.attempts += 1
    if not hmac.compare_digest(row.code_hash, _hash(code.strip(), email)):
        await db.commit()
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "That code is not right. Check the latest email.")
    row.used = True
    await db.commit()


def sign_session(user: User) -> str:
    s = get_settings()
    payload = {"sub": user.id, "email": user.email, "iat": int(time.time()), "exp": int(time.time()) + s.session_days * 86400}
    return jwt.encode(payload, s.jwt_secret, algorithm="HS256")


async def get_or_create_user(db: AsyncSession, email: str, subject: str | None = None) -> User:
    user = await db.scalar(select(User).where(User.email == email))
    if not user:
        user = User(email=email, auth_subject=subject, is_admin=email in get_settings().admin_list)
        db.add(user)
        await db.commit()
        await db.refresh(user)
    elif subject and not user.auth_subject:
        user.auth_subject = subject
        await db.commit()
    await _student_by_email(db, user)
    return user


async def _student_by_email(db: AsyncSession, user: User) -> None:
    """A login code that reached a college inbox proves the person studies there."""
    domain = get_settings().student_email_domain.strip().lower()
    if not domain or not user.email.endswith("@" + domain):
        return
    doc = next((d for d in user.documents if d.kind == "college_id"), None)
    if doc and doc.status == "verified":
        return
    if not doc:
        doc = Document(user_id=user.id, kind="college_id", source="college_email")
        db.add(doc)
    doc.source, doc.status, doc.issuer, doc.review_note = "college_email", "verified", domain, ""
    doc.reviewed_at = datetime.now(timezone.utc)
    await db.commit()
    await db.refresh(user)


def _supabase_headers() -> dict[str, str]:
    s = get_settings()
    if not s.supabase_url or not s.supabase_anon_key:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Login is not set up yet. Add the Supabase URL and anon key.")
    return {"apikey": s.supabase_anon_key, "Content-Type": "application/json"}


async def supabase_send_code(email: str) -> None:
    """Ask Supabase Auth to email a one-time code (the email template must include {{ .Token }})."""
    headers = _supabase_headers()
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            r = await client.post(f"{get_settings().supabase_url}/auth/v1/otp", headers=headers, json={"email": email, "create_user": True})
    except httpx.HTTPError:
        log.exception("Supabase OTP request failed")
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "Could not send the code. Try again in a minute.")
    if r.status_code == 429:
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "Too many codes asked for. Wait a minute and try again.")
    if r.status_code >= 400:
        log.warning("Supabase OTP refused (%s): %s", r.status_code, r.text[:300])
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "Could not send the code. Try again in a minute.")


async def supabase_verify_code(email: str, code: str) -> str:
    """Check the code with Supabase Auth and return the Supabase user id."""
    headers = _supabase_headers()
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            r = await client.post(
                f"{get_settings().supabase_url}/auth/v1/verify",
                headers=headers,
                json={"type": "email", "email": email, "token": code.strip()},
            )
    except httpx.HTTPError:
        log.exception("Supabase verify request failed")
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "Could not check the code. Try again in a minute.")
    if r.status_code == 429:
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "Too many tries. Wait a minute and ask for a new code.")
    if r.status_code in (400, 401, 403, 404, 422):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "That code is not right or has expired. Check the latest email.")
    if r.status_code >= 400:
        log.warning("Supabase verify failed (%s): %s", r.status_code, r.text[:300])
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "Could not check the code. Try again in a minute.")
    return r.json()["user"]["id"]


_supabase_cache: dict[str, tuple[float, dict]] = {}


async def supabase_user(token: str) -> dict:
    """Ask Supabase who owns this access token. Cached for a minute."""
    hit = _supabase_cache.get(token)
    if hit and hit[0] > time.time():
        return hit[1]
    s = get_settings()
    async with httpx.AsyncClient(timeout=10) as client:
        r = await client.get(
            f"{s.supabase_url}/auth/v1/user",
            headers={"Authorization": f"Bearer {token}", "apikey": s.supabase_anon_key},
        )
    if r.status_code != 200:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Your session has ended. Log in again.")
    data = r.json()
    _supabase_cache[token] = (time.time() + 60, data)
    return data


async def user_from_token(token: str, db: AsyncSession) -> User:
    s = get_settings()
    try:
        payload = jwt.decode(token, s.jwt_secret, algorithms=["HS256"])
    except jwt.PyJWTError:
        if s.auth_mode == "supabase":  # a Supabase access token, e.g. from another client
            info = await supabase_user(token)
            return await get_or_create_user(db, normalise_email(info["email"]), info["id"])
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Your session has ended. Log in again.")
    user = await db.get(User, payload["sub"])
    if not user:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Account not found.")
    return user


async def current_user(
    authorization: str | None = Header(default=None), db: AsyncSession = Depends(get_db)
) -> User:
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "Log in to continue.")
    return await user_from_token(authorization.split(" ", 1)[1], db)


async def admin_user(user: User = Depends(current_user)) -> User:
    if not user.is_admin:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Admins only.")
    return user
