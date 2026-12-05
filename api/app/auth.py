"""Email-code login.

dev mode:      the API issues a 6-digit code, keeps only its hash, and signs its own session token.
supabase mode: the web app signs in with Supabase Auth (email OTP); the API checks the access
               token with the Supabase project and links it to a local user row by email.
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
from .models import LoginCode, User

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
    return user


_supabase_cache: dict[str, tuple[float, dict]] = {}


async def _supabase_user(token: str) -> dict:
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
    if s.auth_mode == "supabase":
        info = await _supabase_user(token)
        return await get_or_create_user(db, normalise_email(info["email"]), info["id"])
    try:
        payload = jwt.decode(token, s.jwt_secret, algorithms=["HS256"])
    except jwt.PyJWTError:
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
