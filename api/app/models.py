"""Database tables. Postgres in every environment (local in development, Supabase in production)."""

import uuid
from datetime import date, datetime, time, timezone

from sqlalchemy import JSON, Boolean, Date, DateTime, Float, ForeignKey, Identity, Integer, LargeBinary, String, Text, Time, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base


def uid() -> str:
    return uuid.uuid4().hex


def now() -> datetime:
    return datetime.now(timezone.utc)


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    # People who sign in with a phone code have no email
    email: Mapped[str | None] = mapped_column(String(320), unique=True, index=True, nullable=True)
    auth_subject: Mapped[str | None] = mapped_column(String(64), unique=True)  # Supabase user id
    name: Mapped[str] = mapped_column(String(80), default="")
    phone: Mapped[str] = mapped_column(String(20), default="", index=True)  # 10 digits
    phone_verified: Mapped[bool] = mapped_column(Boolean, default=False)  # signed in with a code to it
    date_of_birth: Mapped[date | None] = mapped_column(Date)
    gender: Mapped[str] = mapped_column(String(20), default="")  # man | woman | other; "woman" enables women-only matching
    programme: Mapped[str] = mapped_column(String(80), default="")
    women_only: Mapped[bool] = mapped_column(Boolean, default=False)
    emergency_name: Mapped[str] = mapped_column(String(80), default="")
    emergency_phone: Mapped[str] = mapped_column(String(20), default="")
    terms_accepted_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    prefs: Mapped[dict] = mapped_column(JSON, default=dict)  # e.g. {"location_sharing": false}
    # Sessions signed before this (without a session id) no longer work: "sign out other devices"
    tokens_valid_after: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    is_admin: Mapped[bool] = mapped_column(Boolean, default=False)
    is_demo: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)

    vehicle: Mapped["Vehicle | None"] = relationship(back_populates="owner", uselist=False, lazy="selectin")
    documents: Mapped[list["Document"]] = relationship(back_populates="user", lazy="selectin")


class AuthSession(Base):
    """One signed-in device. Its id is in the session token, so it can be listed and signed out."""

    __tablename__ = "auth_sessions"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    user_agent: Mapped[str] = mapped_column(String(300), default="")
    city: Mapped[str] = mapped_column(String(80), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    last_seen_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))


class LoginCode(Base):
    """Email or phone codes for dev auth mode ("email" holds "phone:<number>" for phone codes).
    In Supabase mode, Supabase sends and checks the codes."""

    __tablename__ = "login_codes"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    email: Mapped[str] = mapped_column(String(320), index=True)
    code_hash: Mapped[str] = mapped_column(String(128))
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    used: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class Vehicle(Base):
    __tablename__ = "vehicles"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), unique=True)
    make_model: Mapped[str] = mapped_column(String(80))
    colour: Mapped[str] = mapped_column(String(40), default="")
    plate: Mapped[str] = mapped_column(String(20))
    owner: Mapped[User] = relationship(back_populates="vehicle")


class Document(Base):
    __tablename__ = "documents"
    __table_args__ = (UniqueConstraint("user_id", "kind", name="uq_document_kind"),)

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(30))  # aadhaar | driving_licence | vehicle_rc | insurance | college_id
    source: Mapped[str] = mapped_column(String(20))  # digilocker | upload
    status: Mapped[str] = mapped_column(String(20), default="pending")  # pending | verified | rejected
    number_masked: Mapped[str] = mapped_column(String(40), default="")
    issuer: Mapped[str] = mapped_column(String(120), default="")
    valid_till: Mapped[date | None] = mapped_column(Date)
    file_path: Mapped[str] = mapped_column(String(300), default="")
    digilocker_uri: Mapped[str] = mapped_column(String(200), default="")
    review_note: Mapped[str] = mapped_column(String(300), default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))

    user: Mapped[User] = relationship(back_populates="documents")
    screening: Mapped["DocumentScreening | None"] = relationship(lazy="selectin", uselist=False, cascade="all, delete-orphan")


