"""Login, profile, vehicle, the home summary and notifications."""

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from .. import auth
from ..common import ACTIVE, local_now, next_occurrence, today
from ..config import get_settings
from ..db import get_db
from ..mailer import send_code
from ..models import Booking, Notification, RideRequest, Trip, User, Vehicle
from ..schemas import CodeIn, EmailIn, ProfileIn, VehicleIn, booking_out, trip_out, user_private

router = APIRouter()


@router.get("/auth/config")
async def auth_config():
    s = get_settings()
    return {
        "mode": s.auth_mode,
        "supabase_url": s.supabase_url if s.auth_mode == "supabase" else "",
        "supabase_anon_key": s.supabase_anon_key if s.auth_mode == "supabase" else "",
        "email_domain": s.allowed_email_domain,
    }


@router.post("/auth/code")
async def request_code(body: EmailIn, db: AsyncSession = Depends(get_db)):
    email = auth.normalise_email(body.email)
    auth.check_domain(email)
    if get_settings().auth_mode == "supabase":
        await auth.supabase_send_code(email)
        return {"sent": True, "dev_code": None}
    code = await auth.issue_code(db, email)
    sent = await send_code(email, code)
    if get_settings().is_production:
        if not sent:
            raise HTTPException(503, "Could not send the email. Try again in a minute.")
        return {"sent": True, "dev_code": None}
    # Locally, without a mail provider, the code is shown on screen so the flow can be tried.
    return {"sent": sent, "dev_code": None if sent else code}


@router.post("/auth/verify")
async def verify(body: CodeIn, db: AsyncSession = Depends(get_db)):
    email = auth.normalise_email(body.email)
    auth.check_domain(email)
    if get_settings().auth_mode == "supabase":
        subject = await auth.supabase_verify_code(email, body.code)
        user = await auth.get_or_create_user(db, email, subject)
    else:
        await auth.verify_code(db, email, body.code)
        user = await auth.get_or_create_user(db, email)
    return {"token": auth.sign_session(user), "user": user_private(user)}


class LinkIn(BaseModel):
    access_token: str = Field(min_length=20, max_length=4000)


@router.post("/auth/link")
async def link_login(body: LinkIn, db: AsyncSession = Depends(get_db)):
    """The email's log-in link (Supabase) lands on the site with an access token; swap it for a session."""
    if get_settings().auth_mode != "supabase":
        raise HTTPException(400, "Log in with the code from your email.")
    info = await auth.supabase_user(body.access_token)
    email = auth.normalise_email(info.get("email") or "")
    auth.check_domain(email)
    user = await auth.get_or_create_user(db, email, info["id"])
    return {"token": auth.sign_session(user), "user": user_private(user)}


@router.get("/me")
async def me(user: User = Depends(auth.current_user)):
    return user_private(user)


@router.put("/me")
async def update_me(body: ProfileIn, user: User = Depends(auth.current_user), db: AsyncSession = Depends(get_db)):
    for field in ("name", "phone", "gender", "programme", "women_only", "emergency_name", "emergency_phone"):
        setattr(user, field, getattr(body, field).strip() if isinstance(getattr(body, field), str) else getattr(body, field))
    if body.women_only and user.gender != "woman":
        user.women_only = False
    if body.accept_terms and not user.terms_accepted_at:
        user.terms_accepted_at = datetime.now(timezone.utc)
    db.add(user)
    await db.commit()
    await db.refresh(user)
    return user_private(user)


@router.put("/me/vehicle")
async def set_vehicle(body: VehicleIn, user: User = Depends(auth.current_user), db: AsyncSession = Depends(get_db)):
    v = user.vehicle or Vehicle(user_id=user.id, make_model="", plate="")
    v.make_model, v.colour = body.make_model.strip(), body.colour.strip()
    v.plate = body.plate.strip().upper().replace(" ", "")
    db.add(v)
    await db.commit()
    await db.refresh(user)
    return user_private(user)


@router.get("/me/summary")
async def summary(user: User = Depends(auth.current_user), db: AsyncSession = Depends(get_db)):
    """What the welcome card on the home screen says: the next ride either way, and what needs a reply."""
    d0 = today()
    bookings = (
        await db.scalars(
            select(Booking)
            .join(Trip)
            .where(
                or_(Booking.rider_id == user.id, Trip.driver_id == user.id),
                Booking.ride_date >= d0,
                Booking.status.in_(ACTIVE),
            )
            .order_by(Booking.ride_date, Booking.pickup_time)
        )
    ).all()
    as_rider = next((b for b in bookings if b.rider_id == user.id), None)
    waiting = [b for b in bookings if b.trip.driver_id == user.id and b.status == "requested"]
    driving = [b for b in bookings if b.trip.driver_id == user.id and b.status in ("confirmed", "riding")]

    my_trips = (await db.scalars(select(Trip).where(Trip.driver_id == user.id, Trip.status == "open"))).all()
    upcoming = sorted(
        ((next_occurrence(t, d0), t) for t in my_trips if next_occurrence(t, d0)), key=lambda x: (x[0], x[1].depart_time)
    )
    open_requests = (
        await db.scalars(
            select(RideRequest).where(RideRequest.rider_id == user.id, RideRequest.status == "open", RideRequest.ride_date >= d0)
        )
    ).all()
    unread = len(
        (await db.scalars(select(Notification.id).where(Notification.user_id == user.id, Notification.read.is_(False)))).all()
    )
    nxt = None
    if upcoming:
        d, t = upcoming[0]
        nxt = {"date": d, "trip": trip_out(t, with_route=False), "depart_time": t.depart_time.strftime("%H:%M")}
    return {
        "now": local_now().isoformat(),
        "rider_booking": booking_out(as_rider, user) if as_rider else None,
        "driver_next": nxt,
        "driver_waiting": [booking_out(b, user) for b in waiting],
        "driver_confirmed": [booking_out(b, user) for b in driving],
        "open_requests": len(open_requests),
        "unread": unread,
    }


@router.get("/notifications")
async def notifications(user: User = Depends(auth.current_user), db: AsyncSession = Depends(get_db)):
    rows = (
        await db.scalars(
            select(Notification).where(Notification.user_id == user.id).order_by(Notification.created_at.desc()).limit(40)
        )
    ).all()
    return [
        {"id": n.id, "kind": n.kind, "title": n.title, "body": n.body, "link": n.link, "read": n.read, "created_at": n.created_at}
        for n in rows
    ]


@router.post("/notifications/read")
async def mark_read(user: User = Depends(auth.current_user), db: AsyncSession = Depends(get_db)):
    await db.execute(update(Notification).where(Notification.user_id == user.id).values(read=True))
    await db.commit()
    return {"ok": True}


