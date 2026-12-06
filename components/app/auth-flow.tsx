"use client";

import { ArrowLeft, ArrowRight, AtSign, Check, MailCheck, MessageSquareText } from "lucide-react";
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
type Channel = "email" | "phone";
type Role = "rider" | "driver" | "login";

const COPY: Record<Role, { eyebrow: string; title: string; body: string; image: string; caption: string }> = {
  rider: {
    eyebrow: "Need a ride?",
    title: "Find a seat on a ride already going your way.",
    body: "We send a 6-digit code to your email or phone. No password to remember.",
    image: "/media/ride-b/0010.webp",
    caption: "Pickups happen at pins the driver chose on their own route.",
  },
  driver: {
    eyebrow: "Offer a ride",
    title: "Share the empty seat on the ride you already make.",
    body: "Sign in with a one-time code. Before your first ride, we check your Aadhaar, driving licence and vehicle RC.",
    image: "/media/stills/phone-routes.webp",
    caption: "You pick the road and up to six pickup pins. Riders come to you.",
  },
  login: {
    eyebrow: "Welcome back",
    title: "Log in to CampusLift.",
    body: "Enter your email or mobile number and we will send you a 6-digit code.",
    image: "/media/stills/road-undavalli.webp",
    caption: "Shared bike rides between Vijayawada, Mangalagiri, Guntur and campus.",
  },
};

const RULES = [
  "I am 18 or older, and the details and documents I give are true and my own.",
  "Both of us wear helmets. As a driver I carry a valid licence, RC and insurance.",
  "Any cost share is agreed and paid directly between us, in cash or UPI. CampusLift never handles money.",
  "CampusLift only connects people. Each ride is my own choice, taken at my own risk.",
  "I share the pickup code only once I am with my driver, and I report anything unsafe.",
];

/** Latest date of birth that is 18 today, as YYYY-MM-DD. */
function adultCutoff() {
  const d = new Date();
  d.setFullYear(d.getFullYear() - 18);
  return d.toISOString().slice(0, 10);
}

function ageOn(dob: string) {
  const b = new Date(dob + "T00:00:00");
  const n = new Date();
  let a = n.getFullYear() - b.getFullYear();
  if (n.getMonth() < b.getMonth() || (n.getMonth() === b.getMonth() && n.getDate() < b.getDate())) a -= 1;
  return a;
}

