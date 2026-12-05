"""CampusLift API. Run with: uvicorn app.main:app --reload --port 8000"""

import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.engine import make_url

from . import models  # noqa: F401  (registers the tables)
from .config import get_settings
from .db import Base, engine
from .routers import account, bookings, live, rides, verify
from .seed import seed_demo
from .storage import ensure_bucket

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")
log = logging.getLogger("campuslift")


@asynccontextmanager
async def lifespan(app: FastAPI):
    s = get_settings()
    if s.is_production and (problems := s.production_problems()):
        raise RuntimeError("Not starting in production. Fix: " + "; ".join(problems))
    url = make_url(s.database_url)
    log.info("Database: %s on %s:%s", url.database, url.host, url.port or 5432)
    try:
        async with engine.begin() as conn:
            await conn.run_sync(Base.metadata.create_all)
    except (OSError, asyncio.TimeoutError) as e:
        raise RuntimeError(
            f"Can't reach the database at {url.host}:{url.port or 5432}. "
            "Check the CL_DATABASE_URL line in api/.env (only one such line, file named .env, not .env.txt)."
        ) from e
    await ensure_bucket()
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

for r in (account.router, rides.router, bookings.router, verify.router, live.router):
    app.include_router(r, prefix="/api")


@app.get("/api/health")
async def health():
    s = get_settings()
    return {"ok": True, "env": s.env, "auth": s.auth_mode, "digilocker": s.digilocker_mode}
