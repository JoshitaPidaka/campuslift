/**
 * Core CampusLift records (spec section 10).
 * These mirror the future backend schema so mock data can be swapped out
 * by changing only /lib/api/*.ts.
 */

export type ID = string;
export type ISODate = string;

export type Role = "driver" | "passenger";
export type UserStatus = "active" | "warned" | "suspended" | "banned" | "pending_deletion";
export type Gender = "female" | "male" | "non_binary" | "prefer_not";

export interface LatLng {
  lat: number;
  lng: number;
}

export interface User {
  id: ID;
  email: string;
  emailVerified: boolean;
  name: string;
  phone?: string;
  dateOfBirth?: ISODate;
  gender?: Gender;
  college?: string;
  photoUrl?: string;
  roles: Role[];
  ratingAsDriver?: { average: number; count: number };
  ratingAsPassenger?: { average: number; count: number };
  reliabilityScore: number; // 0–100
  status: UserStatus;
  termsVersionAccepted?: string;
  termsAcceptedAt?: ISODate;
  onboardingComplete: boolean;
}

export interface EmergencyContact {
  id: ID;
  userId: ID;
  name: string;
  relation: string;
  phone: string;
  primary: boolean;
}

export type DocumentKind =
  | "licence"
  | "rc"
  | "owner_permission"
  | "insurance"
  | "puc"
  | "college_id"
  | "selfie";

export type ReviewStatus = "not_submitted" | "submitted" | "under_review" | "approved" | "needs_changes";

export interface DriverDocument {
  kind: DocumentKind;
  status: ReviewStatus;
  fileUrl?: string;
  expiresAt?: ISODate;
  reviewNote?: string;
}

export interface DriverProfile {
  userId: ID;
  documents: DriverDocument[];
  bikeModel: string;
  bikeColour: string;
  plate: string; // shown to passengers only after booking
  helmetDeclaration: boolean;
  approvalStatus: ReviewStatus;
}

export interface Stop {
  id: ID;
  name: string;
  location: LatLng;
  popular: boolean;
}

export type TripStatus = "open" | "full" | "started" | "completed" | "cancelled";
export type Weekday = "mon" | "tue" | "wed" | "thu" | "fri" | "sat" | "sun";

export interface Route {
  id: ID;
  polyline: LatLng[];
  distanceKm: number;
  durationMin: number;
  label?: string;
}

export interface Trip {
  id: ID;
  driverId: ID;
  from: { label: string; location: LatLng };
  to: { label: string; location: LatLng };
  route: Route;
  departureAt: ISODate;
  repeatDays: Weekday[];
  fare: number; // INR per seat
  seats: 1;
  seatsBooked: number;
  status: TripStatus;
}

export interface Pin {
  id: ID;
  tripId: ID;
  name: string;
  location: LatLng;
  order: number;
  etaAt: ISODate;
}

export type PaymentMethod = "upi" | "cash";
export type PaymentStatus = "pending" | "paid" | "refunded";
export type BookingStatus = "booked" | "live" | "riding" | "completed" | "cancelled";

export interface Booking {
  id: ID;
  tripId: ID;
  passengerId: ID;
  pickupPinId: ID;
  dropoff: { label: string; location: LatLng; etaAt: ISODate };
  fare: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  status: BookingStatus;
  cancellationReason?: string;
  createdAt: ISODate;
}

export type RideEventType = "arrived" | "otp_verified" | "started" | "off_route" | "long_stop" | "sos" | "ended";

export interface RideEvent {
  id: ID;
  bookingId: ID;
  type: RideEventType;
  at: ISODate;
  location?: LatLng;
}

export interface ChatMessage {
  id: ID;
  bookingId: ID;
  senderId: ID;
  text: string;
  at: ISODate;
  read: boolean;
}

export interface Rating {
  id: ID;
  bookingId: ID;
  fromUserId: ID;
  toUserId: ID;
  stars: 1 | 2 | 3 | 4 | 5;
  tags: string[];
  comment?: string;
}

export interface AdminSettings {
  allowedEmailDomains: string[]; // empty = any domain
  fareRange: { min: number; max: number };
  walkingRadiusM: number;
  freeCancelMinutes: number;
  noShowGraceMinutes: number;
  driverLateFreeCancelMinutes: number;
  paymentMethods: PaymentMethod[];
  womenOnlyMatching: boolean;
  termsVersion: string;
}
