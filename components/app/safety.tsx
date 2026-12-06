"use client";

import {
  ArrowUpRight,
  Ban,
  CheckCircle2,
  Download,
  HardHat,
  History,
  LifeBuoy,
  LocateFixed,
  MapPin,
  MessageSquareWarning,
  Phone,
  PhoneCall,
  Share2,
  ShieldCheck,
  Siren,
  Sparkles,
  TicketCheck,
} from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api, apiUrl, getToken, type ApiError } from "@/lib/client/api";
import { clock, prettyDate, relDay, timeAgo } from "@/lib/client/format";
import { useUiPrefs } from "@/lib/client/prefs";
import { useSession } from "@/lib/client/session";
import type { Booking, Doc, Me, PickupZone, Report } from "@/lib/client/types";
import { cn } from "@/lib/utils";
import { Badge, Card, Field, PageTitle, Segmented, Skeleton, Spinner, TextArea } from "./kit";
import { shareTrip, SosButton } from "./safety-tools";

const SECTIONS = [
  { id: "sos", label: "SOS" },
  { id: "numbers", label: "Helplines" },
  { id: "report", label: "Report an issue" },
  { id: "tickets", label: "Your tickets" },
  { id: "zones", label: "Pickup zones" },
  { id: "privacy", label: "Privacy" },
  { id: "helmet", label: "Helmet rule" },
];

/** National emergency and help lines in India. All are free to call. */
const NUMBERS = [
  { n: "112", label: "Emergency", note: "Police, fire and ambulance, all in one", urgent: true },
  { n: "100", label: "Police", note: "Andhra Pradesh Police control room" },
  { n: "108", label: "Ambulance", note: "Free emergency ambulance" },
  { n: "181", label: "Women helpline", note: "24 × 7 support for women" },
  { n: "1033", label: "Highway help", note: "Accidents on national highways" },
  { n: "1930", label: "Cyber crime", note: "UPI fraud or online threats" },
];

const STATUS: Record<Report["status"], { label: string; tone: "info" | "warn" | "ok" }> = {
  open: { label: "Open", tone: "info" },
  in_progress: { label: "In progress", tone: "warn" },
  resolved: { label: "Resolved", tone: "ok" },
};

const ACTIVE = ["requested", "confirmed", "riding"];

