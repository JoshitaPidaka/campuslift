"""Document verification: DigiLocker (API Setu OAuth with PKCE) and manual uploads checked by an admin.

Sandbox mode stands in for DigiLocker until the API Setu partner account is approved: the web app
shows a clearly marked practice consent screen and the API records sample issued documents.
Switching CL_DIGILOCKER_MODE to "live" with the client id and secret uses the real service.
"""

import base64
import hashlib
import random
import secrets
from datetime import date, datetime, timedelta, timezone
from urllib.parse import urlencode

import httpx
from fastapi import APIRouter, Depends, File, Form, HTTPException, Request, UploadFile
from fastapi.responses import Response
from pydantic import BaseModel
from sqlalchemy import delete, select
from sqlalchemy.orm import selectinload
from sqlalchemy.ext.asyncio import AsyncSession

from .. import storage
from ..auth import admin_user, current_user
from ..config import get_settings
from ..db import get_db
from ..models import DigilockerSession, Document, User
from ..realtime import notify
from ..schemas import ReviewIn, document_out, user_private
from ..screening import KIND_NAMES as KINDS
from ..screening import forget_details, screen, screening_out

router = APIRouter()

DIGILOCKER_KINDS = ("aadhaar", "driving_licence", "vehicle_rc", "insurance")
# DigiLocker document type codes for the issued documents we accept
DOCTYPES = {"ADHAR": "aadhaar", "DRVLC": "driving_licence", "RVCER": "vehicle_rc", "INSPL": "insurance", "MIPOL": "insurance"}
MAX_UPLOAD = 4 * 1024 * 1024  # Vercel functions accept request bodies up to 4.5 MB
TYPES = {"application/pdf": ".pdf", "image/jpeg": ".jpg", "image/png": ".png", "image/webp": ".webp"}


def _mask(number: str) -> str:
    n = "".join(ch for ch in number.upper() if ch.isalnum())
    return ("•••• " + n[-4:]) if len(n) > 4 else n


def _last4(masked_or_number: str) -> str:
    return "".join(ch for ch in masked_or_number.upper() if ch.isalnum())[-4:]


VERDICT_NOTE = {"looks_good": "AI check: looks good", "needs_attention": "AI check: needs a closer look", "reject_suggested": "AI check: likely a problem"}


async def _upsert(db: AsyncSession, user: User, kind: str, **fields) -> Document:
    doc = await db.scalar(select(Document).where(Document.user_id == user.id, Document.kind == kind))
    if not doc:
        doc = Document(user_id=user.id, kind=kind, source=fields.get("source", "upload"))
        db.add(doc)
    for k, v in fields.items():
        setattr(doc, k, v)
    doc.created_at = datetime.now(timezone.utc)
    doc.reviewed_at = datetime.now(timezone.utc) if fields.get("status") == "verified" else None
    return doc


@router.get("/verify")
async def status(user: User = Depends(current_user)):
    s = get_settings()
    return {
        "digilocker_mode": s.digilocker_mode,
        "ai_check": s.screening_provider != "off",
        "documents": [document_out(d) for d in user.documents],
        "kinds": KINDS,
        "user": user_private(user),
    }


# ---------- DigiLocker ----------


class StartIn(BaseModel):
    return_to: str = "/app/verify"


@router.post("/verify/digilocker/start")
async def digilocker_start(body: StartIn, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    s = get_settings()
    if s.digilocker_mode == "off":
        raise HTTPException(400, "DigiLocker isn't connected yet. Upload your licence and RC instead.")
    await db.execute(delete(DigilockerSession).where(DigilockerSession.created_at < datetime.now(timezone.utc) - timedelta(hours=1)))
    state, verifier = secrets.token_urlsafe(24), secrets.token_urlsafe(64)[:96]
    db.add(DigilockerSession(state=state, user_id=user.id, code_verifier=verifier))
    await db.commit()
    if s.digilocker_mode == "sandbox":
        return {"mode": "sandbox", "url": f"/verify/digilocker/sandbox?state={state}"}
    if not s.digilocker_client_id:
        raise HTTPException(503, "DigiLocker is not set up yet. Upload your documents instead.")
    challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).rstrip(b"=").decode()
    q = urlencode(
        {
            "response_type": "code",
            "client_id": s.digilocker_client_id,
            "redirect_uri": s.digilocker_redirect_uri,
            "state": state,
            "code_challenge": challenge,
            "code_challenge_method": "S256",
        }
    )
    return {"mode": "live", "url": f"{s.digilocker_base}/1/authorize?{q}"}


