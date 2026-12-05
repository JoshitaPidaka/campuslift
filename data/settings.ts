import type { AdminSettings } from "@/types";

/** Admin-controlled defaults (spec sections 3, 5, 6, 7). */
export const adminSettings: AdminSettings = {
  allowedEmailDomains: [], // e.g. ["vitapstudent.ac.in"] to allow only college emails
  fareRange: { min: 10, max: 50 },
  walkingRadiusM: 500,
  freeCancelMinutes: 30,
  noShowGraceMinutes: 5,
  driverLateFreeCancelMinutes: 10,
  paymentMethods: ["upi", "cash"],
  womenOnlyMatching: false,
  termsVersion: "2026-12-01",
};
