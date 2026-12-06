"use client";

import {
  ArrowRight,
  BadgeCheck,
  Bike,
  Clock3,
  FileCheck2,
  HeartPulse,
  LaptopMinimal,
  Lock,
  LogOut,
  Pencil,
  ShieldCheck,
  Smartphone,
  Star,
  UserRound,
} from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api, type ApiError } from "@/lib/client/api";
import { maskPhone, prettyDate, RATING_TAG_LABEL, timeAgo } from "@/lib/client/format";
import { logOut, useSession } from "@/lib/client/session";
import type { AuthSession, Me, Trust } from "@/lib/client/types";
import { cn } from "@/lib/utils";
import { Avatar, Badge, Card, Field, InfoRow, Segmented, Skeleton, Spinner, Stat, TextInput } from "./kit";

const SECTIONS = [
  { id: "details", label: "Personal details" },
  { id: "trust", label: "Trust profile" },
  { id: "emergency", label: "Emergency contact" },
  { id: "sessions", label: "Active sessions" },
];

const tenDigits = (v: string) => v.replace(/\D/g, "").replace(/^(91|0)(?=\d{10}$)/, "").slice(-10);

function adultCutoff() {
  const d = new Date();
  d.setFullYear(d.getFullYear() - 18);
  return d.toISOString().slice(0, 10);
}

