/**
 * Email OTP auth — MOCKED.
 * Rules from the spec: 6-digit code, valid 10 min, resend after 30 s,
 * 5 wrong tries then a 15-minute lock. Swap this file for real API calls later.
 */
import { adminSettings } from "@/data/settings";
import { users } from "@/data/users";
import type { User } from "@/types";
import { ApiError, delay, uid } from "./_mock";

export const OTP_LENGTH = 6;
export const OTP_TTL_MS = 10 * 60 * 1000;
export const OTP_RESEND_MS = 30 * 1000;
export const OTP_MAX_TRIES = 5;
export const OTP_LOCK_MS = 15 * 60 * 1000;

interface OtpRecord {
  code: string;
  expiresAt: number;
  sentAt: number;
  tries: number;
  lockedUntil?: number;
}

const otpStore = new Map<string, OtpRecord>();

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export function validateEmail(email: string): string | null {
  const e = email.trim().toLowerCase();
  if (!EMAIL_RE.test(e)) return "Enter a valid email address.";
  const domains = adminSettings.allowedEmailDomains;
  if (domains.length && !domains.some((d) => e.endsWith(`@${d}`))) {
    return `Use your college email (${domains.map((d) => "@" + d).join(", ")}).`;
  }
  return null;
}

export interface SendOtpResult {
  email: string;
  resendAvailableAt: number;
  expiresAt: number;
  /** Dev only: lets the UI show the code in a toast. Never returned by a real backend. */
  devCode?: string;
}

export async function sendOtp(rawEmail: string): Promise<SendOtpResult> {
  const email = rawEmail.trim().toLowerCase();
  const err = validateEmail(email);
  if (err) throw new ApiError("invalid_email", err);

  const now = Date.now();
  const existing = otpStore.get(email);
  if (existing?.lockedUntil && existing.lockedUntil > now) {
    throw new ApiError("locked", "Too many wrong codes. Try again later.", { lockedUntil: existing.lockedUntil });
  }
  if (existing && now - existing.sentAt < OTP_RESEND_MS) {
    throw new ApiError("too_soon", "Please wait before requesting a new code.", {
      resendAvailableAt: existing.sentAt + OTP_RESEND_MS,
    });
  }

  const code = Array.from(crypto.getRandomValues(new Uint8Array(OTP_LENGTH)), (b) => b % 10).join("");
  const record: OtpRecord = { code, sentAt: now, expiresAt: now + OTP_TTL_MS, tries: 0 };
  otpStore.set(email, record);

  return delay({
    email,
    resendAvailableAt: now + OTP_RESEND_MS,
    expiresAt: record.expiresAt,
    devCode: process.env.NODE_ENV !== "production" ? code : undefined,
  });
}

export interface VerifyOtpResult {
  user: User;
  isNewUser: boolean;
}

export async function verifyOtp(rawEmail: string, code: string): Promise<VerifyOtpResult> {
  const email = rawEmail.trim().toLowerCase();
  const rec = otpStore.get(email);
  const now = Date.now();
  await delay(null, 300);

  if (!rec) throw new ApiError("no_code", "Request a new code.");
  if (rec.lockedUntil && rec.lockedUntil > now) {
    throw new ApiError("locked", "Too many wrong codes. Try again in 15 minutes.", { lockedUntil: rec.lockedUntil });
  }
  if (rec.expiresAt < now) throw new ApiError("expired", "This code has expired. Request a new one.");

  if (rec.code !== code) {
    rec.tries += 1;
    if (rec.tries >= OTP_MAX_TRIES) {
      rec.lockedUntil = now + OTP_LOCK_MS;
      throw new ApiError("locked", "Too many wrong codes. Try again in 15 minutes.", { lockedUntil: rec.lockedUntil });
    }
    throw new ApiError("wrong_code", `That code didn't match. ${OTP_MAX_TRIES - rec.tries} tries left.`);
  }

  otpStore.delete(email);
  const existing = users.find((u) => u.email === email);
  if (existing) return { user: structuredClone(existing), isNewUser: false };

  const user: User = {
    id: uid("u"),
    email,
    emailVerified: true,
    name: "",
    roles: [],
    reliabilityScore: 100,
    status: "active",
    onboardingComplete: false,
  };
  return { user, isNewUser: true };
}

export async function acceptTerms(user: User, version = adminSettings.termsVersion): Promise<User> {
  return delay({ ...user, termsVersionAccepted: version, termsAcceptedAt: new Date().toISOString() });
}

export function needsTermsReacceptance(user: User) {
  return user.termsVersionAccepted !== adminSettings.termsVersion;
}