class DocumentScreening(Base):
    """An AI model's first look at an uploaded document. Advice for the admin, never a decision."""

    __tablename__ = "document_screenings"

    document_id: Mapped[str] = mapped_column(ForeignKey("documents.id", ondelete="CASCADE"), primary_key=True)
    file_path: Mapped[str] = mapped_column(String(300), default="")  # the upload this result is about
    status: Mapped[str] = mapped_column(String(20), default="done")  # done | failed | skipped
    verdict: Mapped[str] = mapped_column(String(30), default="")  # looks_good | needs_attention | reject_suggested
    result: Mapped[dict] = mapped_column(JSON, default=dict)
    model: Mapped[str] = mapped_column(String(60), default="")
    error: Mapped[str] = mapped_column(String(300), default="")
    runs: Mapped[int] = mapped_column(Integer, default=0)  # runs on `runs_day`, for the daily limits
    runs_day: Mapped[date | None] = mapped_column(Date)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class Trip(Base):
    """A ride a driver publishes. Repeats on the given weekdays from `ride_date` onwards."""

    __tablename__ = "trips"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    driver_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    from_label: Mapped[str] = mapped_column(String(160))
    from_lat: Mapped[float] = mapped_column(Float)
    from_lng: Mapped[float] = mapped_column(Float)
    to_label: Mapped[str] = mapped_column(String(160))
    to_lat: Mapped[float] = mapped_column(Float)
    to_lng: Mapped[float] = mapped_column(Float)
    ride_date: Mapped[date] = mapped_column(Date, index=True)
    depart_time: Mapped[time] = mapped_column(Time)
    repeat_days: Mapped[list[int]] = mapped_column(JSON, default=list)  # 0 = Monday
    route_label: Mapped[str] = mapped_column(String(160), default="")
    route_coords: Mapped[list[list[float]]] = mapped_column(JSON)  # [[lng, lat], ...]
    route_cum_km: Mapped[list[float]] = mapped_column(JSON)
    distance_km: Mapped[float] = mapped_column(Float)
    duration_min: Mapped[int] = mapped_column(Integer)
    seats: Mapped[int] = mapped_column(Integer, default=1)
    fare: Mapped[int] = mapped_column(Integer)  # full-route fare in rupees, paid to the driver directly
    fare_negotiable: Mapped[bool] = mapped_column(Boolean, default=False)
    features: Mapped[list[str]] = mapped_column(JSON, default=list)  # spare_helmet | quiet | bag_space
    note: Mapped[str] = mapped_column(String(280), default="")
    women_only: Mapped[bool] = mapped_column(Boolean, default=False)
    status: Mapped[str] = mapped_column(String(20), default="open")  # open | cancelled
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)

    driver: Mapped[User] = relationship(lazy="selectin")
    pins: Mapped[list["TripPin"]] = relationship(
        back_populates="trip", lazy="selectin", order_by="TripPin.idx", cascade="all, delete-orphan"
    )


class TripPin(Base):
    __tablename__ = "trip_pins"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    trip_id: Mapped[str] = mapped_column(ForeignKey("trips.id", ondelete="CASCADE"), index=True)
    idx: Mapped[int] = mapped_column(Integer)
    label: Mapped[str] = mapped_column(String(160))
    lat: Mapped[float] = mapped_column(Float)
    lng: Mapped[float] = mapped_column(Float)
    frac: Mapped[float] = mapped_column(Float)  # position along the route, 0 to 1
    offset_min: Mapped[int] = mapped_column(Integer)
    fare: Mapped[int] = mapped_column(Integer)

    trip: Mapped[Trip] = relationship(back_populates="pins")


class Booking(Base):
    """A rider's seat on one occurrence of a trip."""

    __tablename__ = "bookings"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    trip_id: Mapped[str] = mapped_column(ForeignKey("trips.id", ondelete="CASCADE"), index=True)
    rider_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    pin_id: Mapped[str] = mapped_column(ForeignKey("trip_pins.id", ondelete="SET NULL"), nullable=True)
    ride_date: Mapped[date] = mapped_column(Date, index=True)
    # requested -> confirmed -> riding -> completed ; or declined / cancelled
    status: Mapped[str] = mapped_column(String(20), default="requested")
    fare: Mapped[int] = mapped_column(Integer)
    pickup_label: Mapped[str] = mapped_column(String(160))
    pickup_time: Mapped[time] = mapped_column(Time)
    otp: Mapped[str] = mapped_column(String(4), default="")
    message: Mapped[str] = mapped_column(String(280), default="")
    rider_rating: Mapped[int | None] = mapped_column(Integer)  # the rider's rating of the ride
    rating_tags: Mapped[list[str]] = mapped_column(JSON, default=list)
    responded_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))  # driver accepted or declined
    started_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    helmet_checked: Mapped[bool] = mapped_column(Boolean, default=False)
    cancelled_by: Mapped[str] = mapped_column(String(10), default="")  # rider | driver
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, onupdate=now)

    trip: Mapped[Trip] = relationship(lazy="selectin")
    rider: Mapped[User] = relationship(lazy="selectin")
    pin: Mapped[TripPin | None] = relationship(lazy="selectin")


