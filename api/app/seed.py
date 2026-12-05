"""Sample drivers and trips on real roads, so search and booking can be tried before real drivers join.

Every sample account has is_demo=True and the app labels it "Sample". Turn off with CL_SEED_DEMO=false
and remove them with: DELETE FROM users WHERE is_demo;
"""

import logging
from datetime import datetime, time, timezone

from sqlalchemy import select

from . import geo
from .common import PRESET_PLACES, pin_fare, today
from .db import SessionLocal
from .models import Document, Trip, TripPin, User, Vehicle

log = logging.getLogger("campuslift.seed")
P = {p["label"]: p for p in PRESET_PLACES}
CAMPUS = P["VIT-AP University"]

DRIVERS = [
    # name, gender, programme, bike, colour, from, to, depart, repeat days, women only
    ("Ravi Kumar", "man", "B.Tech CSE, 3rd year", "Honda Shine", "Black", "Pandit Nehru Bus Station", "VIT-AP University", time(7, 50), [0, 1, 2, 3, 4, 5], False),
    ("Sneha Reddy", "woman", "B.Tech ECE, 4th year", "TVS Jupiter", "Grey", "Benz Circle", "VIT-AP University", time(8, 5), [0, 1, 2, 3, 4], False),
    ("Arjun Varma", "man", "M.Tech, 1st year", "Bajaj Pulsar 150", "Blue", "Mangalagiri Bus Station", "VIT-AP University", time(8, 15), [0, 1, 2, 3, 4], False),
    ("Divya Sri", "woman", "BBA, 2nd year", "Honda Activa 6G", "White", "Tadepalli", "VIT-AP University", time(8, 20), [0, 1, 2, 3, 4], True),
    ("Kiran Teja", "man", "B.Tech Mech, 3rd year", "Hero Splendor Plus", "Red", "VIT-AP University", "Pandit Nehru Bus Station", time(17, 30), [0, 1, 2, 3, 4], False),
    ("Harsha Vardhan", "man", "B.Sc Physics, 2nd year", "Royal Enfield Classic 350", "Green", "Guntur Junction", "VIT-AP University", time(7, 35), [0, 1, 2, 3, 4, 5], False),
]


async def seed_demo() -> None:
    async with SessionLocal() as db:
        if await db.scalar(select(User.id).where(User.is_demo.is_(True)).limit(1)):
            return
    log.info("Adding sample drivers and trips")
    for i, (name, gender, prog, bike, colour, a, b, depart, days, women) in enumerate(DRIVERS):
        o, t = P[a], P[b]
        try:
            rts = await geo.routes(o["lat"], o["lng"], t["lat"], t["lng"])
        except Exception as e:  # routing offline: try again on the next start
            log.warning("Sample trips skipped, routing unavailable: %s", e)
            return
        if not rts:
            continue
        r = rts[0]
        coords, cum = r["coords"], r["cum_km"]
        fare = geo.fare_for(r["distance_km"])
        async with SessionLocal() as db:
            u = User(
                email=f"sample-{i + 1}@campuslift.local", name=name, gender=gender, programme=prog, is_demo=True,
                terms_accepted_at=datetime.now(timezone.utc),
            )
            db.add(u)
            await db.flush()
            db.add(Vehicle(user_id=u.id, make_model=bike, colour=colour, plate=f"AP 39 SAMPLE {i + 1}"))
            for kind in ("driving_licence", "vehicle_rc"):
                db.add(Document(user_id=u.id, kind=kind, source="digilocker", status="verified", number_masked="•••• 0000", issuer="Sample record", digilocker_uri=f"sample/{kind}"))
            trip = Trip(
                driver_id=u.id, from_label=o["label"], from_lat=o["lat"], from_lng=o["lng"],
                to_label=t["label"], to_lat=t["lat"], to_lng=t["lng"], ride_date=today(), depart_time=depart,
                repeat_days=days, route_label=r["label"], route_coords=coords, route_cum_km=cum,
                distance_km=r["distance_km"], duration_min=r["duration_min"], seats=1, fare=fare, women_only=women,
                note="Sample ride to try the app. It does not run in real life.",
            )
            total = cum[-1] or 1
            for idx, frac in enumerate((0.0, 0.25, 0.5, 0.72)):
                k = next(j for j, c in enumerate(cum) if c >= total * frac)
                lng, lat = coords[k]
                try:
                    label = (await geo.reverse(lat, lng))["label"]
                except Exception:
                    label = f"Stop {idx + 1}"
                if idx == 0:
                    label = o["label"]
                trip.pins.append(
                    TripPin(idx=idx, label=label[:160], lat=lat, lng=lng, frac=round(cum[k] / total, 4),
                            offset_min=round(r["duration_min"] * cum[k] / total), fare=pin_fare(fare, cum[k] / total))
                )
            db.add(trip)
            await db.commit()
    log.info("Sample trips ready")
