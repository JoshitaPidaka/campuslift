"""Booking a seat and the ride itself: request, accept, OTP start, check out, rating, SOS."""

import asyncio
import secrets
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from ..auth import current_user
from ..common import ACTIVE, add_minutes, occurs_on, seats_left, today
from ..config import get_settings
from ..db import SessionLocal, get_db
from ..models import Booking, RideRequest, Trip, User
from ..realtime import clear_location, get_location, hub, notify, save_location
from ..schemas import RATING_TAGS, RIDER_DOCS, BookingIn, OtpIn, RatingIn, booking_out, doc_status, user_public

router = APIRouter()


async def _load(db: AsyncSession, booking_id: str, user: User) -> Booking:
    b = await db.get(Booking, booking_id)
    if not b or user.id not in (b.rider_id, b.trip.driver_id):
        raise HTTPException(404, "Booking not found.")
    return b


async def _push(b: Booking) -> None:
    """Both people see the new status at once."""
    msg = {"type": "booking", "booking_id": b.id, "status": b.status}
    await hub.send_many({b.rider_id, b.trip.driver_id}, msg)


@router.post("/bookings")
async def request_seat(body: BookingIn, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    if not (user.name and user.terms_accepted_at):
        raise HTTPException(403, "Finish your profile first.")
    if get_settings().require_rider_verification and doc_status(user, RIDER_DOCS) != "verified":
        raise HTTPException(403, "Verify your Aadhaar before booking.")
    if not body.accept_terms:
        raise HTTPException(400, "Accept the rider terms to request a seat.")
    trip = await db.get(Trip, body.trip_id)
    if not trip or not occurs_on(trip, body.ride_date) or body.ride_date < today():
        raise HTTPException(404, "This ride does not run on that day.")
    if trip.driver_id == user.id:
        raise HTTPException(400, "You cannot book your own ride.")
    if trip.women_only and user.gender != "woman":
        raise HTTPException(403, "This ride is for women riders only.")
    pin = next((p for p in trip.pins if p.id == body.pin_id), None)
    if not pin:
        raise HTTPException(400, "Pick one of the driver's pickup points.")
    if await seats_left(db, trip, body.ride_date) <= 0:
        raise HTTPException(409, "The seat has just been taken.")
    dup = await db.scalar(
        select(Booking.id).where(
            Booking.rider_id == user.id, Booking.trip_id == trip.id, Booking.ride_date == body.ride_date, Booking.status.in_(ACTIVE)
        )
    )
    if dup:
        raise HTTPException(409, "You have already asked for this seat.")

    b = Booking(
        trip_id=trip.id, rider_id=user.id, pin_id=pin.id, ride_date=body.ride_date, fare=pin.fare,
        pickup_label=pin.label, pickup_time=add_minutes(trip.depart_time, pin.offset_min), message=body.message.strip(),
    )
    db.add(b)
    await db.flush()
    await notify(
        db, trip.driver_id, "seat_request", f"{user_public(user)['first']} asked for your seat",
        f"Pickup at {pin.label}, {b.pickup_time:%H:%M} on {b.ride_date:%a %d %b}.", f"/app/rides/{b.id}",
    )
    # A request the rider had posted for that day is now covered.
    for r in (await db.scalars(select(RideRequest).where(RideRequest.rider_id == user.id, RideRequest.ride_date == body.ride_date, RideRequest.status == "open"))).all():
        r.status = "matched"
    await db.commit()
    await db.refresh(b)
    await _push(b)
    if trip.driver.is_demo:
        asyncio.create_task(_demo_driver_accepts(b.id))
    return booking_out(b, user)


@router.get("/bookings")
async def my_bookings(user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    rows = (
        await db.scalars(
            select(Booking).join(Trip).where(or_(Booking.rider_id == user.id, Trip.driver_id == user.id))
            .order_by(Booking.ride_date.desc(), Booking.pickup_time.desc()).limit(60)
        )
    ).all()
    return [booking_out(b, user) for b in rows]


@router.get("/bookings/{booking_id}")
async def booking_detail(booking_id: str, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    b = await _load(db, booking_id, user)
    out = booking_out(b, user)
    out["live"] = await get_location(db, b.id)
    if out["role"] == "driver":
        out["rider_phone"] = b.rider.phone if b.status in ("confirmed", "riding") else ""
    else:
        out["driver_phone"] = b.trip.driver.phone if b.status in ("confirmed", "riding") else ""
    return out


async def _confirm(db: AsyncSession, b: Booking) -> None:
    if await seats_left(db, b.trip, b.ride_date) <= 0:
        raise HTTPException(409, "The seat is already given to someone else.")
    b.status = "confirmed"
    b.responded_at = b.responded_at or datetime.now(timezone.utc)
    b.otp = f"{secrets.randbelow(10_000):04d}"
    # One seat: any other requests for the same day are declined.
    others = (
        await db.scalars(
            select(Booking).where(Booking.trip_id == b.trip_id, Booking.ride_date == b.ride_date, Booking.status == "requested", Booking.id != b.id)
        )
    ).all()
    for o in others:
        o.status = "declined"
        await notify(db, o.rider_id, "declined", "The seat went to someone else", "Search again, there may be another ride.", "/app/find")
    await notify(
        db, b.rider_id, "confirmed", "Ride confirmed",
        f"{user_public(b.trip.driver)['first']} picks you up at {b.pickup_label}, {b.pickup_time:%H:%M}.", f"/app/rides/{b.id}",
    )


@router.post("/bookings/{booking_id}/accept")
async def accept(booking_id: str, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    b = await _load(db, booking_id, user)
    if b.trip.driver_id != user.id or b.status != "requested":
        raise HTTPException(400, "Only a waiting request can be accepted.")
    await _confirm(db, b)
    await db.commit()
    await _push(b)
    return booking_out(b, user)


@router.post("/bookings/{booking_id}/decline")
async def decline(booking_id: str, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    b = await _load(db, booking_id, user)
    if b.trip.driver_id != user.id or b.status != "requested":
        raise HTTPException(400, "Only a waiting request can be declined.")
    b.status = "declined"
    b.responded_at = datetime.now(timezone.utc)
    await notify(db, b.rider_id, "declined", "Your request was declined", "Search again, there may be another ride.", "/app/find")
    await db.commit()
    await _push(b)
    return booking_out(b, user)


@router.post("/bookings/{booking_id}/cancel")
async def cancel(booking_id: str, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    b = await _load(db, booking_id, user)
    if b.status not in ("requested", "confirmed"):
        raise HTTPException(400, "This ride can no longer be cancelled.")
    b.status = "cancelled"
    b.cancelled_by = "rider" if user.id == b.rider_id else "driver"
    other = b.trip.driver_id if user.id == b.rider_id else b.rider_id
    await notify(db, other, "cancelled", f"{user_public(user)['first']} cancelled", f"{b.pickup_label}, {b.pickup_time:%H:%M} on {b.ride_date:%a %d %b}.", "/app/rides")
    await db.commit()
    await _push(b)
    return booking_out(b, user)


@router.post("/bookings/{booking_id}/start")
async def start(booking_id: str, body: OtpIn, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    """The driver types the rider's 4-digit code at pickup. Sample drivers let the rider do it to try the flow."""
    b = await _load(db, booking_id, user)
    is_driver = b.trip.driver_id == user.id
    if not (is_driver or b.trip.driver.is_demo):
        raise HTTPException(403, "Your driver starts the ride with your code.")
    if b.status != "confirmed":
        raise HTTPException(400, "This ride is not waiting for pickup.")
    if not body.helmet_checked:
        raise HTTPException(400, "Both of you need helmets on before the ride starts.")
    if not secrets.compare_digest(body.otp, b.otp):
        raise HTTPException(400, "That code does not match. Ask the rider to read it again.")
    b.status = "riding"
    b.started_at, b.helmet_checked = datetime.now(timezone.utc), True
    await notify(db, b.rider_id, "riding", "On the way", f"Heading to {b.trip.to_label}. Share your trip from the ride screen.", f"/app/rides/{b.id}")
    await db.commit()
    await _push(b)
    if b.trip.driver.is_demo:
        asyncio.create_task(_demo_drive(b.id, to_end=True))
    return booking_out(b, user)


@router.post("/bookings/{booking_id}/complete")
async def complete(booking_id: str, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    """Check out: either person can end the ride once it has started."""
    b = await _load(db, booking_id, user)
    if b.status != "riding":
        raise HTTPException(400, "Only a ride in progress can be checked out.")
    b.status = "completed"
    await clear_location(db, b.id)
    other = b.trip.driver_id if user.id == b.rider_id else b.rider_id
    await notify(db, other, "completed", "Ride checked out", f"₹{b.fare} cost share for {b.ride_date:%a %d %b}.", f"/app/rides/{b.id}")
    await db.commit()
    await _push(b)
    return booking_out(b, user)


@router.post("/bookings/{booking_id}/rate")
async def rate(booking_id: str, body: RatingIn, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    b = await _load(db, booking_id, user)
    if b.rider_id != user.id or b.status != "completed":
        raise HTTPException(400, "Rate a ride after you check out.")
    b.rider_rating = body.rating
    b.rating_tags = [t for t in dict.fromkeys(body.tags) if t in RATING_TAGS]
    await db.commit()
    return booking_out(b, user)


class SosIn(BaseModel):
    booking_id: str | None = None
    lat: float | None = None
    lng: float | None = None


@router.post("/safety/sos")
async def sos(body: SosIn, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    """Alerts the admins with the last position. The app also opens the phone dialer for 112."""
    where = f"{body.lat:.5f}, {body.lng:.5f}" if body.lat is not None and body.lng is not None else "location not shared"
    admins = (await db.scalars(select(User.id).where(User.is_admin.is_(True)))).all()
    for a in admins:
        await notify(db, a, "sos", f"SOS from {user.name or user.email}", f"Phone {user.phone or 'not given'} · {where}", f"/app/rides/{body.booking_id}" if body.booking_id else "")
    await db.commit()
    return {"alerted": len(admins), "emergency_number": "112", "contact": {"name": user.emergency_name, "phone": user.emergency_phone}}


# ---------- sample drivers, so the whole flow can be tried before real drivers join ----------


async def _demo_driver_accepts(booking_id: str) -> None:
    await asyncio.sleep(4)
    async with SessionLocal() as db:
        b = await db.get(Booking, booking_id)
        if not b or b.status != "requested":
            return
        try:
            await _confirm(db, b)
        except HTTPException:
            return
        await db.commit()
        await _push(b)
    asyncio.create_task(_demo_drive(booking_id, to_end=False))


async def _demo_drive(booking_id: str, to_end: bool) -> None:
    """Moves the sample driver along the real route: to the pickup pin, then on to the destination."""
    async with SessionLocal() as db:
        b = await db.get(Booking, booking_id)
        if not b:
            return
        coords, cum = b.trip.route_coords, b.trip.route_cum_km
        total, frac = cum[-1] or 1, b.pin.frac if b.pin else 0
        rider, driver = b.rider_id, b.trip.driver_id
        duration = b.trip.duration_min
    pin_km = total * frac
    start_km, end_km = (pin_km, total) if to_end else (max(0.0, pin_km - min(3.0, pin_km)), pin_km)
    steps = 40 if to_end else 25
    for s in range(steps + 1):
        km = start_km + (end_km - start_km) * s / steps
        i = next((j for j, c in enumerate(cum) if c >= km), len(cum) - 1)
        left_km = end_km - km
        async with SessionLocal() as db:
            msg = await save_location(
                db, booking_id, coords[i][1], coords[i][0], "to_destination" if to_end else "to_pickup",
                max(0, round(left_km / total * duration)),
            )
        await hub.send_many({rider, driver}, msg)
        await asyncio.sleep(1.5)
        async with SessionLocal() as db:
            st = await db.scalar(select(Booking.status).where(Booking.id == booking_id))
        if st not in (("riding",) if to_end else ("confirmed",)):
            return