const tenDigits = (v: string) => v.replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "").slice(-10);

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
  const [channel, setChannel] = useState<Channel>("email");
  const [phoneOn, setPhoneOn] = useState(false);
  const [email, setEmail] = useState("");
  const [mobile, setMobile] = useState("");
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
    date_of_birth: "",
    programme: "",
    emergency_name: "",
    emergency_phone: "",
  });
  const [agreed, setAgreed] = useState(false);
  const verifying = useRef(false);
  const emailRef = useRef<HTMLInputElement>(null);
  const contact = channel === "email" ? { email: email.trim().toLowerCase() } : { phone: tenDigits(mobile) };
  const contactLabel = channel === "email" ? email.trim().toLowerCase() : `+91 ${tenDigits(mobile).replace(/(\d{5})(\d{5})/, "$1 $2")}`;

  // Text-message codes appear once the SMS provider is switched on
  useEffect(() => {
    api<{ phone?: boolean }>("/auth/config")
      .then((c) => setPhoneOn(!!c.phone))
      .catch(() => {});
  }, []);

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
          setProfile((p) => ({ ...p, name: u.name === u.first ? "" : u.name, phone: u.phone || p.phone }));
          setStep(u.name && u.name !== u.first && u.date_of_birth ? "terms" : "profile");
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
    if (channel === "email" && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim())) {
      setError("Enter a valid email address.");
      emailRef.current?.focus();
      return;
    }
    if (channel === "phone" && !/^[6-9]\d{9}$/.test(tenDigits(mobile))) {
      setError("Enter a 10-digit Indian mobile number.");
      emailRef.current?.focus();
      return;
    }
    setBusy(true);
    try {
      const r = await api<{ sent: boolean; dev_code: string | null }>("/auth/code", { body: contact });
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
      const r = await api<{ token: string; user: Me }>("/auth/verify", { body: { ...contact, code: value } });
      signIn(r.token, r.user);
      if (r.user.onboarded) {
        toast.success(`Welcome back, ${r.user.first}`);
        router.replace(destination());
      } else {
        setProfile((p) => ({ ...p, phone: r.user.phone || p.phone }));
        setStep(r.user.name && r.user.name !== r.user.first && r.user.date_of_birth ? "terms" : "profile");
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
    if (!/^[6-9]\d{9}$/.test(tenDigits(profile.phone))) return setError("Enter a 10-digit mobile number.");
    if (!profile.date_of_birth) return setError("Add your date of birth.");
    if (ageOn(profile.date_of_birth) < 18) return setError("You need to be 18 or older to use CampusLift.");
    if (!profile.gender) return setError("Choose male, female or other.");
    if (profile.emergency_phone && !/^[6-9]\d{9}$/.test(tenDigits(profile.emergency_phone)))
      return setError("Check the emergency contact number.");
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
        body: {
          ...profile,
          phone: tenDigits(profile.phone),
          emergency_phone: profile.emergency_phone ? tenDigits(profile.emergency_phone) : "",
          date_of_birth: profile.date_of_birth || me?.date_of_birth || null,
          accept_terms: true,
          women_only: false,
        },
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
                  <p className="mt-3 leading-relaxed text-porcelain/65">
                    {phoneOn ? copy.body : copy.body.replace("email or mobile number", "email")}
                  </p>
                </div>
                {phoneOn && (
                  <Segmented
                    id="channel"
                    value={channel}
                    onChange={(c) => {
                      setChannel(c);
                      setError(null);
                      setTimeout(() => emailRef.current?.focus(), 0);
                    }}
                    options={[
                      { value: "email", label: "Email" },
                      { value: "phone", label: "Mobile number" },
                    ]}
                  />
                )}
                {channel === "email" ? (
                  <Field label="Email address" htmlFor="email" error={error}>
                    <div className="relative">
                      <AtSign className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-porcelain/35" aria-hidden />
                      <TextInput
                        ref={emailRef}
                        id="email"
                        type="email"
                        inputMode="email"
                        autoComplete="email"
                        autoFocus
                        placeholder="name@gmail.com"
                        value={email}
                        aria-invalid={!!error}
                        onChange={(e) => setEmail(e.target.value)}
                        className="pl-11"
                      />
                    </div>
                  </Field>
                ) : (
                  <Field label="Mobile number" htmlFor="mobile" error={error} hint="We text you a 6-digit code. Standard SMS rates may apply.">
                    <div className="flex h-12 overflow-hidden rounded-xl border border-porcelain/10 bg-navy-2 transition-[border-color,box-shadow] focus-within:border-smoky focus-within:shadow-[0_0_0_3px_color-mix(in_oklab,var(--color-smoky)_25%,transparent)]">
                      <span className="grid place-items-center border-r border-porcelain/10 px-3.5 text-[15px] font-semibold text-porcelain/70">+91</span>
                      <input
                        ref={emailRef}
                        id="mobile"
                        type="tel"
                        inputMode="numeric"
                        autoComplete="tel-national"
                        autoFocus
                        placeholder="98765 43210"
                        value={mobile}
                        aria-invalid={!!error}
                        onChange={(e) => setMobile(e.target.value.replace(/[^\d\s+]/g, ""))}
                        className="min-w-0 flex-1 bg-transparent px-3.5 text-[16px] tracking-wide text-porcelain outline-none placeholder:text-porcelain/35"
                      />
                    </div>
                  </Field>
                )}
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
                    {channel === "email" ? <MailCheck className="size-6" aria-hidden /> : <MessageSquareText className="size-6" aria-hidden />}
                  </span>
                  <h1 className="text-[2rem]">{channel === "email" ? "Check your email" : "Check your messages"}</h1>
                  <p className="mt-3 leading-relaxed text-porcelain/65">
                    We sent a 6-digit code to <span className="font-semibold text-porcelain">{contactLabel}</span>. It works for 10 minutes.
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
                    <span className="font-semibold text-porcelain">Test mode:</span> {channel === "email" ? "email" : "text message"}{" "}
                    sending is not connected yet, so here is your code: <span className="font-bold tracking-[0.2em] text-porcelain">{devCode}</span>. Tap to use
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
                    <p role="alert" className="text-sm text-bad">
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
                    <ArrowLeft className="size-4" aria-hidden /> {channel === "email" ? "Change email" : "Change number"}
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
                  <p className="mb-2 text-sm font-semibold text-mauve">{channel === "phone" || me?.phone_verified ? "Number verified" : "Email verified"}</p>
                  <h1 className="text-[2rem]">Tell riders who you are</h1>
                  <p className="mt-3 leading-relaxed text-porcelain/65">
                    Your first name shows on rides. Your number is shared only once a ride is confirmed.
                  </p>
                </div>
                <Field label="Full name" htmlFor="name" hint="As it appears on your Aadhaar.">
                  <TextInput
                    id="name"
                    autoComplete="name"
                    autoFocus
                    value={profile.name}
                    onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                  />
                </Field>
                <div className="grid items-start gap-6 sm:grid-cols-2">
                  <Field label="Mobile number" htmlFor="phone">
                    <TextInput
                      id="phone"
                      type="tel"
                      inputMode="tel"
                      autoComplete="tel-national"
                      placeholder="98765 43210"
                      value={profile.phone}
                      readOnly={!!me?.phone_verified}
                      className={cn(me?.phone_verified && "cursor-not-allowed text-porcelain/60")}
                      onChange={(e) => setProfile({ ...profile, phone: e.target.value })}
                    />
                  </Field>
                  <Field label="Date of birth" htmlFor="dob">
                    <TextInput
                      id="dob"
                      type="date"
                      max={adultCutoff()}
                      min="1925-01-01"
                      value={profile.date_of_birth}
                      onChange={(e) => setProfile({ ...profile, date_of_birth: e.target.value })}
                    />
                  </Field>
                </div>
                <Field label="Gender" hint="Used only for women-only rides.">
                  <Segmented
                    id="gender"
                    value={profile.gender}
                    onChange={(g) => setProfile({ ...profile, gender: g })}
                    options={[
                      { value: "man", label: "Male" },
                      { value: "woman", label: "Female" },
                      { value: "other", label: "Other" },
                    ]}
                  />
                </Field>
                <Field label="Course or work (optional)" htmlFor="programme">
                  <TextInput
                    id="programme"
                    placeholder="B.Tech CSE, 2nd year"
                    value={profile.programme}
                    onChange={(e) => setProfile({ ...profile, programme: e.target.value })}
                  />
                </Field>
                <div className="grid items-start gap-6 sm:grid-cols-2">
                  <Field label="Emergency contact name" htmlFor="ecn">
                    <TextInput
                      id="ecn"
                      placeholder="Name and relation"
                      value={profile.emergency_name}
                      onChange={(e) => setProfile({ ...profile, emergency_name: e.target.value })}
                    />
                  </Field>
                  <Field label="Emergency contact number" htmlFor="ecp">
                    <TextInput
                      id="ecp"
                      type="tel"
                      inputMode="tel"
                      placeholder="98765 43210"
                      value={profile.emergency_phone}
                      onChange={(e) => setProfile({ ...profile, emergency_phone: e.target.value })}
                    />
                  </Field>
                </div>
                <p className="-mt-2 text-sm leading-relaxed text-porcelain/50">
                  You must be 18 or older. Your date of birth can&apos;t be changed later without support.
                </p>
                {error && (
                  <p role="alert" className="text-sm text-bad">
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
                  <span>
                    I agree to the community rules, the{" "}
                    <Link href="/legal/terms" target="_blank" className="font-semibold underline underline-offset-2">
                      terms of use
                    </Link>
                    , the{" "}
                    <Link href="/legal/ride-terms" target="_blank" className="font-semibold underline underline-offset-2">
                      ride terms
                    </Link>{" "}
                    and the{" "}
                    <Link href="/legal/privacy" target="_blank" className="font-semibold underline underline-offset-2">
                      privacy notice
                    </Link>
                    . I understand CampusLift is only a platform and is not responsible for rides or payments.
                  </span>
                </label>
                {error && (
                  <p role="alert" className="text-sm text-bad">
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