class RideRequest(Base):
    """A rider asking for a ride when no published trip fits."""

    __tablename__ = "ride_requests"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    rider_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    from_label: Mapped[str] = mapped_column(String(160))
    from_lat: Mapped[float] = mapped_column(Float)
    from_lng: Mapped[float] = mapped_column(Float)
    to_label: Mapped[str] = mapped_column(String(160))
    to_lat: Mapped[float] = mapped_column(Float)
    to_lng: Mapped[float] = mapped_column(Float)
    ride_date: Mapped[date] = mapped_column(Date, index=True)
    window_start: Mapped[time] = mapped_column(Time)
    window_end: Mapped[time] = mapped_column(Time)
    note: Mapped[str] = mapped_column(String(280), default="")
    fare_negotiable: Mapped[bool] = mapped_column(Boolean, default=True)
    status: Mapped[str] = mapped_column(String(20), default="open")  # open | matched | cancelled
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)

    rider: Mapped[User] = relationship(lazy="selectin")


class Notification(Base):
    __tablename__ = "notifications"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(40))
    title: Mapped[str] = mapped_column(String(160))
    body: Mapped[str] = mapped_column(Text, default="")
    link: Mapped[str] = mapped_column(String(200), default="")
    read: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class DigilockerSession(Base):
    __tablename__ = "digilocker_sessions"

    state: Mapped[str] = mapped_column(String(64), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    code_verifier: Mapped[str] = mapped_column(String(128))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class LiveLocation(Base):
    """The driver's latest position during a confirmed ride, so any server instance can serve it."""

    __tablename__ = "live_locations"

    booking_id: Mapped[str] = mapped_column(ForeignKey("bookings.id", ondelete="CASCADE"), primary_key=True)
    lat: Mapped[float] = mapped_column(Float)
    lng: Mapped[float] = mapped_column(Float)
    phase: Mapped[str] = mapped_column(String(20))
    eta_min: Mapped[int | None] = mapped_column(Integer, nullable=True)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, onupdate=now, index=True)


class StoredFile(Base):
    """Uploaded documents, when there is no file storage service configured."""

    __tablename__ = "stored_files"

    key: Mapped[str] = mapped_column(String(200), primary_key=True)
    content_type: Mapped[str] = mapped_column(String(100))
    data: Mapped[bytes] = mapped_column(LargeBinary)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class Report(Base):
    """Something a member reports from the Safety centre. Admins answer it from the admin console."""

    __tablename__ = "reports"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    number: Mapped[int] = mapped_column(Integer, Identity(start=1001), unique=True)  # shown as CL-1001
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    booking_id: Mapped[str | None] = mapped_column(ForeignKey("bookings.id", ondelete="SET NULL"), nullable=True)
    category: Mapped[str] = mapped_column(String(40))
    priority: Mapped[str] = mapped_column(String(20), default="normal")  # normal | urgent
    body: Mapped[str] = mapped_column(Text, default="")
    status: Mapped[str] = mapped_column(String(20), default="open")  # open | in_progress | resolved
    admin_note: Mapped[str] = mapped_column(Text, default="")
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now, onupdate=now)

    user: Mapped[User] = relationship(lazy="selectin")


class PickupZone(Base):
    """Admin-managed pickup places: approved ones are safe to stop at, the others are marked not to use."""

    __tablename__ = "pickup_zones"

    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=uid)
    name: Mapped[str] = mapped_column(String(120))
    note: Mapped[str] = mapped_column(String(200), default="")
    lat: Mapped[float] = mapped_column(Float)
    lng: Mapped[float] = mapped_column(Float)
    approved: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=now)


class MapUsage(Base):
    """Google Maps calls made this month, counted so the website stops using Google before its
    free monthly allowance runs out."""

    __tablename__ = "map_usage"

    month: Mapped[str] = mapped_column(String(7), primary_key=True)  # "2026-12", Google's billing month
    kind: Mapped[str] = mapped_column(String(16), primary_key=True)  # Google: map, autocomplete, place, geocode; Ola: ola_autocomplete, ola_details, ola_reverse
    count: Mapped[int] = mapped_column(Integer, default=0)
