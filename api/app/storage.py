"""Where uploaded documents live.

Production: a private Supabase Storage bucket, reached with the service key, so files survive
redeploys. Development: a local folder. Document rows keep a reference: "sb:<key>" or a path.
"""

import logging
import mimetypes
from pathlib import Path

import httpx
from fastapi import HTTPException

from .config import get_settings

log = logging.getLogger("campuslift.storage")
BUCKET = "documents"


def _remote() -> bool:
    s = get_settings()
    return bool(s.supabase_url and s.supabase_service_key)


def _headers(content_type: str | None = None) -> dict[str, str]:
    key = get_settings().supabase_service_key
    h = {"Authorization": f"Bearer {key}", "apikey": key}
    if content_type:
        h["Content-Type"] = content_type
    return h


async def ensure_bucket() -> None:
    """Create the private bucket on first start; an existing bucket is fine."""
    if not _remote():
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
    if not _remote():
        path = Path(get_settings().storage_dir) / key
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_bytes(data)
        return str(path)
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


async def get(ref: str) -> tuple[bytes, str]:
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
