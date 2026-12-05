"use client";

import { ArrowLeft, ArrowRight, Check, MailCheck } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { api, ApiError, getToken } from "@/lib/client/api";
import { useSession } from "@/lib/client/session";
import type { Me } from "@/lib/client/types";
import { cn } from "@/lib/utils";
import { Field, Segmented, Spinner, TextInput } from "./kit";

type Step = "email" | "code" | "profile" | "terms";
type Role = "rider" | "driver" | "login";

const COPY: Record<Role, { eyebrow: string; title: string; body: string; image: string; caption: string }> = {
  rider: {
    eyebrow: "Need a ride?",
    title: "Find a seat on a ride already going your way.",
    body: "Log in with your email. We send a 6-digit code, no password to remember.",
    image: "/media/ride-b/0010.webp",
    caption: "Pickups happen at pins the driver chose on their own route.",
  },
  driver: {
    eyebrow: "Offer a ride",
    title: "Share the empty seat on the ride you already make.",
    body: "Log in with your email. Before your first ride, we check your licence and vehicle RC.",
    image: "/media/stills/phone-routes.webp",
    caption: "You pick the road and up to six pickup pins. Riders come to you.",
  },
  login: {
    eyebrow: "Welcome back",
    title: "Log in to CampusLift.",
    body: "Enter your email and we will send you a 6-digit code.",
    image: "/media/stills/road-undavalli.webp",
    caption: "Shared bike rides between Vijayawada, Mangalagiri and VIT-AP.",
  },
};

const RULES = [
  "I am a current student or staff member, and the details I give are true.",
  "Riders wear a helmet. Drivers carry a licence, RC and valid insurance.",
  "The fare is a cost share for fuel, not a taxi fare. No profit is made.",
  "I share the 4-digit pickup code only once I am with my driver.",
  "I will cancel early if my plans change, and report anything unsafe.",
];

const slide = {
  initial: { opacity: 0, x: 28 },
  animate: { opacity: 1, x: 0, transition: { duration: 0.34, ease: [0.23, 1, 0.32, 1] as const } },
  exit: { opacity: 0, x: -20, transition: { duration: 0.18 } },
};

