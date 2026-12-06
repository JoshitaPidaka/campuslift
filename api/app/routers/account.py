"""Login, profile, vehicle, the home summary and notifications."""

from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Header, HTTPException, Request
from fastapi.encoders import jsonable_encoder
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from sqlalchemy import or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession

from .. import auth
from ..common import ACTIVE, local_now, next_occurrence, today
from ..config import get_settings
from ..db import get_db
from ..mailer import send_code
from ..models import AuthSession, Booking, Document, Notification, Report, RideRequest, Trip, User, Vehicle
from ..schemas import CodeIn, LoginIn, ProfileIn, VehicleIn, age_on, booking_out, ride_request_out, trip_out, user_private

router = APIRouter()


@router.get("/auth/config")
async def auth_config():
    s = get_settings()
    return {
        "mode": s.auth_mode,
        "supabase_url": s.supabase_url if s.auth_mode == "supabase" else "",
        "supabase_anon_key": s.supabase_anon_key if s.auth_mode == "supabase" else "",
        "email_domain": s.allowed_email_domain,
        "phone": await auth.phone_login_enabled(),
    }


@router.post("/auth/code")
async def request_code(body: LoginIn, db: AsyncSession = Depends(get_db)):
    s = get_settings()
    if body.phone:
        phone = auth.normalise_phone(body.phone)
        if s.auth_mode == "supabase":
            await auth.supabase_send_code(phone=phone)
            return {"sent": True, "dev_code": None}
        if s.is_production:
            raise HTTPException(503, auth.PHONE_OFF)
        # Locally there's no text-message sender: the code is shown on screen
        return {"sent": False, "dev_code": await auth.issue_code(db, "phone:" + phone)}
    email = auth.normalise_email(body.email or "")
    auth.check_domain(email)
    if s.auth_mode == "supabase":
        await auth.supabase_send_code(email=email)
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
async def verify(body: CodeIn, request: Request, db: AsyncSession = Depends(get_db)):
    supabase = get_settings().auth_mode == "supabase"
    if body.phone:
        phone = auth.normalise_phone(body.phone)
        if supabase:
            user = await auth.get_or_create_phone_user(db, phone, await auth.supabase_verify_code(body.code, phone=phone))
        else:
            await auth.verify_code(db, "phone:" + phone, body.code)
            user = await auth.get_or_create_phone_user(db, phone)
    else:
        email = auth.normalise_email(body.email or "")
        auth.check_domain(email)
        if supabase:
            user = await auth.get_or_create_user(db, email, await auth.supabase_verify_code(body.code, email=email))
        else:
            await auth.verify_code(db, email, body.code)
            user = await auth.get_or_create_user(db, email)
    return {"token": await auth.start_session(db, user, request), "user": user_private(user)}


class LinkIn(BaseModel):
    access_token: str = Field(min_length=20, max_length=4000)


@router.post("/auth/link")
async def link_login(body: LinkIn, request: Request, db: AsyncSession = Depends(get_db)):
    """The email's log-in link (Supabase) lands on the site with an access token; swap it for a session."""
    if get_settings().auth_mode != "supabase":
        raise HTTPException(400, "Log in with the code from your email.")
    info = await auth.supabase_user(body.access_token)
    email = auth.normalise_email(info.get("email") or "")
    auth.check_domain(email)
    user = await auth.get_or_create_user(db, email, info["id"])
    return {"token": await auth.start_session(db, user, request), "user": user_private(user)}


@router.post("/auth/logout")
async def logout(authorization: str | None = Header(default=None), db: AsyncSession = Depends(get_db)):
    """Sign this device out. Works with an expired or already-revoked token too."""
    if sid := auth.token_sid(authorization):
        row = await db.get(AuthSession, sid)
        if row and not row.revoked_at:
            row.revoked_at = datetime.now(timezone.utc)
            await db.commit()
    return {"ok": True}


@router.get("/me")
async def me(user: User = Depends(auth.current_user)):
    return user_private(user)


@router.put("/me")
async def update_me(body: ProfileIn, user: User = Depends(auth.current_user), db: AsyncSession = Depends(get_db)):
    if body.date_of_birth and body.date_of_birth != user.date_of_birth:
        if user.date_of_birth:
            raise HTTPException(400, "Your date of birth can't be changed here. Write to support from the Safety centre.")
        age = age_on(body.date_of_birth, today())
        if age is None or age < 18:
            raise HTTPException(400, "You need to be 18 or older to use CampusLift.")
        if age > 100:
            raise HTTPException(400, "Check the year of your date of birth.")
        user.date_of_birth = body.date_of_birth
    if not user.date_of_birth:
        raise HTTPException(400, "Add your date of birth. You need to be 18 or older to use CampusLift.")
    fields = ["name", "gender", "programme", "women_only", "emergency_name", "emergency_phone"]
    if not user.phone_verified:  # a number someone signed in with stays as it is
        fields.append("phone")
    for field in fields:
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