export function ProfileScreen() {
  const { me, setMe } = useSession();
  const [f, setF] = useState(() => ({
    name: me?.name ?? "",
    phone: me?.phone ?? "",
    gender: me?.gender ?? "",
    date_of_birth: me?.date_of_birth ?? "",
    programme: me?.programme ?? "",
    women_only: me?.women_only ?? false,
    emergency_name: me?.emergency_name ?? "",
    emergency_phone: me?.emergency_phone ?? "",
  }));
  const [saving, setSaving] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  if (!me) return null;

  async function save(section: string) {
    if (f.emergency_phone && !/^[6-9]\d{9}$/.test(tenDigits(f.emergency_phone))) {
      toast.error("Check the emergency contact number.");
      return;
    }
    setSaving(section);
    try {
      const u = await api<Me>("/me", {
        method: "PUT",
        body: {
          ...f,
          phone: tenDigits(f.phone),
          emergency_phone: f.emergency_phone ? tenDigits(f.emergency_phone) : "",
          date_of_birth: f.date_of_birth || null,
        },
      });
      setMe(u);
      setEditing(false);
      toast.success(section === "emergency" ? "Emergency contact saved" : "Personal details saved");
    } catch (err) {
      toast.error((err as ApiError).message);
    } finally {
      setSaving(null);
    }
  }

  const since = me.created_at ? new Date(me.created_at).toLocaleDateString("en-IN", { month: "long", year: "numeric" }) : "";

  return (
    <div className="mx-auto grid max-w-[60rem] gap-6">
      {/* Identity header */}
      <header className="relative overflow-hidden rounded-[1.75rem] border border-porcelain/[0.08] bg-gradient-to-br from-navy-2 via-navy-2/80 to-espresso/60 p-6 shadow-plate sm:p-8">
        <div aria-hidden className="pointer-events-none absolute -top-24 -right-16 size-72 rounded-full bg-mauve/15 blur-3xl" />
        <div className="relative flex flex-col gap-5 sm:flex-row sm:items-center">
          <motion.div initial={{ scale: 0.85, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 260, damping: 22 }}>
            <Avatar user={me} size={84} className="ring-4 ring-navy/60" />
          </motion.div>
          <div className="min-w-0 flex-1">
            <h1 className="truncate text-[2rem] sm:text-[2.3rem]">{me.name}</h1>
            <p className="mt-1 text-porcelain/60">
              {me.programme || "CampusLift member"}
              {since && <span className="whitespace-nowrap text-porcelain/40"> · since {since}</span>}
            </p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Badge tone={me.id_verified ? "ok" : "neutral"}>
                <BadgeCheck aria-hidden /> {me.id_verified ? "Aadhaar verified" : "Aadhaar not verified"}
              </Badge>
              <Badge tone={me.driver_verified ? "ok" : "neutral"}>
                <Bike aria-hidden /> {me.driver_verified ? "Verified driver" : "Driver: not yet"}
              </Badge>
              {me.student_verified && (
                <Badge tone="info">
                  <FileCheck2 aria-hidden /> College ID
                </Badge>
              )}
            </div>
          </div>
          <div className="flex gap-2 sm:flex-col">
            <Button asChild variant="outline" size="sm" className="rounded-full">
              <Link href="/app/verify">
                <ShieldCheck className="size-4" aria-hidden /> Documents and bike
              </Link>
            </Button>
            {me.is_admin && (
              <Button asChild variant="outline" size="sm" className="rounded-full">
                <Link href="/admin">
                  Admin console <ArrowRight className="size-4" aria-hidden />
                </Link>
              </Button>
            )}
          </div>
        </div>
      </header>

      {/* Section links */}
      <nav aria-label="Profile sections" className="-mx-4 overflow-x-auto px-4 sm:mx-0 sm:px-0">
        <ul className="flex gap-2">
          {SECTIONS.map((s) => (
            <li key={s.id}>
              <a
                href={`#${s.id}`}
                className="inline-flex h-9 items-center rounded-full border border-porcelain/10 px-4 text-sm font-semibold whitespace-nowrap text-porcelain/65 transition-colors hover:border-porcelain/25 hover:text-porcelain"
              >
                {s.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      <div className="grid gap-6 lg:grid-cols-[1.25fr_1fr] lg:items-start">
        {/* Personal details */}
        <Card
          id="details"
          icon={<UserRound />}
          title="Personal details"
          description="Only your first name, course and badges are visible to other members."
          action={
            !editing && (
              <Button variant="ghost" size="sm" className="rounded-full" onClick={() => setEditing(true)}>
                <Pencil className="size-4" aria-hidden /> Edit
              </Button>
            )
          }
          className="lg:row-span-2"
        >
          {!editing ? (
            <dl>
              <InfoRow label="Name" value={me.name} />
              <InfoRow
                label="Email"
                value={me.email || <span className="text-porcelain/45">Not added</span>}
                note={me.email ? <Badge tone="ok"><BadgeCheck aria-hidden /> Verified</Badge> : null}
              />
              <InfoRow
                label="Phone"
                value={me.phone ? maskPhone(me.phone) : <span className="text-porcelain/45">Not added</span>}
                note={me.phone_verified ? <Badge tone="ok"><BadgeCheck aria-hidden /> Verified</Badge> : me.phone ? <Badge>Shared after confirmation</Badge> : null}
              />
              <InfoRow
                label="Date of birth"
                value={me.date_of_birth ? prettyDate(me.date_of_birth) : <span className="text-warn">Add it to keep riding</span>}
                note={
                  me.date_of_birth ? (
                    <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-porcelain/45">
                      <Lock className="size-3.5" aria-hidden /> 18+ confirmed · not editable without support
                    </span>
                  ) : null
                }
              />
              <InfoRow label="Gender" value={{ man: "Male", woman: "Female", other: "Other" }[me.gender] ?? "Not set"} />
              <InfoRow label="Course or work" value={me.programme || <span className="text-porcelain/45">Not added</span>} />
              {me.gender === "woman" && <InfoRow label="Women drivers" value={me.women_only ? "Preferred" : "No preference"} />}
            </dl>
          ) : (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                save("details");
              }}
              className="grid gap-5"
            >
              <Field label="Full name" htmlFor="pn">
                <TextInput id="pn" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
              </Field>
              <div className="grid items-start gap-5 sm:grid-cols-2">
                <Field
                  label="Mobile number"
                  htmlFor="pp"
                  hint={me.phone_verified ? "You sign in with this number." : "Shared only once a ride is confirmed."}
                >
                  <TextInput
                    id="pp"
                    type="tel"
                    value={f.phone}
                    readOnly={me.phone_verified}
                    className={cn(me.phone_verified && "cursor-not-allowed text-porcelain/55")}
                    onChange={(e) => setF({ ...f, phone: e.target.value })}
                  />
                </Field>
                <Field label="Date of birth" htmlFor="pdob" hint={me.date_of_birth ? "Contact support to change it." : "You must be 18 or older."}>
                  <TextInput
                    id="pdob"
                    type="date"
                    max={adultCutoff()}
                    value={f.date_of_birth}
                    readOnly={!!me.date_of_birth}
                    className={cn(me.date_of_birth && "cursor-not-allowed text-porcelain/55")}
                    onChange={(e) => setF({ ...f, date_of_birth: e.target.value })}
                  />
                </Field>
              </div>
              <Field label="Gender">
                <Segmented
                  id="pgender"
                  value={f.gender}
                  onChange={(g) => setF({ ...f, gender: g, women_only: g === "woman" ? f.women_only : false })}
                  options={[
                    { value: "man", label: "Male" },
                    { value: "woman", label: "Female" },
                    { value: "other", label: "Other" },
                  ]}
                />
              </Field>
              {f.gender === "woman" && (
                <label className="flex cursor-pointer items-center justify-between gap-4 rounded-2xl bg-porcelain/[0.04] p-4">
                  <span>
                    <span className="block font-semibold">Prefer women drivers</span>
                    <span className="text-sm text-porcelain/55">Women-only rides are marked in your results.</span>
                  </span>
                  <input type="checkbox" className="cl-switch" checked={f.women_only} onChange={(e) => setF({ ...f, women_only: e.target.checked })} />
                </label>
              )}
              <Field label="Course or work (optional)" htmlFor="pg">
                <TextInput id="pg" value={f.programme} onChange={(e) => setF({ ...f, programme: e.target.value })} />
              </Field>
              <div className="flex flex-wrap gap-2">
                <Button type="submit" disabled={!!saving}>
                  {saving === "details" && <Spinner />} Save changes
                </Button>
                <Button type="button" variant="ghost" onClick={() => setEditing(false)}>
                  Cancel
                </Button>
              </div>
            </form>
          )}
        </Card>

        <TrustCard />

        {/* Emergency contact */}
        <Card
          id="emergency"
          icon={<HeartPulse />}
          title="Emergency contact"
          description="Called by our team only if you raise an SOS or we can't reach you after an urgent report."
        >
          <form
            onSubmit={(e) => {
              e.preventDefault();
              save("emergency");
            }}
            className="grid gap-4"
          >
            <Field label="Name and relation" htmlFor="pen">
              <TextInput id="pen" placeholder="e.g. Parent, sibling, friend" value={f.emergency_name} onChange={(e) => setF({ ...f, emergency_name: e.target.value })} />
            </Field>
            <Field label="Emergency contact number" htmlFor="pep">
              <TextInput id="pep" type="tel" inputMode="tel" placeholder="98765 43210" value={f.emergency_phone} onChange={(e) => setF({ ...f, emergency_phone: e.target.value })} />
            </Field>
            <Button type="submit" variant="outline" disabled={!!saving} className="justify-self-start">
              {saving === "emergency" && <Spinner />} Save contact
            </Button>
          </form>
        </Card>
      </div>

      <SessionsCard />

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-[1.5rem] border border-dashed border-porcelain/12 px-5 py-4">
        <p className="text-sm text-porcelain/55">Signed in as {me.email || maskPhone(me.phone)}</p>
        <Button variant="ghost" className="text-bad hover:text-bad" onClick={() => logOut()}>
          <LogOut className="size-4" aria-hidden /> Log out
        </Button>
      </div>
    </div>
  );
}

function TrustCard() {
  const [t, setT] = useState<Trust | null>(null);
  useEffect(() => {
    api<Trust>("/me/trust").then(setT).catch(() => setT(null));
  }, []);
  return (
    <Card
      id="trust"
      icon={<Star />}
      title="Trust profile"
      description="Worked out from your rides on CampusLift. Nobody can type it in."
    >
      {!t ? (
        <div className="grid grid-cols-3 gap-2.5">
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
        </div>
      ) : (
        <div className="grid gap-5">
          <div className="grid grid-cols-3 gap-2.5">
            <Stat value={t.completed} label="Completed" />
            <Stat value={t.rating ? `${t.rating.average.toFixed(1)}★` : "–"} label={t.rating ? `${t.rating.count} rating${t.rating.count === 1 ? "" : "s"}` : "Rating"} />
            <Stat value={t.on_time ? `${t.on_time.percent}%` : "–"} label="On time" />
          </div>
          {t.tags.length > 0 ? (
            <ul className="flex flex-wrap gap-2">
              {t.tags.map((x) => (
                <li key={x.tag}>
                  <Badge tone="accent">
                    {RATING_TAG_LABEL[x.tag] ?? x.tag} · {x.count}
                  </Badge>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-sm text-porcelain/50">Tags riders give you after a ride appear here.</p>
          )}
          {t.responds_min && (
            <p className="inline-flex items-center gap-2 text-sm text-porcelain/65">
              <Clock3 className="size-4 text-porcelain/45" aria-hidden /> Usually responds in about {t.responds_min} min
            </p>
          )}
          <p className="border-t border-porcelain/[0.07] pt-4 text-sm text-porcelain/55">
            Something here looks wrong?{" "}
            <Link href="/app/safety?category=account#report" className="font-semibold text-mauve underline-offset-2 hover:underline">
              You can dispute an incorrect record
            </Link>
            .
          </p>
        </div>
      )}
    </Card>
  );
}

function SessionsCard() {
  const [rows, setRows] = useState<AuthSession[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const refresh = () => api<AuthSession[]>("/me/sessions").then(setRows).catch(() => setRows([]));
  useEffect(() => {
    refresh();
  }, []);

  async function revoke(id: string | "others") {
    setBusy(id);
    try {
      const r = await api<{ signed_out?: number }>(id === "others" ? "/me/sessions/revoke-others" : `/me/sessions/${id}/revoke`, { method: "POST" });
      toast.success(id === "others" ? `Signed out ${r.signed_out ?? 0} other device${r.signed_out === 1 ? "" : "s"}` : "Device signed out");
      await refresh();
    } catch (err) {
      toast.error((err as ApiError).message);
    } finally {
      setBusy(null);
    }
  }

  const others = rows?.filter((r) => !r.current).length ?? 0;
  return (
    <Card
      id="sessions"
      icon={<LaptopMinimal />}
      title="Active sessions"
      description="Devices signed in to your account. Sign out anything you don't recognise."
      action={
        <Button variant="outline" size="sm" className="rounded-full" disabled={!others || busy !== null} onClick={() => revoke("others")}>
          {busy === "others" && <Spinner />} Sign out other devices
        </Button>
      }
    >
      {!rows ? (
        <div className="grid gap-2">
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
        </div>
      ) : (
        <ul className="divide-y divide-porcelain/[0.07]">
          {rows.map((s) => {
            const phone = /iPhone|Android|phone/i.test(s.device);
            const Icon = phone ? Smartphone : LaptopMinimal;
            return (
              <li key={s.id} className="flex items-center gap-4 py-3.5 first:pt-0 last:pb-0">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-porcelain/[0.05] text-porcelain/60">
                  <Icon className="size-5" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2 font-semibold">
                    {s.device}
                    {s.current ? <Badge tone="ok">Current</Badge> : s.stale ? <Badge tone="warn">Stale</Badge> : null}
                  </p>
                  <p className="mt-0.5 text-sm text-porcelain/50">
                    {s.city ? `${s.city} · ` : ""}
                    {s.current ? "Active now" : `Last active ${timeAgo(s.last_seen_at)}`} · signed in {prettyDate(s.created_at)}
                  </p>
                </div>
                {!s.current && (
                  <Button variant="ghost" size="sm" disabled={busy !== null} onClick={() => revoke(s.id)}>
                    {busy === s.id ? <Spinner /> : "Sign out"}
                  </Button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