export function SafetyScreen() {
  const { me } = useSession();
  const [bookings, setBookings] = useState<Booking[] | null>(null);
  const [tickets, setTickets] = useState<Report[] | null>(null);

  useEffect(() => {
    api<Booking[]>("/bookings").then(setBookings).catch(() => setBookings([]));
    api<Report[]>("/safety/reports").then(setTickets).catch(() => setTickets([]));
  }, []);

  // Jump to the section named in the link (#report, #privacy...) once content is in place
  useEffect(() => {
    const id = location.hash.slice(1);
    if (!id) return;
    const t = setTimeout(() => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" }), 250);
    return () => clearTimeout(t);
  }, []);

  if (!me) return null;
  const active = bookings?.find((b) => ACTIVE.includes(b.status) && b.status !== "requested") ?? null;

  return (
    <div className="grid gap-6">
      <PageTitle eyebrow="Safety centre" title="Ride with care, get help fast.">
        Tools for before, during and after a ride. CampusLift connects people; your safety on a ride stays your own
        responsibility, so use these whenever something feels off.
      </PageTitle>

      <nav aria-label="Safety sections" className="sticky top-16 z-30 -mx-4 -mt-4 border-b border-porcelain/[0.06] bg-navy/85 px-4 py-2.5 backdrop-blur-xl sm:-mx-6 sm:px-6">
        <ul className="flex gap-1.5 overflow-x-auto">
          {SECTIONS.map((s) => (
            <li key={s.id}>
              <a
                href={`#${s.id}`}
                className="inline-flex h-8 items-center rounded-full px-3.5 text-sm font-semibold whitespace-nowrap text-porcelain/60 transition-colors hover:bg-porcelain/[0.06] hover:text-porcelain"
              >
                {s.label}
              </a>
            </li>
          ))}
        </ul>
      </nav>

      {/* SOS + share */}
      <div id="sos" className="grid scroll-mt-32 gap-4 md:grid-cols-2">
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          className="relative overflow-hidden rounded-[1.5rem] border border-bad/25 bg-gradient-to-br from-stop/[0.14] via-navy-2/60 to-navy-2/40 p-6 sm:p-7"
        >
          <div aria-hidden className="absolute -top-10 -right-10 size-48 rounded-full bg-stop/15 blur-3xl" />
          <span className="relative grid size-11 place-items-center rounded-xl bg-stop/15 text-bad">
            <Siren className="size-5" aria-hidden />
          </span>
          <h2 className="relative mt-4 text-[1.35rem] font-bold">SOS</h2>
          <p className="relative mt-1.5 max-w-sm text-sm leading-relaxed text-porcelain/65">
            Hold for 1.5 seconds. We alert our team with your location and open your phone to call 112.
          </p>
          <SosButton bookingId={active?.id} className="relative mt-5 h-14 bg-navy/40 text-base" />
          {me.emergency_phone && (
            <a
              href={`tel:${me.emergency_phone}`}
              className="relative mt-3 inline-flex items-center gap-2 text-sm font-semibold text-porcelain/70 hover:text-porcelain"
            >
              <PhoneCall className="size-4" aria-hidden /> Call {me.emergency_name || "your emergency contact"}
            </a>
          )}
        </motion.section>

        <motion.section
          id="share"
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0, transition: { delay: 0.06 } }}
          className="scroll-mt-32 rounded-[1.5rem] border border-porcelain/[0.08] bg-navy-2/55 p-6 shadow-plate sm:p-7"
        >
          <span className="grid size-11 place-items-center rounded-xl bg-porcelain/[0.06] text-mauve">
            <Share2 className="size-5" aria-hidden />
          </span>
          <h2 className="mt-4 text-[1.35rem] font-bold">Share my trip</h2>
          {bookings === null ? (
            <Skeleton className="mt-4 h-24" />
          ) : active ? (
            <>
              <p className="mt-1.5 text-sm leading-relaxed text-porcelain/65">
                Send your driver, bike, number plate and pickup to someone you trust.
              </p>
              <div className="mt-4 rounded-2xl bg-porcelain/[0.04] p-4 text-sm ring-1 ring-porcelain/[0.06] ring-inset">
                <p className="font-semibold">
                  {active.role === "rider" ? active.trip.driver.name : active.rider.name} · {relDay(active.ride_date)}, {clock(active.pickup_time)}
                </p>
                <p className="mt-0.5 text-porcelain/55">
                  {active.pickup_label} → {active.trip.destination.label}
                  {active.trip.driver.vehicle && ` · ${active.trip.driver.vehicle.plate}`}
                </p>
              </div>
              <div className="mt-4 flex flex-wrap gap-2">
                <Button onClick={() => shareTrip(active)}>
                  <Share2 className="size-4" aria-hidden /> Share details
                </Button>
                <Button asChild variant="outline">
                  <Link href={`/app/rides/${active.id}`}>Open ride</Link>
                </Button>
              </div>
            </>
          ) : (
            <p className="mt-1.5 text-sm leading-relaxed text-porcelain/60">
              Once a ride is confirmed you can share its details from here or from the ride screen.
            </p>
          )}
        </motion.section>
      </div>

      {/* Numbers */}
      <Card id="numbers" icon={<Phone />} title="Verified helplines" description="Government helplines in India. Free to call from any phone, even without balance.">
        <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {NUMBERS.map((x) => (
            <li key={x.n}>
              <a
                href={`tel:${x.n}`}
                className={cn(
                  "group flex items-center gap-4 rounded-2xl p-4 ring-1 ring-inset transition-colors",
                  x.urgent ? "bg-stop/[0.08] ring-bad/25 hover:bg-stop/[0.12]" : "bg-porcelain/[0.03] ring-porcelain/[0.07] hover:bg-porcelain/[0.06]",
                )}
              >
                <span className={cn("figures w-14 text-[1.35rem] font-extrabold tracking-tight", x.urgent && "text-bad")}>{x.n}</span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{x.label}</span>
                  <span className="block truncate text-xs text-porcelain/50">{x.note}</span>
                </span>
                <PhoneCall className="size-4 text-porcelain/35 transition-colors group-hover:text-porcelain/70" aria-hidden />
              </a>
            </li>
          ))}
        </ul>
      </Card>

      <div className="grid gap-6 lg:grid-cols-[1.15fr_1fr] lg:items-start">
        <ReportForm bookings={bookings} onSent={(r) => setTickets((t) => [r, ...(t ?? [])])} />
        <Tickets tickets={tickets} />
      </div>

      <Zones />
      <Privacy me={me} />

      <Card id="helmet" icon={<HardHat />} title="The helmet rule" description="No helmet, no ride. For both of you, every time.">
        <div className="grid gap-4 sm:grid-cols-3">
          {[
            { icon: HardHat, t: "Both wear one", b: "Indian law requires the driver and the pillion rider to wear a helmet (Motor Vehicles Act, section 129)." },
            { icon: CheckCircle2, t: "Checked at pickup", b: "The driver ticks the helmet check before a ride can start. Drivers who offer a spare show “Helmet provided”." },
            { icon: Ban, t: "Say no", b: "If a helmet is missing, cancel without penalty and report it. Never ride without one." },
          ].map((x) => (
            <div key={x.t} className="rounded-2xl bg-porcelain/[0.03] p-5 ring-1 ring-porcelain/[0.06] ring-inset">
              <x.icon className="size-5 text-mauve" aria-hidden />
              <p className="mt-3 font-semibold">{x.t}</p>
              <p className="mt-1 text-sm leading-relaxed text-porcelain/60">{x.b}</p>
            </div>
          ))}
        </div>
      </Card>

      <p className="text-center text-xs leading-relaxed text-porcelain/40">
        CampusLift is a platform that connects people and does not provide transport or handle payments. See the{" "}
        <Link href="/legal/terms" className="underline underline-offset-2">
          terms of use
        </Link>
        .
      </p>
    </div>
  );
}

