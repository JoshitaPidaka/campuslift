"""Where uploaded documents live.

- Supabase Storage (private bucket), when the service key is set.
- The database, on hosts without a lasting disk (Vercel) or in production without the key.
- A local folder in development.

Document rows keep a reference: "sb:<key>", "db:<key>" or a file path.
"""

import logging
import mimetypes
from pathlib import Path

import httpx
from fastapi import HTTPException

from .config import get_settings
from .db import SessionLocal
from .models import StoredFile

log = logging.getLogger("campuslift.storage")
BUCKET = "documents"


def _remote() -> bool:
    s = get_settings()
    return bool(s.supabase_url and s.supabase_service_key)


def _backend() -> str:
    s = get_settings()
    if s.storage != "auto":
        return s.storage
    if _remote():
        return "supabase"
    return "db" if (s.serverless or s.is_production) else "local"


def _headers(content_type: str | None = None) -> dict[str, str]:
    key = get_settings().supabase_service_key
    h = {"Authorization": f"Bearer {key}", "apikey": key}
    if content_type:
        h["Content-Type"] = content_type
    return h


async def ensure_bucket() -> None:
    """Create the private bucket on first start; an existing bucket is fine."""
    if _backend() != "supabase":
        return
    s = get_settings()
    try:
        async with httpx.AsyncClient(timeout=15) as client:
            r = await client.post(
                f"{s.supabase_url}/storage/v1/bucket",
                headers=_headers("application/json"),
                json={"id": BUCKET, "name": BUCKET, "public": False, "file_size_limit": 5 * 1024 * 1024},
            )
        if r.status_code >= 300 and "already exists" not in r.text.lower():
            log.warning("Could not create the storage bucket (%s): %s", r.status_code, r.text[:200])
    except httpx.HTTPError:
        log.exception("Storage bucket check failed")


async def put(key: str, data: bytes, content_type: str) -> str:
    backend = _backend()
    if backend == "local":
        path = Path(get_settings().storage_dir) / key
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        return str(path)
    if backend == "db":
        async with SessionLocal() as db:
            await db.merge(StoredFile(key=key, content_type=content_type, data=data))
            await db.commit()
        return f"db:{key}"
    try:
        async with httpx.AsyncClient(timeout=30) as client:
            r = await client.post(
                f"{get_settings().supabase_url}/storage/v1/object/{BUCKET}/{key}",
                headers={**_headers(content_type), "x-upsert": "true"},
                content=data,
            )
    except httpx.HTTPError:
        log.exception("Upload to storage failed")
        raise HTTPException(502, "Could not save the file. Try again.")
    if r.status_code >= 300:
        log.warning("Storage refused the upload (%s): %s", r.status_code, r.text[:200])
        raise HTTPException(502, "Could not save the file. Try again.")
    return f"sb:{key}"


async def remove(ref: str) -> None:
    """Delete a stored file. Best effort: a file that is already gone is fine."""
    try:
        if ref.startswith("db:"):
            async with SessionLocal() as db:
                f = await db.get(StoredFile, ref[3:])
                if f:
                    await db.delete(f)
                    await db.commit()
        elif ref.startswith("sb:"):
            if _remote():
                async with httpx.AsyncClient(timeout=30) as client:
                    await client.delete(f"{get_settings().supabase_url}/storage/v1/object/{BUCKET}/{ref[3:]}", headers=_headers())
        elif ref:
            Path(ref).unlink(missing_ok=True)
    except (httpx.HTTPError, OSError):
        log.exception("Could not delete a stored file")


async def get(ref: str) -> tuple[bytes, str]:
    if ref.startswith("db:"):
        async with SessionLocal() as db:
            f = await db.get(StoredFile, ref[3:])
        if not f:
            raise HTTPException(404, "File not found.")
        return f.data, f.content_type
    if ref.startswith("sb:"):
        if not _remote():
            raise HTTPException(404, "File not found.")
        try:
            async with httpx.AsyncClient(timeout=30) as client:
                r = await client.get(f"{get_settings().supabase_url}/storage/v1/object/{BUCKET}/{ref[3:]}", headers=_headers())
        except httpx.HTTPError:
            raise HTTPException(502, "Could not open the file. Try again.")
        if r.status_code != 200:
            raise HTTPException(404, "File not found.")
        return r.content, r.headers.get("content-type", "application/octet-stream")
    path = Path(ref)
    if not path.is_file():
        raise HTTPException(404, "File not found.")
    return path.read_bytes(), mimetypes.guess_type(path.name)[0] or "application/octet-stream"
