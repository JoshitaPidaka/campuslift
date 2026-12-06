"""Places, routes, publishing trips, searching for a seat and ride requests."""

from datetime import date, datetime, timedelta, timezone
from typing import Literal
from zoneinfo import ZoneInfo

from fastapi import APIRouter, Depends, Header, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.ext.asyncio import AsyncSession

from .. import geo
from ..auth import current_user, user_from_token
from ..config import get_settings
from ..common import (
    PRESET_PLACES,
    add_minutes,
    minutes_of,
    next_occurrence,
    occurs_on,
    pin_fare,
    seats_left,
    today,
)
from ..db import get_db
from ..models import Booking, MapUsage, RideRequest, Trip, TripPin, User
from ..realtime import notify
from ..trust import driver_stats, zone_for, zones
from ..schemas import (
    DRIVER_DOCS,
    FEATURES,
    RideRequestIn,
    SearchIn,
    TripIn,
    doc_status,
    pin_out,
    ride_request_out,
    trip_out,
    user_public,
)

router = APIRouter()
PIN_SNAP_KM = 0.6  # a pickup pin must sit on, or right next to, the chosen road


# ---------- places and routes ----------


def _billing_month() -> str:
    """Google bills by calendar month in US Pacific time."""
    try:
        zone = ZoneInfo("America/Los_Angeles")
    except Exception:
        zone = timezone(timedelta(hours=-8))
    return datetime.now(zone).strftime("%Y-%m")


@router.get("/geo/config")
async def geo_config(db: AsyncSession = Depends(get_db)):
    """The Google Maps browser key, when one is set, and which kinds of Google call have used up
    this month's free allowance. The key is public by design: Google limits it to the website's
    own address, so it can't be used from anywhere else."""
    s = get_settings()
    key = s.google_maps_key.strip() if s.maps == "google" else ""
    used_up: list[str] = []
    if key:
        rows = await db.execute(select(MapUsage.kind, MapUsage.count).where(MapUsage.month == _billing_month()))
        used_up = sorted(kind for kind, n in rows.all() if n >= s.google_monthly_cap)
        if "map" in used_up:
            key = ""  # Google's places may only be shown on Google maps, so everything goes free
    return {"google_maps_key": key, "used_up": used_up}


class MapUseIn(BaseModel):
    kind: Literal["map", "autocomplete", "place", "geocode"]