/* ---------- report ---------- */

function ReportForm({ bookings, onSent }: { bookings: Booking[] | null; onSent: (r: Report) => void }) {
  const params = useSearchParams();
  const [cats, setCats] = useState<{ value: string; label: string }[]>([]);
  const [category, setCategory] = useState(params.get("category") ?? "");
  const [priority, setPriority] = useState<"normal" | "urgent">("normal");
  const [body, setBody] = useState("");
  const [attach, setAttach] = useState(false);
  const [bookingId, setBookingId] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    api<{ value: string; label: string }[]>("/safety/categories").then(setCats).catch(() => {});
  }, []);

  const recent = useMemo(() => (bookings ?? []).slice(0, 12), [bookings]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setErr(null);
    if (!category) return setErr("Choose what the report is about.");
    if (body.trim().length < 10) return setErr("Tell us a little more about what happened.");
    if (attach && !bookingId) return setErr("Choose the ride to include.");
    setBusy(true);
    try {
      const r = await api<Report>("/safety/reports", {
        body: { category, priority, body: body.trim(), booking_id: attach ? bookingId : null },
      });
      onSent(r);
      setBody("");
      setAttach(false);
      setBookingId("");
      toast.success(`Report ${r.case} sent`, { description: priority === "urgent" ? "Marked urgent. Our team sees it first." : "We'll reply here and in your notifications." });
      document.getElementById("tickets")?.scrollIntoView({ behavior: "smooth", block: "start" });
    } catch (e) {
      setErr((e as ApiError).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card id="report" icon={<MessageSquareWarning />} title="Report an issue" description="A person on our team reads every report. For danger right now, call 112 first.">
      <form onSubmit={submit} className="grid gap-5" noValidate>
        <Field label="Category" htmlFor="rcat">
          <select
            id="rcat"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="h-12 w-full appearance-none rounded-xl border border-porcelain/10 bg-navy-2 bg-[length:16px] bg-[right_1rem_center] bg-no-repeat px-4 text-[16px] text-porcelain outline-none focus:border-smoky"
            style={{ backgroundImage: "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='%23888' stroke-width='2'%3E%3Cpath d='m6 9 6 6 6-6'/%3E%3C/svg%3E\")" }}
          >
            <option value="" disabled>
              Choose one
            </option>
            {cats.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Priority">
          <Segmented
            id="rprio"
            value={priority}
            onChange={setPriority}
            options={[
              { value: "normal", label: "Normal" },
              { value: "urgent", label: "Urgent" },
            ]}
          />
        </Field>
        <Field label="What happened" htmlFor="rbody" hint="When, where and who. Don't include anyone's Aadhaar or bank details.">
          <TextArea id="rbody" rows={5} maxLength={2000} value={body} onChange={(e) => setBody(e.target.value)} placeholder="The pickup point was blocked, so…" />
        </Field>
        <div className="grid gap-3 rounded-2xl bg-porcelain/[0.03] p-4 ring-1 ring-porcelain/[0.06] ring-inset">
          <label className="flex cursor-pointer items-center gap-3 text-sm font-semibold">
            <input type="checkbox" className="cl-check" checked={attach} onChange={(e) => setAttach(e.target.checked)} disabled={!recent.length} />
            Include the ride record
            {!recent.length && <span className="font-normal text-porcelain/45">(no rides yet)</span>}
          </label>
          {attach && (
            <select
              aria-label="Ride to include"
              value={bookingId}
              onChange={(e) => setBookingId(e.target.value)}
              className="h-11 w-full rounded-xl border border-porcelain/10 bg-navy-2 px-3 text-[15px] text-porcelain outline-none focus:border-smoky"
            >
              <option value="">Choose a ride</option>
              {recent.map((b) => (
                <option key={b.id} value={b.id}>
                  {relDay(b.ride_date)} · {b.pickup_label} → {b.trip.destination.label} · {b.role === "rider" ? b.trip.driver.first : b.rider.first}
                </option>
              ))}
            </select>
          )}
        </div>
        {err && (
          <p role="alert" className="text-sm text-bad">
            {err}
          </p>
        )}
        <Button type="submit" size="lg" disabled={busy} className={cn("justify-self-start", priority === "urgent" && "bg-stop text-white hover:bg-stop/90")}>
          {busy && <Spinner />} {priority === "urgent" ? "Send urgent report" : "Send report"}
        </Button>
      </form>
    </Card>
  );
}

function Tickets({ tickets }: { tickets: Report[] | null }) {
  return (
    <Card id="tickets" icon={<TicketCheck />} title="Your tickets" description="Every report you raise, with our replies.">
      {!tickets ? (
        <div className="grid gap-2">
          <Skeleton className="h-20" />
          <Skeleton className="h-20" />
        </div>
      ) : !tickets.length ? (
        <div className="grid place-items-center gap-2 rounded-2xl border border-dashed border-porcelain/12 px-6 py-10 text-center">
          <LifeBuoy className="size-6 text-porcelain/30" aria-hidden />
          <p className="text-sm text-porcelain/55">No tickets. We hope it stays that way.</p>
        </div>
      ) : (
        <ul className="grid gap-2.5">
          {tickets.map((t) => (
            <li key={t.id} className="rounded-2xl bg-porcelain/[0.03] p-4 ring-1 ring-porcelain/[0.06] ring-inset">
              <div className="flex flex-wrap items-center gap-2">
                <span className="figures text-sm font-bold">{t.case}</span>
                <Badge tone={STATUS[t.status].tone}>{STATUS[t.status].label}</Badge>
                {t.priority === "urgent" && <Badge tone="bad">Urgent</Badge>}
                <span className="ml-auto text-xs text-porcelain/45">{timeAgo(t.updated_at)}</span>
              </div>
              <p className="mt-2 text-sm font-semibold">{t.category_label}</p>
              <p className="mt-0.5 line-clamp-2 text-sm text-porcelain/60">{t.body}</p>
              {t.admin_note && (
                <p className="mt-3 rounded-xl bg-mauve/10 px-3 py-2 text-sm text-porcelain/80">
                  <span className="font-semibold text-rose">CampusLift team: </span>
                  {t.admin_note}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/* ---------- zones ---------- */

function Zones() {
  const [zones, setZones] = useState<PickupZone[] | null>(null);
  useEffect(() => {
    api<PickupZone[]>("/safety/zones").then(setZones).catch(() => setZones([]));
  }, []);
  const approved = zones?.filter((z) => z.approved) ?? [];
  return (
    <Card
      id="zones"
      icon={<MapPin />}
      title="Approved pickup zones"
      description="Busy, lit spots our team has checked. Rides with a pickup in one show an “Approved zone” tag."
    >
      {!zones ? (
        <div className="grid gap-2 sm:grid-cols-2">
          <Skeleton className="h-16" />
          <Skeleton className="h-16" />
        </div>
      ) : !approved.length ? (
        <p className="rounded-2xl border border-dashed border-porcelain/12 px-5 py-6 text-sm text-porcelain/55">
          Our team is still mapping approved zones. Until then, pick busy, well-lit places such as bus stations and main gates.
        </p>
      ) : (
        <ul className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
          {approved.map((z) => (
            <li key={z.id}>
              <a
                href={`https://www.google.com/maps/search/?api=1&query=${z.lat},${z.lng}`}
                target="_blank"
                rel="noreferrer"
                className="group flex items-start gap-3 rounded-2xl bg-porcelain/[0.03] p-4 ring-1 ring-porcelain/[0.06] ring-inset transition-colors hover:bg-porcelain/[0.06]"
              >
                <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg bg-sage/15 text-ok">
                  <ShieldCheck className="size-4" aria-hidden />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block font-semibold">{z.name}</span>
                  {z.note && <span className="block text-sm text-porcelain/55">{z.note}</span>}
                </span>
                <ArrowUpRight className="size-4 text-porcelain/35 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" aria-hidden />
              </a>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

/* ---------- privacy ---------- */

function Privacy({ me }: { me: Me }) {
  const { setMe } = useSession();
  const { reduceMotion, setReduceMotion } = useUiPrefs();
  const [busy, setBusy] = useState<string | null>(null);
  const [docs, setDocs] = useState<Doc[] | null>(null);

  useEffect(() => {
    api<{ documents: Doc[] }>("/verify")
      .then((v) => setDocs(v.documents))
      .catch(() => setDocs([]));
  }, []);

  async function setSharing(on: boolean) {
    setBusy("loc");
    try {
      setMe(await api<Me>("/me/prefs", { method: "PUT", body: { location_sharing: on } }));
      toast.success(on ? "Location sharing on during rides" : "Location sharing off");
    } catch (e) {
      toast.error((e as ApiError).message);
    } finally {
      setBusy(null);
    }
  }

  async function download() {
    setBusy("dl");
    try {
      const r = await fetch(apiUrl("/me/export"), { headers: { Authorization: `Bearer ${getToken()}` } });
      if (!r.ok) throw new Error();
      const url = URL.createObjectURL(await r.blob());
      const a = Object.assign(document.createElement("a"), { href: url, download: "campuslift-my-data.json" });
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      toast.success("Your data is downloading");
    } catch {
      toast.error("Couldn't prepare your data. Try again.");
    } finally {
      setBusy(null);
    }
  }

  const history = [
    me.terms_accepted_at && { at: me.terms_accepted_at, t: "Accepted the terms of use, ride terms and privacy notice" },
    me.created_at && { at: me.created_at, t: `Created your account with your ${me.phone_verified && !me.email ? "mobile number" : "email"}` },
    ...(docs ?? []).map((d) => ({ at: d.created_at, t: `Shared your ${d.kind.replace(/_/g, " ")} for verification (${d.source === "digilocker" ? "DigiLocker" : "upload"})` })),
  ]
    .filter(Boolean)
    .sort((a, b) => ((a as { at: string }).at < (b as { at: string }).at ? 1 : -1)) as { at: string; t: string }[];

  return (
    <Card id="privacy" icon={<ShieldCheck />} title="Privacy dashboard" description="What you share, what you agreed to, and a copy of everything we hold about you.">
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="grid content-start gap-3">
          <Toggle
            icon={<LocateFixed />}
            title="Location sharing during rides"
            body="Lets you share your live position with the other person on a confirmed ride. Never shared outside a ride."
            checked={me.prefs?.location_sharing ?? true}
            disabled={busy === "loc"}
            onChange={setSharing}
          />
          <Toggle
            icon={<Sparkles />}
            title="Reduce motion"
            body="Turns off page transitions and animated effects on this device."
            checked={reduceMotion}
            onChange={setReduceMotion}
          />
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-porcelain/[0.03] p-4 ring-1 ring-porcelain/[0.06] ring-inset">
            <div className="flex items-start gap-3">
              <Download className="mt-0.5 size-5 shrink-0 text-porcelain/50" aria-hidden />
              <div>
                <p className="font-semibold">Download my data</p>
                <p className="text-sm text-porcelain/55">Profile, rides, ratings, reports and sessions as a JSON file.</p>
              </div>
            </div>
            <Button variant="outline" size="sm" className="rounded-full" disabled={busy === "dl"} onClick={download}>
              {busy === "dl" ? <Spinner /> : <Download className="size-4" aria-hidden />} Download
            </Button>
          </div>
        </div>
        <div>
          <p className="mb-3 inline-flex items-center gap-2 text-sm font-semibold text-porcelain/70">
            <History className="size-4" aria-hidden /> Consent history
          </p>
          {docs === null ? (
            <Skeleton className="h-40" />
          ) : (
            <ol className="relative grid gap-4 border-l border-porcelain/10 pl-5">
              {history.map((h, i) => (
                <li key={i} className="relative">
                  <span className="absolute top-1.5 -left-[1.6rem] size-2.5 rounded-full bg-mauve ring-4 ring-navy-2" />
                  <p className="text-sm font-semibold">{h.t}</p>
                  <p className="text-xs text-porcelain/45">{prettyDate(h.at)}</p>
                </li>
              ))}
            </ol>
          )}
          <p className="mt-5 text-xs leading-relaxed text-porcelain/45">
            To correct or delete your data or withdraw consent, raise a report under “Account or documents”. Read the{" "}
            <Link href="/legal/privacy" className="underline underline-offset-2">
              privacy notice
            </Link>
            .
          </p>
        </div>
      </div>
    </Card>
  );
}

function Toggle({
  icon,
  title,
  body,
  checked,
  disabled,
  onChange,
}: {
  icon: React.ReactNode;
  title: string;
  body: string;
  checked: boolean;
  disabled?: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-start justify-between gap-4 rounded-2xl bg-porcelain/[0.03] p-4 ring-1 ring-porcelain/[0.06] ring-inset">
      <span className="flex items-start gap-3">
        <span className="mt-0.5 text-porcelain/50 [&_svg]:size-5">{icon}</span>
        <span>
          <span className="block font-semibold">{title}</span>
          <span className="text-sm text-porcelain/55">{body}</span>
        </span>
      </span>
      <input type="checkbox" className="cl-switch mt-0.5" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
    </label>
  );
}
