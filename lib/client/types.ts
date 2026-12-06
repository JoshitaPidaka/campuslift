export type DocStatus = "verified" | "in_review" | "action_needed" | "not_started";

export interface Vehicle {
  make_model: string;
  colour: string;
  plate: string;
}

export interface PublicUser {
  id: string;
  name: string;
  first: string;
  initials: string;
  programme: string;
  driver_verified: boolean;
  student_verified: boolean;
  vehicle: Vehicle | null;
  is_demo: boolean;
}

export interface Me extends PublicUser {
  email: string;
  phone: string;
  gender: string;
  women_only: boolean;
  emergency_name: string;
  emergency_phone: string;
  terms_accepted: boolean;
  onboarded: boolean;
  is_admin: boolean;
  rider_status: DocStatus;
  driver_status: DocStatus;
}

export interface Place {
  label: string;
  detail?: string;
  lat: number;
  lng: number;
  campus?: boolean;
}

export type LngLat = [number, number];

export interface RouteOption {
  id: string;
  label: string;
  distance_km: number;
  duration_min: number;
  coords: LngLat[];
  suggested_fare: number;
}

export interface Pin {
  id: string;
  idx: number;
  label: string;
  lat: number;
  lng: number;
  frac: number;
  offset_min: number;
  fare: number;
}

export interface Trip {
  id: string;
  driver: PublicUser;
  origin: Place;
  destination: Place;
  ride_date: string;
  depart_time: string;
  repeat_days: number[];
  route_label: string;
  distance_km: number;
  duration_min: number;
  seats: number;
  fare: number;
  note: string;
  women_only: boolean;
  status: string;
  pins: Pin[];
  route?: LngLat[];
}

export interface TripDetail extends Trip {
  date: string | null;
  seats_left: number;
  my_booking_id: string | null;
}

export interface MyTrip extends Trip {
  next_date: string | null;
  seats_left: number;
}

export type BookingStatus = "requested" | "confirmed" | "riding" | "completed" | "declined" | "cancelled";

export interface Booking {
  id: string;
  status: BookingStatus;
  role: "rider" | "driver";
  ride_date: string;
  fare: number;
  pickup_label: string;
  pickup_time: string;
  pin: Pin | null;
  message: string;
  otp: string | null;
  rider: PublicUser;
  trip: Trip;
  rating: number | null;
  created_at: string;
  live?: LiveLocation | null;
  driver_phone?: string;
  rider_phone?: string;
}

export interface SearchCard {
  trip_id: string;
  date: string;
  driver: PublicUser;
  fare: number;
  pickup: Pin & { time: string };
  walk_km: number;
  walk_min: number;
  destination: string;
  route_label: string;
  depart_time: string;
  duration_min: number;
  women_only: boolean;
  repeat_days: number[];
  seats_left: number;
}

export interface RideRequest {
  id: string;
  rider: PublicUser;
  origin: Place;
  destination: Place;
  ride_date: string;
  window_start: string;
  window_end: string;
  note: string;
  status: string;
}

export interface Summary {
  now: string;
  rider_booking: Booking | null;
  driver_next: { date: string; trip: Trip; depart_time: string } | null;
  driver_waiting: Booking[];
  driver_confirmed: Booking[];
  open_requests: number;
  unread: number;
}

export interface AppNotification {
  id: string;
  kind: string;
  title: string;
  body: string;
  link: string;
  read: boolean;
  created_at: string;
}

export interface Doc {
  id: string;
  kind: string;
  source: "digilocker" | "upload";
  status: "pending" | "verified" | "rejected";
  number_masked: string;
  issuer: string;
  valid_till: string | null;
  review_note: string;
  created_at: string;
  has_file: boolean;
  /** The AI's first look, while the document waits for an admin. */
  check: { verdict: Verdict; message: string } | null;
}

export type Verdict = "looks_good" | "needs_attention" | "reject_suggested";

/** What the admin sees from the AI check. Advice only: the admin decides. */
export interface Screening {
  status: "done" | "failed" | "skipped";
  verdict: Verdict | "";
  summary: string;
  suggested_note: string;
  document_type: string;
  extracted: Partial<{
    name: string;
    number: string;
    number_last4: string;
    date_of_birth: string;
    valid_till: string;
    issuer: string;
    vehicle_classes: string[];
    registration_number: string;
    vehicle: string;
  }>;
  checks: { check: string; result: "pass" | "fail" | "unclear"; note: string }[];
  error: string;
  model: string;
  at: string;
}

export interface LiveLocation {
  type: "location";
  booking_id: string;
  lat: number;
  lng: number;
  eta_min?: number;
  phase: "to_pickup" | "to_destination";
}
