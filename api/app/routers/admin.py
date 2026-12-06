"""The admin console: figures, reports, pickup zones and members. Document review lives in verify.py."""

from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from ..auth import admin_user
from ..db import get_db
from ..models import Booking, Document, PickupZone, Report, RideRequest, Trip, User
from ..realtime import notify
from ..schemas import DRIVER_DOCS, ID_DOCS, doc_status, user_public
from ..trust import zone_out, zones
from .safety import STATUS_LABEL, report_out

router = APIRouter(prefix="/admin")


@router.get("/overview")
async def overview(admin: User = Depends(admin_user), db: AsyncSession = Depends(get_db)):
    async def count(model, *where):
        return await db.scalar(select(func.count()).select_from(model).where(*where)) or 0

    week = datetime.now(timezone.utc) - timedelta(days=7)
    members = (await db.scalars(select(User).where(User.is_demo.is_(False)))).all()
    return {
        "members": len(members),
        "new_this_week": sum(1 for u in members if u.created_at and u.created_at >= week),
        "verified_drivers": sum(1 for u in members if doc_status(u, DRIVER_DOCS) == "verified"),
        "verified_ids": sum(1 for u in members if doc_status(u, ID_DOCS) == "verified"),
        "open_trips": await count(Trip, Trip.status == "open"),
        "open_requests": await count(RideRequest, RideRequest.status == "open"),
        "bookings": await count(Booking),
        "bookings_this_week": await count(Booking, Booking.created_at >= week),
        "completed": await count(Booking, Booking.status == "completed"),
        "pending_documents": await count(Document, Document.status == "pending"),
        "open_reports": await count(Report, Report.status != "resolved"),
        "urgent_reports": await count(Report, Report.status != "resolved", Report.priority == "urgent"),
    }


# ---------- reports ----------


@router.get("/reports")
async def reports(status: str = "active", admin: User = Depends(admin_user), db: AsyncSession = Depends(get_db)):
    q = select(Report).order_by(Report.priority.desc(), Report.created_at.desc()).limit(100)
    if status == "active":
        q = q.where(Report.status != "resolved")
    elif status in STATUS_LABEL:
        q = q.where(Report.status == status)
    return [report_out(r, for_admin=True) for r in (await db.scalars(q)).all()]


class ReportUpdate(BaseModel):
    status: str = Field(pattern="^(open|in_progress|resolved)$")
    admin_note: str = Field(default="", max_length=2000)


@router.post("/reports/{report_id}")
async def update_report(report_id: str, body: ReportUpdate, admin: User = Depends(admin_user), db: AsyncSession = Depends(get_db)):
    r = await db.get(Report, report_id)
    if not r:
        raise HTTPException(404, "Report not found.")
    changed = r.status != body.status or r.admin_note != body.admin_note.strip()
    r.status, r.admin_note = body.status, body.admin_note.strip()
    if changed:
        await notify(
            db, r.user_id, "report", f"CL-{r.number}: {STATUS_LABEL[r.status].lower()}",
            r.admin_note or "Our team updated your report.", "/app/safety",
        )
    await db.commit()
    await db.refresh(r)
    return report_out(r, for_admin=True)


# ---------- pickup zones ----------


class ZoneIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    note: str = Field(default="", max_length=200)
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    approved: bool = True


@router.get("/zones")
async def list_zones(admin: User = Depends(admin_user), db: AsyncSession = Depends(get_db)):
    return [zone_out(z) for z in await zones(db)]


@router.post("/zones")
async def add_zone(body: ZoneIn, admin: User = Depends(admin_user), db: AsyncSession = Depends(get_db)):
    z = PickupZone(name=body.name.strip(), note=body.note.strip(), lat=body.lat, lng=body.lng, approved=body.approved)
    db.add(z)
    await db.commit()
    return zone_out(z)


@router.put("/zones/{zone_id}")
async def edit_zone(zone_id: str, body: ZoneIn, admin: User = Depends(admin_user), db: AsyncSession = Depends(get_db)):
    z = await db.get(PickupZone, zone_id)
    if not z:
        raise HTTPException(404, "Zone not found.")
    z.name, z.note, z.lat, z.lng, z.approved = body.name.strip(), body.note.strip(), body.lat, body.lng, body.approved
    await db.commit()
    return zone_out(z)


@router.delete("/zones/{zone_id}")
async def delete_zone(zone_id: str, admin: User = Depends(admin_user), db: AsyncSession = Depends(get_db)):
    z = await db.get(PickupZone, zone_id)
    if z:
        await db.delete(z)
        await db.commit()
    return {"ok": True}


# ---------- members ----------


@router.get("/members")
async def members(q: str = Query(default="", max_length=80), admin: User = Depends(admin_user), db: AsyncSession = Depends(get_db)):
    stmt = select(User).where(User.is_demo.is_(False)).order_by(User.created_at.desc()).limit(100)
    if q.strip():
        like = f"%{q.strip()}%"
        stmt = stmt.where(or_(User.name.ilike(like), User.email.ilike(like), User.phone.ilike(like)))
    rows = (await db.scalars(stmt)).all()
    return [
        {
            **user_public(u),
            "email": u.email or "",
            "phone": u.phone,
            "is_admin": u.is_admin,
            "created_at": u.created_at,
            "id_status": doc_status(u, ID_DOCS),
            "driver_status": doc_status(u, DRIVER_DOCS),
            "pending": sum(1 for d in u.documents if d.status == "pending"),
        }
        for u in rows
    ]