export function AuthFlow() {
  const params = useSearchParams();
  const router = useRouter();
  const roleParam = params.get("role");
  const role: Role = roleParam === "driver" ? "driver" : roleParam === "rider" || roleParam === "passenger" ? "rider" : "login";
  const next = params.get("next");
  const copy = COPY[role];
  const { signIn, setMe, me } = useSession();

  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [devCode, setDevCode] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(() =>
    params.get("link") === "expired" ? "That login link has expired or was already used. Ask for a new code." : null,
  );
  const [resendAt, setResendAt] = useState(0);
  const [now, setNow] = useState(() => Date.now());

  const [profile, setProfile] = useState({
    name: "",
    phone: "",
    gender: "",
    programme: "",
    emergency_name: "",
    emergency_phone: "",
  });
  const [agreed, setAgreed] = useState(false);
  const verifying = useRef(false);
  const emailRef = useRef<HTMLInputElement>(null);

  const destination = () => {
    if (next?.startsWith("/app")) return next;
    return `/app?welcome=1${role !== "login" ? `&intent=${role}` : ""}`;
  };

  // Already signed in: skip straight past the form
  useEffect(() => {
    if (!getToken()) return;
    api<Me>("/me")
      .then((u) => {
        setMe(u);
        if (u.onboarded) router.replace(destination());
        else {
          setProfile((p) => ({ ...p, name: u.name === u.first ? "" : u.name }));
          setStep(u.name && u.name !== u.first ? "terms" : "profile");
        }
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (step !== "code") return;
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, [step]);

  async function sendCode(e?: FormEvent) {
    e?.preventDefault();
    setError(null);
    const value = email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(value)) {
      setError("Enter a valid email address.");
      emailRef.current?.focus();
      return;
    }
    setBusy(true);
    try {
      const r = await api<{ sent: boolean; dev_code: string | null }>("/auth/code", { body: { email: value } });
      setDevCode(r.dev_code);
      setCode("");
      setResendAt(Date.now() + 30_000);
      setNow(Date.now());
      setStep("code");
    } catch (err) {
      setError((err as ApiError).message);
    } finally {
      setBusy(false);
    }
  }

  async function verify(value = code) {
    // Filling the boxes also fires onComplete, so ignore a second call while one is running
    if (value.length !== 6 || verifying.current) return;
    verifying.current = true;
    setError(null);
    setBusy(true);
    try {
      const r = await api<{ token: string; user: Me }>("/auth/verify", {
        body: { email: email.trim().toLowerCase(), code: value },
      });
      signIn(r.token, r.user);
      if (r.user.onboarded) {
        toast.success(`Welcome back, ${r.user.first}`);
        router.replace(destination());
      } else {
        setStep(r.user.name && r.user.name !== r.user.first ? "terms" : "profile");
      }
    } catch (err) {
      setError((err as ApiError).message);
      setCode("");
    } finally {
      verifying.current = false;
      setBusy(false);
    }
  }

  function saveProfile(e: FormEvent) {
    e.preventDefault();
    if (profile.name.trim().length < 2) return setError("Enter your full name.");
    if (!/^[6-9]\d{9}$/.test(profile.phone.replace(/\D/g, "").slice(-10))) return setError("Enter a 10-digit mobile number.");
    setError(null);
    setStep("terms");
  }

  async function finish() {
    if (!agreed) return setError("Tick the box to agree to the community rules.");
    setBusy(true);
    setError(null);
    try {
      const u = await api<Me>("/me", {
        method: "PUT",
        body: { ...profile, phone: profile.phone.replace(/\D/g, "").slice(-10), accept_terms: true, women_only: false },
      });
      setMe(u);
      toast.success(`You're in, ${u.first}`);
      router.replace(destination());
    } catch (err) {
      setError((err as ApiError).message);
    } finally {
      setBusy(false);
    }
  }

  const stepIndex = { email: 0, code: 1, profile: 2, terms: 3 }[step];
  const wait = Math.max(0, Math.ceil((resendAt - now) / 1000));

  return (
    <div className="grid min-h-svh lg:grid-cols-[1.05fr_1fr]">
      {/* Picture side */}
      <div className="relative hidden overflow-hidden bg-espresso lg:block">
        <motion.div
          initial={{ scale: 1.08, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 1.2, ease: [0.23, 1, 0.32, 1] }}
          className="absolute inset-0"
        >
          <Image src={copy.image} alt="" fill priority sizes="55vw" className="object-cover" />
        </motion.div>
        <div className="absolute inset-0 bg-gradient-to-t from-navy via-navy/30 to-navy/10" />
        <div className="absolute inset-x-0 bottom-0 p-12">
          <p className="max-w-sm text-lg leading-snug font-semibold text-porcelain/90">{copy.caption}</p>
        </div>
      </div>

      {/* Form side */}
      <div className="flex flex-col px-5 pt-[max(1.25rem,env(safe-area-inset-top))] pb-10 sm:px-10">
        <div className="flex items-center justify-between">
          <Link href="/" className="-m-1 rounded-md p-1" aria-label="CampusLift home">
            <Logo />
          </Link>
          {step === "email" && role !== "login" && (
            <Link href="/auth" className="text-sm font-semibold text-porcelain/60 hover:text-porcelain">
              I have an account
            </Link>
          )}
        </div>

        <div className="mx-auto flex w-full max-w-[26rem] flex-1 flex-col justify-center py-12">
          {/* progress */}
          <div className="mb-10 flex gap-1.5" aria-hidden>
            {[0, 1, 2, 3].map((i) => (
              <span key={i} className="h-1 flex-1 overflow-hidden rounded-full bg-porcelain/10">
                <motion.span
                  className="block h-full bg-mauve"
                  initial={false}
                  animate={{ width: i <= stepIndex ? "100%" : "0%" }}
                  transition={{ duration: 0.4, ease: [0.23, 1, 0.32, 1] }}
                />
              </span>
            ))}
          </div>

          <AnimatePresence mode="wait" initial={false}>
            {step === "email" && (
              <motion.form key="email" {...slide} onSubmit={sendCode} className="grid gap-7" noValidate>
                <div>
                  <p className="mb-2 text-sm font-semibold text-mauve">{copy.eyebrow}</p>
                  <h1 className="text-[2rem] sm:text-[2.3rem]">{copy.title}</h1>
                  <p className="mt-3 leading-relaxed text-porcelain/65">{copy.body}</p>
                </div>
                <Field label="Email" htmlFor="email" error={error}>
                  <TextInput
                    ref={emailRef}
                    id="email"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    autoFocus
                    placeholder="you@vitapstudent.ac.in"
                    value={email}
                    aria-invalid={!!error}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </Field>
                <Button type="submit" size="lg" disabled={busy} className="w-full">
                  {busy ? <Spinner /> : null} Send code <ArrowRight className="size-4" aria-hidden />
                </Button>
                <p className="text-xs leading-relaxed text-porcelain/45">
                  By continuing you agree to the{" "}
                  <Link href="/legal/terms" className="underline underline-offset-2 hover:text-porcelain">
                    terms
                  </Link>{" "}
                  and{" "}
                  <Link href="/legal/privacy" className="underline underline-offset-2 hover:text-porcelain">
                    privacy notice
                  </Link>
                  .
                </p>
              </motion.form>
            )}

            {step === "code" && (
              <motion.div key="code" {...slide} className="grid gap-7">
                <div>
                  <span className="mb-5 grid size-12 place-items-center rounded-2xl bg-navy-2 text-mauve">
                    <MailCheck className="size-6" aria-hidden />
                  </span>
                  <h1 className="text-[2rem]">Check your email</h1>
                  <p className="mt-3 leading-relaxed text-porcelain/65">
                    We sent a 6-digit code to <span className="font-semibold text-porcelain">{email.trim().toLowerCase()}</span>.
                    It works for 10 minutes.
                  </p>
                </div>
                {devCode && (
                  <button
                    type="button"
                    onClick={() => {
                      setCode(devCode);
                      verify(devCode);
                    }}
                    className="rounded-2xl border border-dashed border-smoky/50 bg-smoky/10 px-4 py-3 text-left text-sm leading-relaxed text-porcelain/80 transition-colors hover:bg-smoky/15"
                  >
                    <span className="font-semibold text-porcelain">Test mode:</span> email sending is not connected yet, so
                    here is your code: <span className="font-bold tracking-[0.2em] text-porcelain">{devCode}</span>. Tap to use
                    it.
                  </button>
                )}
                <div className="grid gap-2">
                  <InputOTP
                    maxLength={6}
                    value={code}
                    onChange={(v) => {
                      setCode(v.replace(/\D/g, ""));
                      setError(null);
                    }}
                    onComplete={(v: string) => verify(v)}
                    autoFocus
                    inputMode="numeric"
                    pattern="^[0-9]*$"
                    disabled={busy}
                    aria-label="6-digit code"
                    containerClassName="justify-between"
                  >
                    <InputOTPGroup className="w-full justify-between gap-2">
                      {Array.from({ length: 6 }, (_, i) => (
                        <InputOTPSlot
                          key={i}
                          index={i}
                          aria-invalid={!!error}
                          className="h-14 flex-1 rounded-xl border border-porcelain/10 bg-navy-2 text-xl font-bold first:rounded-xl last:rounded-xl data-[active=true]:border-smoky data-[active=true]:ring-[3px] data-[active=true]:ring-smoky/25"
                        />
                      ))}
                    </InputOTPGroup>
                  </InputOTP>
                  {error && (
                    <p role="alert" className="text-sm text-[#e6a5a0]">
                      {error}
                    </p>
                  )}
                </div>
                <Button size="lg" className="w-full" disabled={busy || code.length !== 6} onClick={() => verify()}>
                  {busy ? <Spinner /> : null} Verify and continue
                </Button>
                <div className="flex items-center justify-between text-sm">
                  <button
                    type="button"
                    onClick={() => {
                      setStep("email");
                      setError(null);
                    }}
                    className="inline-flex items-center gap-1.5 font-semibold text-porcelain/60 hover:text-porcelain"
                  >
                    <ArrowLeft className="size-4" aria-hidden /> Change email
                  </button>
                  <button
                    type="button"
                    disabled={wait > 0 || busy}
                    onClick={() => sendCode()}
                    className="font-semibold text-mauve tabular-nums disabled:text-porcelain/40"
                  >
                    {wait > 0 ? `Resend in ${wait}s` : "Resend code"}
                  </button>
                </div>
              </motion.div>
            )}

            {step === "profile" && (
              <motion.form key="profile" {...slide} onSubmit={saveProfile} className="grid gap-6" noValidate>
                <div>
                  <p className="mb-2 text-sm font-semibold text-mauve">Email verified</p>
                  <h1 className="text-[2rem]">Tell riders who you are</h1>
                  <p className="mt-3 leading-relaxed text-porcelain/65">
                    Your first name and programme show on rides. Your number is shared only after a ride is confirmed.
                  </p>
                </div>
                <Field label="Full name" htmlFor="name">
                  <TextInput
                    id="name"
                    autoComplete="name"
                    autoFocus
                    value={profile.name}
                    onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                  />
                </Field>
                <div className="grid gap-6 sm:grid-cols-2">
                  <Field label="Mobile number" htmlFor="phone">
                    <TextInput
                      id="phone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel-national"
                      placeholder="98xxxxxxxx"
                      value={profile.phone}
                      onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
                    />
                  </Field>
                  <Field label="Programme and year" htmlFor="programme">
                    <TextInput
                      id="programme"
                      placeholder="B.Tech CSE, 2nd year"
                      value={profile.programme}
                      onChange={(e) => setProfile({ ...profile, programme: e.target.value })}
                    />
                  </Field>
                </div>
                <Field label="Gender" hint="Used only for women-only rides.">
                  <Segmented
                    id="gender"
                    value={profile.gender}
                    onChange={(g) => setProfile({ ...profile, gender: g })}
                    options={[
                      { value: "woman", label: "Woman" },
                      { value: "man", label: "Man" },
                      { value: "other", label: "Other" },
                    ]}
                  />
                </Field>
                <div className="grid gap-6 sm:grid-cols-2">
                  <Field label="Emergency contact" htmlFor="ecn">
                    <TextInput
                      id="ecn"
                      placeholder="Name"
                      value={profile.emergency_name}
                      onChange={(e) => setProfile({ ...profile, emergency_name: e.target.value })}
                    />
                  </Field>
                  <Field label="Their number" htmlFor="ecp">
                    <TextInput
                      id="ecp"
                      type="tel"
                      inputMode="tel"
                      value={profile.emergency_phone}
                      onChange={(e) => setProfile({ ...profile, emergency_phone: e.target.value })}
                    />
                  </Field>
                </div>
                {error && (
                  <p role="alert" className="text-sm text-[#e6a5a0]">
                    {error}
                  </p>
                )}
                <Button type="submit" size="lg" className="w-full">
                  Continue <ArrowRight className="size-4" aria-hidden />
                </Button>
              </motion.form>
            )}

            {step === "terms" && (
              <motion.div key="terms" {...slide} className="grid gap-7">
                <div>
                  <p className="mb-2 text-sm font-semibold text-mauve">Last step</p>
                  <h1 className="text-[2rem]">The community rules</h1>
                  <p className="mt-3 leading-relaxed text-porcelain/65">Five promises everyone on CampusLift makes.</p>
                </div>
                <ol className="grid gap-3">
                  {RULES.map((r, i) => (
                    <motion.li
                      key={r}
                      initial={{ opacity: 0, y: 10 }}
                      animate={{ opacity: 1, y: 0, transition: { delay: 0.06 * i + 0.1, duration: 0.3 } }}
                      className="flex gap-3.5 rounded-2xl bg-navy-2/70 px-4 py-3.5 text-[0.95rem] leading-snug text-porcelain/85"
                    >
                      <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-espresso-2 text-xs font-bold text-mauve">
                        {i + 1}
                      </span>
                      {r}
                    </motion.li>
                  ))}
                </ol>
                <label className="flex cursor-pointer items-start gap-3 text-sm leading-relaxed text-porcelain/80">
                  <input
                    type="checkbox"
                    checked={agreed}
                    onChange={(e) => {
                      setAgreed(e.target.checked);
                      setError(null);
                    }}
                    className="peer sr-only"
                  />
                  <span
                    className={cn(
                      "mt-0.5 grid size-5 shrink-0 place-items-center rounded-md border transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-smoky",
                      agreed ? "border-mauve bg-mauve text-navy" : "border-porcelain/30",
                    )}
                  >
                    {agreed && <Check className="size-3.5" strokeWidth={3} aria-hidden />}
                  </span>
                  I agree to the community rules, the{" "}
                  <Link href="/legal/terms" className="contents underline">
                    terms
                  </Link>{" "}
                  and the privacy notice.
                </label>
                {error && (
                  <p role="alert" className="text-sm text-[#e6a5a0]">
                    {error}
                  </p>
                )}
                <Button size="lg" className="w-full" disabled={busy} onClick={finish}>
                  {busy ? <Spinner /> : null} {me?.first ? `Start riding, ${me.first}` : "Start riding"}
                </Button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