@router.post("/geo/use")
async def geo_use(body: MapUseIn, _: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    """Count one Google call. "ok": false once this month's cap for that kind is reached."""
    stmt = (
        pg_insert(MapUsage)
        .values(month=_billing_month(), kind=body.kind, count=1)
        .on_conflict_do_update(index_elements=[MapUsage.month, MapUsage.kind], set_={"count": MapUsage.count + 1})
        .returning(MapUsage.count)
    )
    n = (await db.execute(stmt)).scalar_one()
    await db.commit()
    return {"ok": n <= get_settings().google_monthly_cap}


@router.get("/geo/places")
async def places():
    return PRESET_PLACES


def _ola_month() -> str:
    """Ola bills by calendar month in India time."""
    return datetime.now(ZoneInfo(get_settings().timezone)).strftime("%Y-%m")


async def _signed_in(authorization: str | None = Header(default=None), db: AsyncSession = Depends(get_db)) -> bool:
    if not authorization or not authorization.lower().startswith("bearer "):
        return False
    try:
        await user_from_token(authorization.split(" ", 1)[1], db)
        return True
    except Exception:
        return False


def _ola_allowance(signed_in: bool, db: AsyncSession):
    """Counts each Ola call against this month's cap. Only signed-in students use Ola, so nobody
    can run the free allowance down from outside the app; everyone else gets the free search."""

    async def allow(kind: str) -> bool:
        if not signed_in:
            return False
        stmt = (
            pg_insert(MapUsage)
            .values(month=_ola_month(), kind=f"ola_{kind}", count=1)
            .on_conflict_do_update(index_elements=[MapUsage.month, MapUsage.kind], set_={"count": MapUsage.count + 1})
            .returning(MapUsage.count)
        )
        n = (await db.execute(stmt)).scalar_one()
        await db.commit()
        return n <= get_settings().ola_monthly_cap

    return allow


@router.get("/geo/search")
async def place_search(
    q: str = Query(min_length=2, max_length=120),
    signed_in: bool = Depends(_signed_in),
    db: AsyncSession = Depends(get_db),
):
    try:
        return await geo.search(q, _ola_allowance(signed_in, db))
    except Exception:
        raise HTTPException(503, "Place search is busy. Try again in a moment.")


@router.get("/geo/reverse")
async def place_reverse(
    lat: float, lng: float, signed_in: bool = Depends(_signed_in), db: AsyncSession = Depends(get_db)
):
    try:
        return await geo.reverse(lat, lng, _ola_allowance(signed_in, db))
    except Exception:
        return {"label": "Dropped pin", "detail": f"{lat:.5f}, {lng:.5f}", "lat": lat, "lng": lng}


@router.get("/geo/routes")
async def route_options(from_lat: float, from_lng: float, to_lat: float, to_lng: float):
    if geo.haversine_km(from_lat, from_lng, to_lat, to_lng) < 0.3:
        raise HTTPException(400, "Start and destination are the same place.")
    try:
        rts = await geo.routes(from_lat, from_lng, to_lat, to_lng)
    except Exception:
        raise HTTPException(503, "Routing is busy. Try again in a moment.")
    if not rts:
        raise HTTPException(404, "No road route between these places.")
    return [{**{k: v for k, v in r.items() if k != "cum_km"}, "suggested_fare": geo.fare_for(r["distance_km"])} for r in rts]


# ---------- trips ----------


def _require_driver(user: User) -> None:
    if not (user.name and user.terms_accepted_at):
        raise HTTPException(403, "Finish your profile first.")
    if not user.vehicle:
        raise HTTPException(403, "Add your bike before offering a ride.")
    if doc_status(user, DRIVER_DOCS) != "verified":
        raise HTTPException(403, "Verify your Aadhaar, driving licence and RC before offering a ride.")


@router.post("/trips")
async def publish_trip(body: TripIn, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    _require_driver(user)
    if not body.accept_declaration:
        raise HTTPException(400, "Accept the driver declaration to publish.")
    if body.ride_date < today():
        raise HTTPException(400, "Pick today or a later date.")
    if body.women_only and user.gender != "woman":
        raise HTTPException(400, "Women-only rides can be offered by women drivers.")
    if any(d not in range(7) for d in body.repeat_days):
        raise HTTPException(400, "Repeat days must be Monday to Sunday.")

    o, t = body.origin, body.destination
    rts = await geo.routes(o.lat, o.lng, t.lat, t.lng)
    route = next((r for r in rts if r["id"] == body.route_id), None)
    if not route:
        raise HTTPException(400, "That route is no longer available. Pick it again.")
    coords, cum = route["coords"], route["cum_km"]
    total = cum[-1] or 1

    trip = Trip(
        driver_id=user.id,
        from_label=o.label, from_lat=o.lat, from_lng=o.lng,
        to_label=t.label, to_lat=t.lat, to_lng=t.lng,
        ride_date=body.ride_date, depart_time=body.depart_time.replace(second=0, microsecond=0),
        repeat_days=sorted(set(body.repeat_days)),
        route_label=route["label"], route_coords=coords, route_cum_km=cum,
        distance_km=route["distance_km"], duration_min=route["duration_min"],
        seats=1, fare=body.fare, fare_negotiable=body.fare_negotiable,
        features=[f for f in FEATURES if f in body.features],
        note=body.note.strip(), women_only=body.women_only,
    )
    placed = []
    for p in body.pins:
        i, off = geo.nearest_on_route(coords, p.lat, p.lng)
        if off > PIN_SNAP_KM:
            raise HTTPException(400, f"“{p.label}” is {off:.1f} km off the route. Pins must be on the road you take.")
        placed.append((cum[i] / total, p))
    placed.sort(key=lambda x: x[0])
    for idx, (frac, p) in enumerate(placed):
        trip.pins.append(
            TripPin(
                idx=idx, label=p.label.strip(), lat=p.lat, lng=p.lng, frac=round(frac, 4),
                offset_min=round(route["duration_min"] * frac), fare=pin_fare(body.fare, frac),
            )
        )
    db.add(trip)
    await db.commit()
    await db.refresh(trip)
    await _alert_matching_requests(db, trip)
    return trip_out(trip)


async def _alert_matching_requests(db: AsyncSession, trip: Trip) -> None:
    """Tell riders whose open request this new trip can serve."""
    reqs = (await db.scalars(select(RideRequest).where(RideRequest.status == "open", RideRequest.ride_date >= today()))).all()
    for r in reqs:
        if r.rider_id == trip.driver_id or not occurs_on(trip, r.ride_date):
            continue
        m = _match(trip, r.from_lat, r.from_lng, r.to_lat, r.to_lng, 1.5)
        if m and minutes_of(r.window_start) - 15 <= m["eta"] <= minutes_of(r.window_end) + 15:
            await notify(
                db, r.rider_id, "request_match", "A ride fits your request",
                f"{user_public(trip.driver)['first']} leaves {trip.from_label} at {trip.depart_time:%H:%M}.",
                f"/app/ride/{trip.id}?date={r.ride_date}",
            )
    await db.commit()


@router.get("/trips/mine")
async def my_trips(user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    rows = (
        await db.scalars(select(Trip).where(Trip.driver_id == user.id, Trip.status == "open").order_by(Trip.ride_date))
    ).all()
    out = []
    for t in rows:
        nxt = next_occurrence(t)
        out.append({**trip_out(t, with_route=False), "next_date": nxt, "seats_left": await seats_left(db, t, nxt) if nxt else 0})
    return out


@router.get("/trips/{trip_id}")
async def trip_detail(trip_id: str, d: date | None = Query(default=None, alias="date"), user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    trip = await db.get(Trip, trip_id)
    if not trip:
        raise HTTPException(404, "This ride is no longer listed.")
    d = d if d and occurs_on(trip, d) else next_occurrence(trip)
    mine = None
    if d:
        mine = await db.scalar(
            select(Booking.id).where(
                Booking.trip_id == trip.id, Booking.rider_id == user.id, Booking.ride_date == d,
                Booking.status.in_(("requested", "confirmed", "riding")),
            )
        )
    all_zones = await zones(db)
    out = trip_out(trip)
    for pin in out["pins"]:
        pin["zone"] = zone_for(all_zones, pin["lat"], pin["lng"])
    return {
        **out, "date": d, "seats_left": await seats_left(db, trip, d) if d else 0, "my_booking_id": mine,
        "driver_stats": (await driver_stats(db, {trip.driver_id}))[trip.driver_id],
    }


@router.delete("/trips/{trip_id}")
async def cancel_trip(trip_id: str, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    trip = await db.get(Trip, trip_id)
    if not trip or trip.driver_id != user.id:
        raise HTTPException(404, "Ride not found.")
    trip.status = "cancelled"
    active = (
        await db.scalars(select(Booking).where(Booking.trip_id == trip.id, Booking.status.in_(("requested", "confirmed"))))
    ).all()
    for b in active:
        b.status = "cancelled"
        b.cancelled_by = "driver"
        await notify(db, b.rider_id, "trip_cancelled", "Your driver cancelled this ride", f"{trip.from_label} to {trip.to_label} on {b.ride_date:%a %d %b}.", "/app/find")
    await db.commit()
    return {"ok": True}


# ---------- search ----------


def _match(trip: Trip, o_lat: float, o_lng: float, t_lat: float, t_lng: float, walk_km: float) -> dict | None:
    """Best pickup pin for this rider, if the trip also ends near where they are going."""
    coords, cum = trip.route_coords, trip.route_cum_km
    end_ok = geo.haversine_km(t_lat, t_lng, trip.to_lat, trip.to_lng) <= 2.5
    drop_idx = None
    if not end_ok:
        drop_idx, drop_off = geo.nearest_on_route(coords, t_lat, t_lng)
        if drop_off > 1.0:
            return None
    best = None
    for p in trip.pins:
        walk = geo.haversine_km(o_lat, o_lng, p.lat, p.lng)
        if walk > walk_km:
            continue
        if drop_idx is not None and cum[drop_idx] / (cum[-1] or 1) <= p.frac:
            continue
        if not best or walk < best[1]:
            best = (p, walk)
    if not best:
        return None
    p, walk = best
    return {"pin": p, "walk_km": round(walk, 2), "eta": minutes_of(trip.depart_time) + p.offset_min}


@router.post("/search")
async def search(body: SearchIn, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    """Rides for one day: those that fit the time window and a short walk come first as recommendations."""
    if body.ride_date < today():
        raise HTTPException(400, "Pick today or a later date.")
    trips = (
        await db.scalars(select(Trip).where(Trip.status == "open", Trip.ride_date <= body.ride_date, Trip.driver_id != user.id))
    ).all()
    w0, w1 = minutes_of(body.window_start), minutes_of(body.window_end)
    if w1 < w0:
        w0, w1 = w1, w0
    mid = (w0 + w1) / 2
    recommended, other = [], []
    all_zones = await zones(db)
    for t in trips:
        if not occurs_on(t, body.ride_date) or (t.women_only and user.gender != "woman"):
            continue
        m = _match(t, body.origin.lat, body.origin.lng, body.destination.lat, body.destination.lng, max(body.walk_km, 4.0))
        if not m:
            continue
        left = await seats_left(db, t, body.ride_date)
        if left <= 0:
            continue
        p = m["pin"]
        card = {
            "trip_id": t.id,
            "date": body.ride_date,
            "driver": user_public(t.driver),
            "fare": p.fare,
            "fare_negotiable": t.fare_negotiable,
            "estimated_fare": geo.fare_for(t.distance_km * (1 - p.frac)),
            "features": [f for f in (t.features or []) if f in FEATURES],
            "pickup": {**pin_out(p), "time": add_minutes(t.depart_time, p.offset_min).strftime("%H:%M"), "zone": zone_for(all_zones, p.lat, p.lng)},
            "walk_km": m["walk_km"],
            "walk_min": max(1, round(m["walk_km"] / 0.08)),  # about 5 km/h
            "destination": t.to_label,
            "route_label": t.route_label,
            "depart_time": t.depart_time.strftime("%H:%M"),
            "duration_min": t.duration_min,
            "women_only": t.women_only,
            "repeat_days": t.repeat_days,
            "seats_left": left,
            "arrive_time": add_minutes(t.depart_time, t.duration_min).strftime("%H:%M"),
            "score": round(abs(m["eta"] - mid) / 10 + m["walk_km"] * 2 - (3 if t.driver.vehicle and user_public(t.driver)["driver_verified"] else 0), 2),
        }
        fits = w0 - 5 <= m["eta"] <= w1 + 5 and m["walk_km"] <= body.walk_km
        (recommended if fits else other).append(card)
    stats = await driver_stats(db, {c["driver"]["id"] for c in recommended + other})
    for c in recommended + other:
        c["driver_stats"] = stats.get(c["driver"]["id"])
    recommended.sort(key=lambda c: c["score"])
    other.sort(key=lambda c: (c["pickup"]["time"], c["walk_km"]))
    return {"recommended": recommended, "other": other}


# ---------- ride requests ----------


@router.post("/requests")
async def post_request(body: RideRequestIn, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    if not (user.name and user.terms_accepted_at):
        raise HTTPException(403, "Finish your profile first.")
    if body.ride_date < today():
        raise HTTPException(400, "Pick today or a later date.")
    r = RideRequest(
        rider_id=user.id,
        from_label=body.origin.label, from_lat=body.origin.lat, from_lng=body.origin.lng,
        to_label=body.destination.label, to_lat=body.destination.lat, to_lng=body.destination.lng,
        ride_date=body.ride_date, window_start=body.window_start, window_end=body.window_end, note=body.note.strip(),
        fare_negotiable=body.fare_negotiable,
    )
    db.add(r)
    await db.commit()
    await db.refresh(r)
    return ride_request_out(r)


@router.get("/requests/mine")
async def my_requests(user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    rows = (
        await db.scalars(
            select(RideRequest).where(RideRequest.rider_id == user.id, RideRequest.ride_date >= today(), RideRequest.status != "cancelled").order_by(RideRequest.ride_date)
        )
    ).all()
    return [ride_request_out(r) for r in rows]


@router.get("/requests/open")
async def open_requests(user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    """Requests drivers can answer: open, upcoming, and not their own."""
    rows = (
        await db.scalars(
            select(RideRequest).where(RideRequest.status == "open", RideRequest.ride_date >= today(), RideRequest.rider_id != user.id).order_by(RideRequest.ride_date, RideRequest.window_start).limit(50)
        )
    ).all()
    return [ride_request_out(r) for r in rows]


@router.post("/requests/{req_id}/offer")
async def offer_for_request(req_id: str, trip_id: str, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    r = await db.get(RideRequest, req_id)
    trip = await db.get(Trip, trip_id)
    if not r or r.status != "open":
        raise HTTPException(404, "That request is closed.")
    if not trip or trip.driver_id != user.id or not occurs_on(trip, r.ride_date):
        raise HTTPException(400, "Offer one of your rides that runs on that day.")
    await notify(
        db, r.rider_id, "offer", f"{user_public(user)['first']} offered you a ride",
        f"{trip.from_label} to {trip.to_label}, leaving {trip.depart_time:%H:%M}.",
        f"/app/ride/{trip.id}?date={r.ride_date}",
    )
    await db.commit()
    return {"ok": True}


@router.delete("/requests/{req_id}")
async def cancel_request(req_id: str, user: User = Depends(current_user), db: AsyncSession = Depends(get_db)):
    r = await db.get(RideRequest, req_id)
    if not r or r.rider_id != user.id:
        raise HTTPException(404, "Request not found.")
    r.status = "cancelled"
    await db.commit()
    return {"ok": True}
