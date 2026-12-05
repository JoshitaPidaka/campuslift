from collections.abc import AsyncIterator
from uuid import uuid4

from sqlalchemy.engine import make_url
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase
from sqlalchemy.pool import NullPool

from .config import get_settings


def _make_engine():
    s = get_settings()
    url = make_url(s.database_url)
    connect_args: dict = {}
    if url.port == 6543:
        # Supabase's transaction pooler hands each transaction to any server connection,
        # so asyncpg must not reuse prepared statements across them.
        connect_args = {"statement_cache_size": 0, "prepared_statement_name_func": lambda: f"__cl_{uuid4().hex}__"}
        url = url.update_query_dict({"prepared_statement_cache_size": "0"})
    if s.serverless:
        # Functions are frozen between requests; a fresh connection per request is the safe choice.
        return create_async_engine(url, poolclass=NullPool, connect_args=connect_args)
    return create_async_engine(
        url, pool_pre_ping=True, pool_size=5, max_overflow=5, pool_recycle=1800, connect_args=connect_args
    )


engine = _make_engine()
SessionLocal = async_sessionmaker(engine, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


async def get_db() -> AsyncIterator[AsyncSession]:
    async with SessionLocal() as session:
        yield session
