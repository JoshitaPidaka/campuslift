"""Small helpers shared by the routers: local time, trip occurrences and seat counts."""

from datetime import date, datetime, time, timedelta
from zoneinfo import ZoneInfo

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from .config import get_settings
from .models import Booking, Trip

ACTIVE = ("requested", "confirmed", "riding")  # bookings that hold or may take the seat
HELD = ("confirmed", "riding")  # bookings that hold the seat

# Places students pick most often. Coordinates from OpenStreetMap.
PRESET_PLACES = [
    {"label": "VIT-AP University", "detail": "Inavolu, Amaravati", "lat": 16.4928, "lng": 80.4982, "campus": True},
    {"label": "Mangalagiri Bus Station", "detail": "Mangalagiri", "lat": 16.4339, "lng": 80.5649},
    {"label": "Pandit Nehru Bus Station", "detail": "Vijayawada", "lat": 16.5088, "lng": 80.6157},
    {"label": "Benz Circle", "detail": "MG Road, Vijayawada", "lat": 16.4984, "lng": 80.6527},
    {"label": "Guntur Junction", "detail": "Guntur", "lat": 16.3011, "lng": 80.4431},
    {"label": "Tadepalli", "detail": "Tadepalle", "lat": 16.4802, "lng": 80.6170},
    {"label": "Undavalli", "detail": "Amaravati", "lat": 16.4954, "lng": 80.5862},
]


def tz() -> ZoneInfo:
    return ZoneInfo(get_settings().timezone)


def local_now() -> datetime:
    return datetime.now(tz())


def today() -> date:
    return local_now().date()


def occurs_on(trip: Trip, d: date) -> bool:
    if trip.status != "open" or d < trip.ride_date:
        return False
    return d == trip.ride_date or d.weekday() in (trip.repeat_days or [])


def next_occurrence(trip: Trip, start: date | None = None, horizon: int = 14) -> date | None:
    """The first day on or after `start` this trip runs, skipping a departure that has already gone."""
    start = start or today()
    now = local_now()
    for i in range(horizon):
        d = start + timedelta(days=i)
        if occurs_on(trip, d):
            if d == now.date() and trip.depart_time < now.time().replace(tzinfo=None):
                continue
            return d
    return None


def add_minutes(t: time, minutes: int) -> time:
    return (datetime.combine(date(2000, 1, 1), t) + timedelta(minutes=minutes)).time()


def minutes_of(t: time) -> int:
    return t.hour * 60 + t.minute


async def seats_left(db: AsyncSession, trip: Trip, d: date) -> int:
    held = await db.scalar(
        select(func.count()).select_from(Booking).where(
            Booking.trip_id == trip.id, Booking.ride_date == d, Booking.status.in_(HELD)
        )
    )
    return max(0, trip.seats - (held or 0))


def pin_fare(trip_fare: int, frac: float) -> int:
    """A rider joining part-way pays for the part they ride, never less than ₹10."""
    return int(max(10, round(trip_fare * (1 - frac) / 5) * 5))