class CallbackIn(BaseModel):
    state: str
    code: str = ""
    share: list[str] = list(DIGILOCKER_KINDS)  # sandbox only: what the student ticked on the consent screen


@router.post("/verify/digilocker/callback")
async def digilocker_callback(body: CallbackIn, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    s = get_settings()
    sess = await db.get(DigilockerSession, body.state)
    if not sess or sess.user_id != user.id or sess.created_at < datetime.now(timezone.utc) - timedelta(minutes=15):
        raise HTTPException(400, "This DigiLocker link has expired. Start again.")
    await db.delete(sess)

    added: list[Document] = []
    if s.digilocker_mode == "sandbox":
        rnd = random.Random(user.id)
        samples = {
            "aadhaar": (f"{rnd.randint(2000, 9999)}{rnd.randint(1000, 9999)}{rnd.randint(1000, 9999)}", "UIDAI", None),
            "driving_licence": (f"AP{rnd.randint(10, 40)}{date.today().year - rnd.randint(1, 4)}{rnd.randint(1000000, 9999999)}", "Transport Department, Andhra Pradesh", date.today().replace(year=date.today().year + 15)),
            "vehicle_rc": (f"AP{rnd.randint(10, 40)}{rnd.choice('ABCDEFGH')}{rnd.choice('ABCDEFGH')}{rnd.randint(1000, 9999)}", "Transport Department, Andhra Pradesh", date.today().replace(year=date.today().year + 12)),
            "insurance": (f"POL{rnd.randint(10**8, 10**9 - 1)}", "Sample General Insurance", date.today() + timedelta(days=rnd.randint(90, 360))),
        }
        for kind in body.share:
            if kind not in samples:
                continue
            number, issuer, valid = samples[kind]
            added.append(
                await _upsert(
                    db, user, kind, source="digilocker", status="verified", number_masked=_mask(number),
                    issuer=f"{issuer} (sandbox)", valid_till=valid, digilocker_uri=f"sandbox/{kind}", review_note="", file_path="",
                )
            )
    else:
        async with httpx.AsyncClient(timeout=20) as c:
            tok = await c.post(
                f"{s.digilocker_base}/1/token",
                data={
                    "grant_type": "authorization_code",
                    "code": body.code,
                    "client_id": s.digilocker_client_id,
                    "client_secret": s.digilocker_client_secret,
                    "redirect_uri": s.digilocker_redirect_uri,
                    "code_verifier": sess.code_verifier,
                },
            )
            if tok.status_code != 200:
                raise HTTPException(400, "DigiLocker did not accept the sign-in. Try again.")
            access = tok.json()["access_token"]
            files = await c.get(f"{s.digilocker_base}/2/files/issued", headers={"Authorization": f"Bearer {access}"})
        if files.status_code != 200:
            raise HTTPException(502, "Could not read your DigiLocker documents. Try again.")
        for item in files.json().get("items", []):
            kind = DOCTYPES.get(item.get("doctype", ""))
            if not kind:
                continue
            uri = item.get("uri", "")
            added.append(
                await _upsert(
                    db, user, kind, source="digilocker", status="verified",
                    number_masked=_mask(uri.split("-")[-1] if "-" in uri else uri), issuer=item.get("issuer", "")[:120],
                    valid_till=None, digilocker_uri=uri[:200], review_note="", file_path="",
                )
            )
    if not added:
        await db.commit()
        raise HTTPException(404, "No Aadhaar, driving licence or RC was found in that DigiLocker account.")
    await notify(db, user.id, "verified", "Documents verified with DigiLocker", ", ".join(KINDS[d.kind] for d in added), "/app/verify")
    await db.commit()
    await db.refresh(user)
    return {"added": [document_out(d) for d in added], "user": user_private(user)}


# ---------- uploads ----------


@router.post("/verify/upload")
async def upload(
    request: Request,
    kind: str = Form(...),
    number: str = Form(default="", max_length=40),
    file: UploadFile = File(...),
    user: User = Depends(current_user),
    db: AsyncSession = Depends(get_db),
):
    if kind not in KINDS:
        raise HTTPException(400, "Unknown document type.")
    if kind == "aadhaar":
        number = "".join(ch for ch in number if ch.isdigit())[-4:]  # only ever the last four digits
        if len(number) != 4:
            raise HTTPException(400, "Type the last 4 digits of your Aadhaar.")
    ext = TYPES.get(file.content_type or "")
    if not ext:
        raise HTTPException(400, "Upload a PDF, JPG, PNG or WebP.")
    data = await file.read(MAX_UPLOAD + 1)
    if len(data) > MAX_UPLOAD:
        raise HTTPException(400, "Keep the file under 4 MB.")
    ref = await storage.put(f"{user.id}/{kind}-{secrets.token_hex(6)}{ext}", data, file.content_type or "application/octet-stream")
    doc = await _upsert(
        db, user, kind, source="upload", status="pending", number_masked=_mask(number), issuer="",
        valid_till=None, digilocker_uri="", review_note="", file_path=ref,
    )
    await db.flush()
    # Claude takes a first look (if switched on); the admin still decides.
    check = await screen(db, doc, user, typed_last4=_last4(number), oidc_token=request.headers.get("x-vercel-oidc-token"))
    body = f"{KINDS[kind]} from {user.name or user.email or user.phone}"
    if check and check.status == "done" and check.verdict in VERDICT_NOTE:
        body += f" · {VERDICT_NOTE[check.verdict]}"
    admins = (await db.scalars(select(User.id).where(User.is_admin.is_(True)))).all()
    for a in admins:
        await notify(db, a, "review", "A document needs review", body, "/admin/documents")
    await db.commit()
    await db.refresh(user)
    return {"document": document_out(doc), "user": user_private(user)}


@router.get("/verify/documents/{doc_id}/file")
async def document_file(doc_id: str, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    doc = await db.get(Document, doc_id)
    if not doc or not doc.file_path or (doc.user_id != user.id and not user.is_admin):
        raise HTTPException(404, "File not found.")
    data, media_type = await storage.get(doc.file_path)
    return Response(data, media_type=media_type, headers={"Cache-Control": "private, no-store"})


# ---------- admin review ----------


@router.get("/admin/documents")
async def review_queue(status: str = "pending", admin: User = Depends(admin_user), db: AsyncSession = Depends(get_db)):
    rows = (
        await db.scalars(
            select(Document).options(selectinload(Document.user)).where(Document.status == status).order_by(Document.created_at).limit(100)
        )
    ).all()
    return [_queued(d) for d in rows]


def _queued(d: Document) -> dict:
    u = d.user
    return {
        **document_out(d),
        "user": {"id": u.id, "name": u.name, "email": u.email, "phone": u.phone, "plate": u.vehicle.plate if u.vehicle else ""},
        "screening": screening_out(d, for_admin=True),
    }


@router.post("/admin/documents/{doc_id}/screen")
async def rescreen(doc_id: str, request: Request, admin: User = Depends(admin_user), db: AsyncSession = Depends(get_db)):
    doc = await db.scalar(select(Document).options(selectinload(Document.user)).where(Document.id == doc_id))
    if not doc or not doc.file_path:
        raise HTTPException(404, "Document not found.")
    row = await screen(db, doc, doc.user, typed_last4=_last4(doc.number_masked), oidc_token=request.headers.get("x-vercel-oidc-token"), by_admin=True)
    if row is None:
        raise HTTPException(400, "The AI check is off. See DEPLOY.md to switch it on.")
    await db.commit()
    return _queued(doc)


@router.post("/admin/documents/{doc_id}/review")
async def review(doc_id: str, body: ReviewIn, admin: User = Depends(admin_user), db: AsyncSession = Depends(get_db)):
    doc = await db.get(Document, doc_id)
    if not doc:
        raise HTTPException(404, "Document not found.")
    doc.status, doc.review_note, doc.reviewed_at = body.status, body.note.strip(), datetime.now(timezone.utc)
    forget_details(doc)
    if doc.kind == "aadhaar" and body.status == "verified" and doc.file_path:
        # Once checked, the Aadhaar image itself isn't kept: only "verified" and the last four digits.
        await storage.remove(doc.file_path)
        doc.file_path = ""
    title = f"{KINDS[doc.kind]} verified" if body.status == "verified" else f"{KINDS[doc.kind]} needs another look"
    await notify(db, doc.user_id, "review", title, body.note.strip(), "/app/verify")
    await db.commit()
    return document_out(doc)


@router.get("/admin/stats")
async def stats(admin: User = Depends(admin_user), db: AsyncSession = Depends(get_db)):
    from sqlalchemy import func

    from ..models import Booking, Trip

    async def count(model, *where):
        return await db.scalar(select(func.count()).select_from(model).where(*where)) or 0

    return {
        "people": await count(User, User.is_demo.is_(False)),
        "open_trips": await count(Trip, Trip.status == "open"),
        "bookings": await count(Booking),
        "completed": await count(Booking, Booking.status == "completed"),
        "pending_documents": await count(Document, Document.status == "pending"),
    }
