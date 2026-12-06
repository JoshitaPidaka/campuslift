"""What other members can see about how someone rides: completed rides, ratings, punctuality and
how quickly a driver answers requests. Worked out from real rides, never typed in."""

from collections import Counter, defaultdict
from datetime import datetime, timedelta
from statistics import median

from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession

from .common import tz
from .geo import haversine_km
from .models import Booking, PickupZone, Trip

ON_TIME_GRACE = timedelta(minutes=5)
ZONE_RADIUS_KM = 0.15


def _pickup_at(b: Booking) -> datetime:
    return datetime.combine(b.ride_date, b.pickup_time, tzinfo=tz())


async def trust(db: AsyncSession, user_id: str) -> dict:
    rows = (
        await db.scalars(
            select(Booking).join(Trip).where(or_(Booking.rider_id == user_id, Trip.driver_id == user_id)).order_by(Booking.ride_date.desc())
        )
    ).all()
    completed = [b for b in rows if b.status == "completed"]
    driven = [b for b in rows if b.trip.driver_id == user_id]
    rated = [b for b in driven if b.rider_rating]
    started = [b for b in driven if b.started_at][:20]
    on_time = sum(1 for b in started if b.started_at <= _pickup_at(b) + ON_TIME_GRACE)
    tags = Counter(t for b in driven for t in (b.rating_tags or []))
    waits = [(b.responded_at - b.created_at).total_seconds() / 60 for b in driven if b.responded_at][:30]
    return {
        "completed": len(completed),
        "as_driver": sum(1 for b in completed if b.trip.driver_id == user_id),
        "as_rider": sum(1 for b in completed if b.rider_id == user_id),
        "rating": {"average": round(sum(b.rider_rating for b in rated) / len(rated), 1), "count": len(rated)} if rated else None,
        "on_time": {"percent": round(on_time * 100 / len(started)), "of": len(started)} if started else None,
        "tags": [{"tag": t, "count": n} for t, n in tags.most_common(5)],
        "responds_min": max(1, round(median(waits))) if waits else None,
    }


async def driver_stats(db: AsyncSession, driver_ids: set[str]) -> dict[str, dict]:
    """The short version for ride cards: rating, completed rides and response time per driver."""
    if not driver_ids:
        return {}
    rows = (await db.scalars(select(Booking).join(Trip).where(Trip.driver_id.in_(driver_ids)))).all()
    by = defaultdict(list)
    for b in rows:
        by[b.trip.driver_id].append(b)
    out = {}
    for d in driver_ids:
        bs = by.get(d, [])
        rated = [b.rider_rating for b in bs if b.rider_rating]
        waits = [(b.responded_at - b.created_at).total_seconds() / 60 for b in bs if b.responded_at]
        accepted = [b for b in bs if b.responded_at and b.status != "declined"]
        dropped = sum(1 for b in accepted if b.status == "cancelled" and b.cancelled_by == "driver")
        out[d] = {
            "rating": round(sum(rated) / len(rated), 1) if rated else None,
            "ratings": len(rated),
            "completed": sum(1 for b in bs if b.status == "completed"),
            "responds_min": max(1, round(median(waits))) if waits else None,
            # Rides the driver accepted and then called off, as a share of those accepted.
            "cancel_percent": round(dropped * 100 / len(accepted)) if accepted else None,
        }
    return out


async def zones(db: AsyncSession) -> list[PickupZone]:
    return list((await db.scalars(select(PickupZone).order_by(PickupZone.approved.desc(), PickupZone.name))).all())


def zone_for(all_zones: list[PickupZone], lat: float, lng: float) -> dict | None:
    """The admin-listed pickup zone a pin sits in, if any."""
    best = min(all_zones, key=lambda z: haversine_km(z.lat, z.lng, lat, lng), default=None)
    if best and haversine_km(best.lat, best.lng, lat, lng) <= ZONE_RADIUS_KM:
        return {"name": best.name, "approved": best.approved, "note": best.note}
    return None


def zone_out(z: PickupZone) -> dict:
    return {"id": z.id, "name": z.name, "note": z.note, "lat": z.lat, "lng": z.lng, "approved": z.approved}
