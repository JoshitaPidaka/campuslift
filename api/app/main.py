"""CampusLift API. Run with: uvicorn app.main:app --reload --port 8000"""

import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from sqlalchemy import text
from sqlalchemy.engine import make_url

from . import models  # noqa: F401  (registers the tables)
from .config import get_settings
from .db import Base, engine
from .routers import account, admin, bookings, live, rides, safety, verify
from .screening import provider_status
from .seed import seed_demo
from .storage import ensure_bucket

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
log = logging.getLogger("campuslift")

_ready = False
_ready_lock = asyncio.Lock()


async def _lock_public_tables(conn) -> None:
    """On Supabase, tables in `public` are reachable through its Data API with the public key.
    The API is the only way in, so turn on row-level security (no policies) for our tables."""
    rows = await conn.execute(
        text("select tablename from pg_tables where schemaname = 'public' and tableowner = current_user and not rowsecurity")
    )
    for (name,) in rows.all():
        await conn.execute(text(f'alter table public."{name}" enable row level security'))


# Columns added after the first release. create_all only creates missing tables, so existing
# databases get these here. Every statement is safe to run again.
UPGRADES = [
    "alter table users alter column email drop not null",
    "alter table users add column if not exists phone_verified boolean not null default false",
    "alter table users add column if not exists date_of_birth date",
    "alter table users add column if not exists prefs json not null default '{}'",
    "alter table users add column if not exists tokens_valid_after timestamptz",
    "create index if not exists ix_users_phone on users (phone)",
    "alter table trips add column if not exists fare_negotiable boolean not null default false",
    "alter table trips add column if not exists features json not null default '[]'",
    "alter table bookings add column if not exists rating_tags json not null default '[]'",
    "alter table bookings add column if not exists responded_at timestamptz",
    "alter table bookings add column if not exists started_at timestamptz",
    "alter table bookings add column if not exists helmet_checked boolean not null default false",
    "alter table ride_requests add column if not exists fare_negotiable boolean not null default true",
    "alter table bookings add column if not exists cancelled_by varchar(10) not null default ''",
]


async def prepare() -> None:
    """Check settings and create missing tables. Runs once per server process (or function instance)."""
    global _ready
    if _ready:
        return
    async with _ready_lock:
        if _ready:
            return
        s = get_settings()
        if s.is_production and (problems := s.production_problems()):
            raise RuntimeError("Not starting in production. Fix: " + "; ".join(problems))
        url = make_url(s.database_url)
        log.info("Database: %s on %s:%s", url.database, url.host, url.port or 5432)
        try:
            async with engine.begin() as conn:
                await conn.run_sync(Base.metadata.create_all)
                for sql in UPGRADES:
                    await conn.execute(text(sql))
                if "supabase" in (url.host or ""):
                    await _lock_public_tables(conn)
        except (OSError, asyncio.TimeoutError) as e:
            raise RuntimeError(
                f"Can't reach the database at {url.host}:{url.port or 5432}. "
                "Check the CL_DATABASE_URL line in api/.env (only one such line, file named .env, not .env.txt)."
            ) from e
        await ensure_bucket()
        _ready = True


@asynccontextmanager
async def lifespan(app: FastAPI):
    s = get_settings()
    task = None
    if not s.serverless:
        await prepare()
        # Sample rides are for trying the app locally; a public site never shows them.
        task = asyncio.create_task(seed_demo()) if s.seed_demo and not s.is_production else None
    yield
    if task and not task.done():
        task.cancel()
    await engine.dispose()


app = FastAPI(title="CampusLift API", version="1.0.0", lifespan=lifespan, docs_url="/api/docs", openapi_url="/api/openapi.json")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in get_settings().cors_origins.split(",") if o.strip()],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def ensure_prepared(request: Request, call_next):
    # On Vercel each function instance prepares itself on its first request.
    if not _ready and request.url.path != "/api/health":
        try:
            await prepare()
        except Exception as e:
            log.exception("Start-up failed")
            msg = str(e) if isinstance(e, RuntimeError) else "The server could not start."
            return JSONResponse({"detail": "The server had a problem. Try again in a moment.", "startup": msg}, status_code=503)
    return await call_next(request)


for r in (account.router, rides.router, bookings.router, verify.router, live.router, safety.router, admin.router):
    app.include_router(r, prefix="/api")


@app.get("/api/health")
async def health(request: Request):
    s = get_settings()
    out = {"ok": True, "env": s.env, "auth": s.auth_mode, "digilocker": s.digilocker_mode}
    out["ai_check"] = provider_status(request.headers.get("x-vercel-oidc-token"))
    if s.is_production:
        out["problems"] = s.production_problems()
    try:
        async with engine.connect() as conn:
            await conn.execute(text("select 1"))
        out["database"] = "ok"
    except Exception as e:  # report the kind of failure, never the connection string
        out["ok"] = False
        out["database"] = type(e).__name__ + (": " + str(e)[:120] if "password" not in str(e).lower() else "")
    return out
