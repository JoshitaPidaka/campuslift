"""Safety centre: reports, pickup zones and trust profiles."""

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ..auth import current_user
from ..db import get_db
from ..models import Booking, Report, User
from ..realtime import notify
from ..schemas import user_public
from ..trust import trust, zone_out, zones

router = APIRouter()

CATEGORIES = {
    "pickup": "Pickup problem",
    "late": "Late or no-show",
    "unsafe_riding": "Unsafe riding",
    "harassment": "Harassment or abuse",
    "fare": "Disagreement about the fare",
    "account": "Account or documents",
    "app": "Something in the app",
    "other": "Something else",
}
STATUS_LABEL = {"open": "Open", "in_progress": "In progress", "resolved": "Resolved"}


def report_out(r: Report, for_admin: bool = False) -> dict:
    out = {
        "id": r.id,
        "case": f"CL-{r.number}",
        "category": r.category,
        "category_label": CATEGORIES.get(r.category, r.category),
        "priority": r.priority,
        "body": r.body,
        "booking_id": r.booking_id,
        "status": r.status,
        "admin_note": r.admin_note,
        "created_at": r.created_at,
        "updated_at": r.updated_at,
    }
    if for_admin:
        out["user"] = {**user_public(r.user), "email": r.user.email or "", "phone": r.user.phone}
    return out


class ReportIn(BaseModel):
    category: str = Field(pattern="^(" + "|".join(CATEGORIES) + ")$")
    priority: str = Field(default="normal", pattern="^(normal|urgent)$")
    body: str = Field(min_length=10, max_length=2000)
    booking_id: str | None = None


@router.post("/safety/reports")
async def create_report(body: ReportIn, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    if body.booking_id:
        b = await db.get(Booking, body.booking_id)
        if not b or user.id not in (b.rider_id, b.trip.driver_id):
            raise HTTPException(400, "Pick one of your own rides.")
    r = Report(user_id=user.id, category=body.category, priority=body.priority, body=body.body.strip(), booking_id=body.booking_id)
    db.add(r)
    await db.flush()
    await db.refresh(r)
    admins = (await db.scalars(select(User.id).where(User.is_admin.is_(True)))).all()
    title = ("Urgent report " if body.priority == "urgent" else "New report ") + f"CL-{r.number}"
    for a in admins:
        await notify(db, a, "report", title, f"{CATEGORIES[body.category]} from {user.name or 'a member'}", "/admin/reports")
    await db.commit()
    return report_out(r)


@router.get("/safety/reports")
async def my_reports(user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    rows = (await db.scalars(select(Report).where(Report.user_id == user.id).order_by(Report.created_at.desc()).limit(30))).all()
    return [report_out(r) for r in rows]


@router.get("/safety/categories")
async def categories():
    return [{"value": k, "label": v} for k, v in CATEGORIES.items()]


@router.get("/safety/zones")
async def pickup_zones(user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    return [zone_out(z) for z in await zones(db)]


@router.get("/me/trust")
async def my_trust(user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    return await trust(db, user.id)


@router.get("/users/{user_id}/trust")
async def member_trust(user_id: str, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    member = await db.get(User, user_id)
    if not member:
        raise HTTPException(404, "Member not found.")
    return {"member": user_public(member), **(await trust(db, user_id))}
