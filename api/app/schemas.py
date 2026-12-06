"""Request bodies and the JSON shapes the web app reads."""

from datetime import date, time

from pydantic import BaseModel, EmailStr, Field, model_validator

from .models import Booking, Document, RideRequest, Trip, TripPin, User
from .geo import fare_for, haversine_km
from .screening import screening_out

# What has to be verified. Everyone proves who they are with Aadhaar; drivers add their licence and
# RC. A college ID and bike insurance are optional extras.
ID_DOCS = ("aadhaar",)
DRIVER_DOCS = ("aadhaar", "driving_licence", "vehicle_rc")
RIDER_DOCS = ID_DOCS
OPTIONAL_DOCS = ("college_id", "insurance")

# Things a driver can tick when offering a ride, and what riders can say about a ride afterwards
FEATURES = ("spare_helmet", "quiet", "bag_space")
RATING_TAGS = ("on_time", "clear_communication", "respectful", "easy_pickup", "safe_riding")
GENDERS = ("man", "woman", "other")


# ---------- requests ----------


class LoginIn(BaseModel):
    """Either an email address or a mobile number."""

    email: EmailStr | None = None
    phone: str | None = Field(default=None, max_length=20)

    @model_validator(mode="after")
    def one_of(self):
        if bool(self.email) == bool(self.phone):
            raise ValueError("Give an email address or a mobile number.")
        return self


class CodeIn(LoginIn):
    code: str = Field(min_length=6, max_length=6)


class ProfileIn(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    phone: str = Field(default="", max_length=20)
    gender: str = Field(default="", pattern="^(man|woman|other|)$")
    date_of_birth: date | None = None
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
    fare_negotiable: bool = False
    features: list[str] = Field(default_factory=list, max_length=len(FEATURES))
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
    fare_negotiable: bool = True


class OtpIn(BaseModel):
    otp: str = Field(min_length=4, max_length=4)
    helmet_checked: bool = False  # both people are wearing helmets


class RatingIn(BaseModel):
    rating: int = Field(ge=1, le=5)
    tags: list[str] = Field(default_factory=list, max_length=len(RATING_TAGS))


class ReviewIn(BaseModel):
    status: str = Field(pattern="^(verified|rejected)$")
    note: str = Field(default="", max_length=300)


# ---------- responses ----------


def first_name(u: User) -> str:
    base = u.name or (u.email or "").split("@")[0] or "Member"
    return (base.split() or ["Member"])[0].capitalize()


def initials(u: User) -> str:
    parts = (u.name or u.email or "?").split()
    return ("".join(p[0] for p in parts[:2]) or "?").upper()


def age_on(dob: date | None, d: date) -> int | None:
    if not dob:
        return None
    return d.year - dob.year - ((d.month, d.day) < (dob.month, dob.day))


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
        "id_verified": doc_status(u, ID_DOCS) == "verified",
        "student_verified": doc_status(u, ("college_id",)) == "verified",
        "vehicle": vehicle_out(u.vehicle),
        "is_demo": u.is_demo,
    }


def vehicle_out(v) -> dict | None:
    return {"make_model": v.make_model, "colour": v.colour, "plate": v.plate} if v else None


def user_private(u: User) -> dict:
    from .common import today

    age = age_on(u.date_of_birth, today())
    return {
        **user_public(u),
        "email": u.email or "",
        "phone": u.phone,
        "phone_verified": u.phone_verified,
        "date_of_birth": u.date_of_birth,
        "adult": age is not None and age >= 18,
        "gender": u.gender,
        "women_only": u.women_only,
        "emergency_name": u.emergency_name,
        "emergency_phone": u.emergency_phone,
        "terms_accepted": u.terms_accepted_at is not None,
        "terms_accepted_at": u.terms_accepted_at,
        "created_at": u.created_at,
        "prefs": {"location_sharing": (u.prefs or {}).get("location_sharing", True)},
        "onboarded": bool(u.name and u.terms_accepted_at),
        "is_admin": u.is_admin,
        "rider_status": doc_status(u, RIDER_DOCS),
        "driver_status": doc_status(u, DRIVER_DOCS),
        "student_status": doc_status(u, ("college_id",)),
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
        "fare_negotiable": t.fare_negotiable,
        "estimated_fare": fare_for(t.distance_km),
        "features": [f for f in (t.features or []) if f in FEATURES],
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
        "rating_tags": b.rating_tags or [],
        "helmet_checked": b.helmet_checked,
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
        "fare_negotiable": r.fare_negotiable,
        # Straight-line distance stretched by a typical road factor; the driver's route decides
        "estimated_fare": fare_for(haversine_km(r.from_lat, r.from_lng, r.to_lat, r.to_lng) * 1.3),
        "status": r.status,
    }