# ---------- devices, privacy and trust ----------


def _device(ua: str) -> str:
    """"Chrome on Android" from a user-agent string, roughly."""
    u = ua.lower()
    browser = next((n for k, n in (("edg/", "Edge"), ("opr/", "Opera"), ("samsungbrowser", "Samsung Internet"), ("firefox", "Firefox"), ("chrome", "Chrome"), ("crios", "Chrome"), ("safari", "Safari")) if k in u), "Browser")
    system = next((n for k, n in (("android", "Android"), ("iphone", "iPhone"), ("ipad", "iPad"), ("windows", "Windows"), ("mac os", "Mac"), ("cros", "Chromebook"), ("linux", "Linux")) if k in u), "")
    return f"{browser} on {system}" if system else browser


@router.get("/me/sessions")
async def sessions(
    user: User = Depends(auth.current_user), authorization: str | None = Header(default=None), db: AsyncSession = Depends(get_db)
):
    current = auth.token_sid(authorization)
    rows = (
        await db.scalars(
            select(AuthSession)
            .where(AuthSession.user_id == user.id, AuthSession.revoked_at.is_(None))
            .order_by(AuthSession.last_seen_at.desc())
            .limit(20)
        )
    ).all()
    now = datetime.now(timezone.utc)
    return [
        {
            "id": r.id,
            "device": _device(r.user_agent),
            "city": r.city,
            "last_seen_at": r.last_seen_at,
            "created_at": r.created_at,
            "current": r.id == current,
            "stale": r.id != current and (now - r.last_seen_at).days >= 2,
        }
        for r in rows
    ]


@router.post("/me/sessions/{session_id}/revoke")
async def revoke_session(session_id: str, user: User = Depends(auth.current_user), db: AsyncSession = Depends(get_db)):
    row = await db.get(AuthSession, session_id)
    if not row or row.user_id != user.id:
        raise HTTPException(404, "That device isn't signed in.")
    row.revoked_at = row.revoked_at or datetime.now(timezone.utc)
    await db.commit()
    return {"ok": True}


@router.post("/me/sessions/revoke-others")
async def revoke_others(
    user: User = Depends(auth.current_user), authorization: str | None = Header(default=None), db: AsyncSession = Depends(get_db)
):
    current = auth.token_sid(authorization)
    now = datetime.now(timezone.utc)
    rows = (await db.scalars(select(AuthSession).where(AuthSession.user_id == user.id, AuthSession.revoked_at.is_(None)))).all()
    n = 0
    for r in rows:
        if r.id != current:
            r.revoked_at, n = now, n + 1
    user.tokens_valid_after = now  # older sign-ins without a device record stop working too
    await db.commit()
    return {"signed_out": n}


class PrefsIn(BaseModel):
    location_sharing: bool


@router.put("/me/prefs")
async def set_prefs(body: PrefsIn, user: User = Depends(auth.current_user), db: AsyncSession = Depends(get_db)):
    user.prefs = {**(user.prefs or {}), "location_sharing": body.location_sharing}
    await db.commit()
    await db.refresh(user)
    return user_private(user)


@router.get("/me/export")
async def export(user: User = Depends(auth.current_user), db: AsyncSession = Depends(get_db)):
    """Everything CampusLift holds about this person, as a JSON file."""
    trips = (await db.scalars(select(Trip).where(Trip.driver_id == user.id))).all()
    bookings = (await db.scalars(select(Booking).where(Booking.rider_id == user.id))).all()
    requests = (await db.scalars(select(RideRequest).where(RideRequest.rider_id == user.id))).all()
    reports = (await db.scalars(select(Report).where(Report.user_id == user.id))).all()
    devices = (await db.scalars(select(AuthSession).where(AuthSession.user_id == user.id))).all()
    docs = (await db.scalars(select(Document).where(Document.user_id == user.id))).all()
    data = {
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "profile": user_private(user),
        "documents": [
            {"kind": d.kind, "status": d.status, "number": d.number_masked, "uploaded_at": d.created_at, "note": d.review_note}
            for d in docs
        ],
        "rides_offered": [trip_out(t, with_route=False) for t in trips],
        "seats_booked": [booking_out(b, user) for b in bookings],
        "ride_requests": [ride_request_out(r) for r in requests],
        "reports": [{"case": f"CL-{r.number}", "category": r.category, "status": r.status, "text": r.body, "reply": r.admin_note, "created_at": r.created_at} for r in reports],
        "devices": [{"device": _device(d.user_agent), "city": d.city, "signed_in": d.created_at, "last_seen": d.last_seen_at, "signed_out": d.revoked_at} for d in devices],
    }
    return JSONResponse(
        content=jsonable_encoder(data),
        headers={"Content-Disposition": 'attachment; filename="campuslift-my-data.json"'},
    )
