"""Request bodies and the JSON shapes the web app reads."""

from datetime import date, time

from pydantic import BaseModel, EmailStr, Field

from .models import Booking, Document, RideRequest, Trip, TripPin, User
from .screening import screening_out

DRIVER_DOCS = ("driving_licence", "vehicle_rc")
RIDER_DOCS = ("college_id",)


# ---------- requests ----------


class EmailIn(BaseModel):
    email: EmailStr


class CodeIn(BaseModel):
    email: EmailStr
    code: str = Field(min_length=6, max_length=6)


class ProfileIn(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    phone: str = Field(default="", max_length=20)
    gender: str = Field(default="", max_length=20)
    programme: str = Field(default="", max_length=80)
    women_only: bool = False
    emergency_name: str = Field(default="", max_length=80)
    emergency_phone: str = Field(default="", max_length=20)
    accept_terms: bool | None = None


class VehicleIn(BaseModel):
    make_model: str = Field(min_length=2, max_length=80)
    colour: str = Field(default="", max_length=40)
    plate: str = Field(min_length=4, max_length=20)


class PlaceIn(BaseModel):
    label: str = Field(max_length=160)
    lat: float
    lng: float


class PinIn(BaseModel):
    label: str = Field(max_length=160)
    lat: float
    lng: float


class TripIn(BaseModel):
    origin: PlaceIn
    destination: PlaceIn
    ride_date: date
    depart_time: time
    repeat_days: list[int] = Field(default_factory=list)
    route_id: str
    pins: list[PinIn] = Field(min_length=1, max_length=6)
    seats: int = Field(default=1, ge=1, le=1)  # one pillion seat on a motorbike
    fare: int = Field(ge=10, le=50)
    note: str = Field(default="", max_length=280)
    women_only: bool = False
    accept_declaration: bool


class SearchIn(BaseModel):
    origin: PlaceIn
    destination: PlaceIn
    ride_date: date
    window_start: time
    window_end: time
    walk_km: float = Field(default=1.5, ge=0.2, le=5)


class BookingIn(BaseModel):
    trip_id: str
    pin_id: str
    ride_date: date
    message: str = Field(default="", max_length=280)
    accept_terms: bool


class RideRequestIn(BaseModel):
    origin: PlaceIn
    destination: PlaceIn
    ride_date: date
    window_start: time
    window_end: time
    note: str = Field(default="", max_length=280)


class OtpIn(BaseModel):
    otp: str = Field(min_length=4, max_length=4)


class RatingIn(BaseModel):
    rating: int = Field(ge=1, le=5)


class ReviewIn(BaseModel):
    status: str = Field(pattern="^(verified|rejected)$")
    note: str = Field(default="", max_length=300)


# ---------- responses ----------


def first_name(u: User) -> str:
    return (u.name or u.email.split("@")[0]).split()[0].capitalize()


def initials(u: User) -> str:
    parts = (u.name or u.email).split()
    return ("".join(p[0] for p in parts[:2]) or "?").upper()


def doc_status(u: User, kinds: tuple[str, ...]) -> str:
    docs = {d.kind: d.status for d in u.documents}
    if all(docs.get(k) == "verified" for k in kinds):
        return "verified"
    if any(docs.get(k) == "rejected" for k in kinds):
        return "action_needed"
    if any(k in docs for k in kinds):
        return "in_review"
    return "not_started"


def user_public(u: User) -> dict:
    return {
        "id": u.id,
        "name": u.name or first_name(u),
        "first": first_name(u),
        "initials": initials(u),
        "programme": u.programme,
        "driver_verified": doc_status(u, DRIVER_DOCS) == "verified",
        "student_verified": doc_status(u, RIDER_DOCS) == "verified",
        "vehicle": vehicle_out(u.vehicle),
        "is_demo": u.is_demo,
    }


def vehicle_out(v) -> dict | None:
    return {"make_model": v.make_model, "colour": v.colour, "plate": v.plate} if v else None


def user_private(u: User) -> dict:
    return {
        **user_public(u),
        "email": u.email,
        "phone": u.phone,
        "gender": u.gender,
        "women_only": u.women_only,
        "emergency_name": u.emergency_name,
        "emergency_phone": u.emergency_phone,
        "terms_accepted": u.terms_accepted_at is not None,
        "onboarded": bool(u.name and u.terms_accepted_at),
        "is_admin": u.is_admin,
        "rider_status": doc_status(u, RIDER_DOCS),
        "driver_status": doc_status(u, DRIVER_DOCS),
    }


def document_out(d: Document) -> dict:
    return {
        "id": d.id,
        "kind": d.kind,
        "source": d.source,
        "status": d.status,
        "number_masked": d.number_masked,
        "issuer": d.issuer,
        "valid_till": d.valid_till,
        "review_note": d.review_note,
        "created_at": d.created_at,
        "has_file": bool(d.file_path),
        "check": screening_out(d, for_admin=False),
    }


def pin_out(p: TripPin) -> dict:
    return {"id": p.id, "idx": p.idx, "label": p.label, "lat": p.lat, "lng": p.lng, "frac": p.frac, "offset_min": p.offset_min, "fare": p.fare}


def trip_out(t: Trip, with_route: bool = True) -> dict:
    out = {
        "id": t.id,
        "driver": user_public(t.driver),
        "origin": {"label": t.from_label, "lat": t.from_lat, "lng": t.from_lng},
        "destination": {"label": t.to_label, "lat": t.to_lat, "lng": t.to_lng},
        "ride_date": t.ride_date,
        "depart_time": t.depart_time.strftime("%H:%M"),
        "repeat_days": t.repeat_days,
        "route_label": t.route_label,
        "distance_km": t.distance_km,
        "duration_min": t.duration_min,
        "seats": t.seats,
        "fare": t.fare,
        "note": t.note,
        "women_only": t.women_only,
        "status": t.status,
        "pins": [pin_out(p) for p in t.pins],
    }
    if with_route:
        out["route"] = t.route_coords
    return out


def booking_out(b: Booking, viewer: User) -> dict:
    is_rider = viewer.id == b.rider_id
    return {
        "id": b.id,
        "status": b.status,
        "role": "rider" if is_rider else "driver",
        "ride_date": b.ride_date,
        "fare": b.fare,
        "pickup_label": b.pickup_label,
        "pickup_time": b.pickup_time.strftime("%H:%M"),
        "pin": pin_out(b.pin) if b.pin else None,
        "message": b.message,
        # The rider shows this code to the driver at pickup; the driver never sees it in the app.
        "otp": b.otp if is_rider and b.status in ("confirmed", "riding") else None,
        "rider": user_public(b.rider),
        "trip": trip_out(b.trip),
        "rating": b.rider_rating,
        "created_at": b.created_at,
    }


def ride_request_out(r: RideRequest) -> dict:
    return {
        "id": r.id,
        "rider": user_public(r.rider),
        "origin": {"label": r.from_label, "lat": r.from_lat, "lng": r.from_lng},
        "destination": {"label": r.to_label, "lat": r.to_lat, "lng": r.to_lng},
        "ride_date": r.ride_date,
        "window_start": r.window_start.strftime("%H:%M"),
        "window_end": r.window_end.strftime("%H:%M"),
        "note": r.note,
        "status": r.status,
    }
