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
  /** Aadhaar checked */
  id_verified: boolean;
  /** Optional college ID checked */
  student_verified: boolean;
  vehicle: Vehicle | null;
  is_demo: boolean;
}

export interface Me extends PublicUser {
  email: string;
  phone: string;
  phone_verified: boolean;
  date_of_birth: string | null;
  adult: boolean;
  terms_accepted_at: string | null;
  created_at: string;
  prefs: { location_sharing: boolean };
  student_status: DocStatus;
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
  fare_negotiable: boolean;
  estimated_fare: number;
  features: Feature[];
  note: string;
  women_only: boolean;
  status: string;
  pins: (Pin & { zone?: Zone | null })[];
  route?: LngLat[];
}

export type Feature = "spare_helmet" | "quiet" | "bag_space";

export interface Zone {
  name: string;
  approved: boolean;
  note: string;
}

export interface DriverStats {
  rating: number | null;
  ratings: number;
  completed: number;
  responds_min: number | null;
  cancel_percent: number | null;
}

export interface TripDetail extends Trip {
  date: string | null;
  seats_left: number;
  my_booking_id: string | null;
  driver_stats: DriverStats;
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
  rating_tags: string[];
  helmet_checked: boolean;
  created_at: string;
  live?: LiveLocation | null;
  driver_phone?: string;
  rider_phone?: string;
}

export interface SearchCard {
  trip_id: string;
  date: string;
  driver: PublicUser;
  driver_stats: DriverStats | null;
  fare: number;
  fare_negotiable: boolean;
  estimated_fare: number;
  features: Feature[];
  arrive_time: string;
  pickup: Pin & { time: string; zone: Zone | null };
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
  fare_negotiable: boolean;
  estimated_fare: number;
}

export interface Trust {
  completed: number;
  as_driver: number;
  as_rider: number;
  rating: { average: number; count: number } | null;
  on_time: { percent: number; of: number } | null;
  tags: { tag: string; count: number }[];
  responds_min: number | null;
}

export interface AuthSession {
  id: string;
  device: string;
  city: string;
  last_seen_at: string;
  created_at: string;
  current: boolean;
  stale: boolean;
}

export type ReportStatus = "open" | "in_progress" | "resolved";

export interface Report {
  id: string;
  case: string;
  category: string;
  category_label: string;
  priority: "normal" | "urgent";
  body: string;
  booking_id: string | null;
  status: ReportStatus;
  admin_note: string;
  created_at: string;
  updated_at: string;
  user?: PublicUser & { email: string; phone: string };
}

export interface PickupZone extends Zone {
  id: string;
  lat: number;
  lng: number;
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
