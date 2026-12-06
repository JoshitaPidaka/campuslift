"""Login with a one-time code sent to an email address or a mobile number.

dev mode:      the API issues a 6-digit code, keeps only its hash, and signs its own session token.
supabase mode: the API asks Supabase Auth to send the code (email, or SMS once a text-message
               provider is set up in Supabase) and to check it, then links the Supabase user to a
               local row and signs its own session token, so the website works the same in both
               modes. Supabase access tokens are accepted too.

Every session token carries the id of an AuthSession row: one per signed-in device, so people can
see their devices and sign the others out.
"""

import hashlib
import hmac
import logging
import re
import secrets
import time
from datetime import datetime, timedelta, timezone
from urllib.parse import unquote

import httpx
import jwt
from fastapi import Depends, Header, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from .config import get_settings
from .db import get_db
from .models import AuthSession, LoginCode, User

log = logging.getLogger("campuslift.auth")
CODE_TTL = timedelta(minutes=10)
MAX_ATTEMPTS = 5


def _hash(code: str, email: str) -> str:
    key = get_settings().jwt_secret.encode()
    return hmac.new(key, f"{email}:{code}".encode(), hashlib.sha256).hexdigest()


def normalise_email(email: str) -> str:
    return email.strip().lower()


def normalise_phone(raw: str) -> str:
    """A 10-digit Indian mobile number, from whatever the person typed."""
    d = "".join(ch for ch in raw if ch.isdigit())
    if len(d) == 12 and d.startswith("91"):
        d = d[2:]
    elif len(d) == 11 and d.startswith("0"):
        d = d[1:]
    if not re.fullmatch(r"[6-9]\d{9}", d):
        raise HTTPException(status.HTTP_400_BAD_REQUEST, "Enter a 10-digit Indian mobile number.")
    return d


def e164(phone: str) -> str:
    return "+91" + phone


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
    log.warning("Login code for %s: %s (dev mode only)", email.removeprefix("phone:"), code)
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
        where = "text message" if email.startswith("phone:") else "email"
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"That code is not right. Check the latest {where}.")
    row.used = True
    await db.commit()


def sign_session(user: User, sid: str | None = None) -> str:
    s = get_settings()
    payload = {"sub": user.id, "iat": int(time.time()), "exp": int(time.time()) + s.session_days * 86400}
    if sid:
        payload["sid"] = sid
    return jwt.encode(payload, s.jwt_secret, algorithm="HS256")


async def start_session(db: AsyncSession, user: User, request: Request) -> str:
    """Record the device and return a session token for it."""
    city = unquote(request.headers.get("x-vercel-ip-city") or "")  # Vercel adds this; empty locally
    row = AuthSession(user_id=user.id, user_agent=(request.headers.get("user-agent") or "")[:300], city=city[:80])
    db.add(row)
    await db.commit()
    return sign_session(user, row.id)


def token_sid(authorization: str | None) -> str | None:
    """The session id in an already-checked bearer token."""
    try:
        token = (authorization or "").split(" ", 1)[1]
        return jwt.decode(token, get_settings().jwt_secret, algorithms=["HS256"]).get("sid")
    except (IndexError, jwt.PyJWTError):
        return None


async def get_or_create_phone_user(db: AsyncSession, phone: str, subject: str | None = None) -> User:
    """The account that signs in with this mobile number. A number typed into an email account's
    profile was never checked, so it doesn't count; that person gets a separate account."""
    user = await db.scalar(select(User).where(User.phone == phone, User.phone_verified.is_(True)))
    if not user and subject:
        user = await db.scalar(select(User).where(User.auth_subject == subject))
    if not user:
        user = User(email=None, phone=phone, phone_verified=True, auth_subject=subject)
        db.add(user)
        await db.commit()
        await db.refresh(user)
    elif subject and not user.auth_subject:
        user.auth_subject = subject
        await db.commit()
    return user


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
    return user


def _supabase_headers() -> dict[str, str]:
    s = get_settings()
    if not s.supabase_url or not s.supabase_anon_key:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, "Login is not set up yet. Add the Supabase URL and anon key.")
    return {"apikey": s.supabase_anon_key, "Content-Type": "application/json"}


PHONE_OFF = "Text-message codes aren't switched on yet. Use your email for now."
_phone_cache: tuple[float, bool] | None = None


async def phone_login_enabled() -> bool:
    """Whether codes can go to a mobile number: in Supabase, once Phone sign-in has an SMS provider."""
    global _phone_cache
    s = get_settings()
    if s.auth_mode == "dev":
        return not s.is_production  # on screen locally; there's no SMS sender in dev mode
    if _phone_cache and _phone_cache[0] > time.time():
        return _phone_cache[1]
    on = False
    try:
        async with httpx.AsyncClient(timeout=8) as client:
            r = await client.get(f"{s.supabase_url}/auth/v1/settings", headers=_supabase_headers())
        on = bool(r.status_code == 200 and (r.json().get("external") or {}).get("phone"))
    except (httpx.HTTPError, ValueError, HTTPException):
        log.warning("Could not read Supabase auth settings")
    _phone_cache = (time.time() + 300, on)
    return on


async def supabase_send_code(email: str | None = None, phone: str | None = None) -> None:
    """Ask Supabase Auth to send a one-time code: by email (the template must include
    {{ .Token }}) or by text message to a 10-digit number."""
    headers = _supabase_headers()
    payload = {"email": email, "create_user": True} if email else {"phone": e164(phone or ""), "create_user": True}
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            r = await client.post(f"{get_settings().supabase_url}/auth/v1/otp", headers=headers, json=payload)
    except httpx.HTTPError:
        log.exception("Supabase OTP request failed")
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "Could not send the code. Try again in a minute.")
    if r.status_code == 429:
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "Too many codes asked for. Wait a minute and try again.")
    if r.status_code >= 400:
        log.warning("Supabase OTP refused (%s): %s", r.status_code, r.text[:300])
        if phone and r.status_code in (400, 422, 500):
            raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, PHONE_OFF)
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "Could not send the code. Try again in a minute.")


async def supabase_verify_code(code: str, email: str | None = None, phone: str | None = None) -> str:
    """Check the code with Supabase Auth and return the Supabase user id."""
    headers = _supabase_headers()
    payload = {"type": "email", "email": email} if email else {"type": "sms", "phone": e164(phone or "")}
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            r = await client.post(
                f"{get_settings().supabase_url}/auth/v1/verify",
                headers=headers,
                json={**payload, "token": code.strip()},
            )
    except httpx.HTTPError:
        log.exception("Supabase verify request failed")
        raise HTTPException(status.HTTP_502_BAD_GATEWAY, "Could not check the code. Try again in a minute.")
    if r.status_code == 429:
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, "Too many tries. Wait a minute and ask for a new code.")
    if r.status_code in (400, 401, 403, 404, 422):
        where = "email" if email else "text message"
        raise HTTPException(status.HTTP_400_BAD_REQUEST, f"That code is not right or has expired. Check the latest {where}.")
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
    if sid := payload.get("sid"):
        row = await db.get(AuthSession, sid)
        if not row or row.user_id != user.id or row.revoked_at:
            raise HTTPException(status.HTTP_401_UNAUTHORIZED, "You were signed out on this device. Log in again.")
        now = datetime.now(timezone.utc)
        if now - row.last_seen_at > timedelta(minutes=10):
            row.last_seen_at = now
            await db.commit()
    elif user.tokens_valid_after and payload.get("iat", 0) < user.tokens_valid_after.timestamp():
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "You were signed out on this device. Log in again.")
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
