"""Live updates for signed-in screens: a WebSocket where the host allows it, polling otherwise."""

import json
import time
from datetime import datetime, timedelta, timezone

from fastapi import APIRouter, Depends, HTTPException, WebSocket, WebSocketDisconnect
from pydantic import BaseModel, Field
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from ..auth import current_user, user_from_token
from ..db import SessionLocal, get_db
from ..models import Booking, LiveLocation, Notification, Trip, User
from ..realtime import hub, location_out, save_location

router = APIRouter()


async def driver_location(db: AsyncSession, driver_id: str, booking_id: str, lat: float, lng: float) -> tuple[str, dict] | None:
    """The driver's phone shares its position with the rider during a confirmed ride."""
    row = (
        await db.execute(
            select(Booking.rider_id, Booking.status).join(Trip).where(Booking.id == booking_id, Trip.driver_id == driver_id)
        )
    ).first()
    if not row or row.status not in ("confirmed", "riding"):
        return None
    if not (-90 <= lat <= 90 and -180 <= lng <= 180):
        return None
    phase = "to_pickup" if row.status == "confirmed" else "to_destination"
    return row.rider_id, await save_location(db, booking_id, lat, lng, phase)


@router.websocket("/ws")
async def live(ws: WebSocket, token: str = ""):
    async with SessionLocal() as db:
        try:
            user = await user_from_token(token, db)
        except HTTPException:
            await ws.close(code=4401)
            return
        uid = user.id
    await ws.accept()
    await hub.connect(uid, ws)
    last_sent = 0.0
    try:
        while True:
            try:
                msg = json.loads(await ws.receive_text())
            except ValueError:
                continue
            if msg.get("type") == "ping":
                await ws.send_text('{"type":"pong"}')
            elif msg.get("type") == "location" and time.time() - last_sent > 1.0:
                last_sent = time.time()
                try:
                    lat, lng = float(msg["lat"]), float(msg["lng"])
                except (KeyError, TypeError, ValueError):
                    continue
                async with SessionLocal() as db:
                    res = await driver_location(db, uid, str(msg.get("booking_id", "")), lat, lng)
                if res:
                    await hub.send(res[0], res[1])
    except WebSocketDisconnect:
        pass
    finally:
        hub.disconnect(uid, ws)


class LocationIn(BaseModel):
    booking_id: str = Field(max_length=32)
    lat: float
    lng: float


@router.post("/live/location")
async def post_location(body: LocationIn, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    res = await driver_location(db, user.id, body.booking_id, body.lat, body.lng)
    if not res:
        raise HTTPException(409, "This ride is not sharing its location now.")
    await hub.send(res[0], res[1])
    return {"ok": True}


@router.get("/live/updates")
async def updates(since: datetime | None = None, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    """What changed for this person since the last poll. The browser passes back `now` each time."""
    now = datetime.now(timezone.utc)
    if since is None:
        return {"now": now, "notifications": [], "bookings": [], "locations": []}
    if since.tzinfo is None:
        since = since.replace(tzinfo=timezone.utc)
    # A row written just before a poll can commit just after it; look back a little and let the
    # browser skip what it has already seen.
    since = max(since, now - timedelta(minutes=10)) - timedelta(seconds=5)
    notes = (
        await db.scalars(
            select(Notification).where(Notification.user_id == user.id, Notification.created_at > since)
            .order_by(Notification.created_at).limit(30)
        )
    ).all()
    mine = or_(Booking.rider_id == user.id, Trip.driver_id == user.id)
    changed = (
        await db.execute(select(Booking.id, Booking.status, Booking.updated_at).join(Trip).where(mine, Booking.updated_at > since).limit(30))
    ).all()
    locs = (
        await db.scalars(
            select(LiveLocation).join(Booking, Booking.id == LiveLocation.booking_id).join(Trip)
            .where(mine, Booking.status.in_(("confirmed", "riding")), LiveLocation.updated_at > since)
        )
    ).all()
    return {
        "now": now,
        "notifications": [
            {"id": n.id, "kind": n.kind, "title": n.title, "body": n.body, "link": n.link, "created_at": n.created_at} for n in notes
        ],
        "bookings": [{"booking_id": b.id, "status": b.status, "at": b.updated_at} for b in changed],
        "locations": [location_out(l) for l in locs],
    }
