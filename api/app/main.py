"""CampusLift API. Run with: uvicorn app.main:app --reload --port 8000"""

import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from . import models  # noqa: F401  (registers the tables)
from .config import get_settings
from .db import Base, engine
from .routers import account, bookings, live, rides, verify
from .seed import seed_demo
from .storage import ensure_bucket

logging.basicConfig(level=logging.INFO, format="%(levelname)s %(name)s: %(message)s")


@asynccontextmanager
async def lifespan(app: FastAPI):
    s = get_settings()
    if s.is_production and (problems := s.production_problems()):
        raise RuntimeError("Not starting in production. Fix: " + "; ".join(problems))
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)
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
