import type { DriverProfile, EmergencyContact, User } from "@/types";

export const users: User[] = [
  {
    id: "u_aarav",
    email: "aarav@student.example.edu",
    emailVerified: true,
    name: "Aarav Reddy",
    phone: "+91 90000 00001",
    dateOfBirth: "2004-06-14",
    gender: "male",
    college: "Sample University",
    roles: ["driver", "passenger"],
    ratingAsDriver: { average: 4.8, count: 42 },
    ratingAsPassenger: { average: 4.9, count: 11 },
    reliabilityScore: 96,
    status: "active",
    termsVersionAccepted: "2026-12-01",
    termsAcceptedAt: "2026-12-01T09:00:00.000Z",
    onboardingComplete: true,
  },
  {
    id: "u_meera",
    email: "meera@student.example.edu",
    emailVerified: true,
    name: "Meera Iyer",
    phone: "+91 90000 00002",
    dateOfBirth: "2005-02-02",
    gender: "female",
    college: "Sample University",
    roles: ["passenger"],
    ratingAsPassenger: { average: 4.7, count: 18 },
    reliabilityScore: 92,
    status: "active",
    termsVersionAccepted: "2026-12-01",
    termsAcceptedAt: "2026-12-01T10:00:00.000Z",
    onboardingComplete: true,
  },
];

export const emergencyContacts: EmergencyContact[] = [
  { id: "ec_1", userId: "u_meera", name: "Lakshmi Iyer", relation: "Mother", phone: "+91 90000 10001", primary: true },
];

export const driverProfiles: DriverProfile[] = [
  {
    userId: "u_aarav",
    bikeModel: "Retro roadster 350",
    bikeColour: "Navy blue",
    plate: "AP 07 XX 1234",
    helmetDeclaration: true,
    approvalStatus: "approved",
    documents: [
      { kind: "licence", status: "approved", expiresAt: "2031-06-14" },
      { kind: "rc", status: "approved" },
      { kind: "insurance", status: "approved", expiresAt: "2027-03-31" },
      { kind: "puc", status: "approved", expiresAt: "2027-01-10" },
      { kind: "college_id", status: "approved" },
      { kind: "selfie", status: "approved" },
    ],
  },
];
