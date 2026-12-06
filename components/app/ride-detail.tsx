"use client";

import { ArrowLeft, ArrowRight, BadgeCheck, Clock3, HardHat, IndianRupee, MessageSquareQuote, ShieldCheck, Star, XCircle } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { MapView, type MapMarker } from "@/components/map/map-view";
import { Button } from "@/components/ui/button";
import { api, type ApiError } from "@/lib/client/api";
import { clock, FEATURE_LABEL, relDay, repeatLabel } from "@/lib/client/format";
import type { Booking, LngLat, TripDetail } from "@/lib/client/types";
import { cn } from "@/lib/utils";
import { Avatar, Badge, Empty, Field, Panel, SampleTag, Skeleton, Spinner, TextArea } from "./kit";

const addMin = (hhmm: string, m: number) => {
  const [h, mm] = hhmm.split(":").map(Number);
  const t = h * 60 + mm + m;
  return `${String(Math.floor(t / 60) % 24).padStart(2, "0")}:${String(t % 60).padStart(2, "0")}`;
};

export function RideDetail() {
  const { id } = useParams<{ id: string }>();
  const params = useSearchParams();
  const router = useRouter();
  const [trip, setTrip] = useState<TripDetail | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [pinId, setPinId] = useState<string | null>(params.get("pin"));
  const [review, setReview] = useState(false);
  const [message, setMessage] = useState("");
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formErr, setFormErr] = useState<string | null>(null);

  useEffect(() => {
    const date = params.get("date");
    api<TripDetail>(`/trips/${id}${date ? `?date=${date}` : ""}`)
      .then((t) => {
        setTrip(t);
        setPinId((p) => p ?? t.pins[0]?.id ?? null);
      })
      .catch((e) => setErr((e as ApiError).message));
  }, [id, params]);

  const pin = trip?.pins.find((p) => p.id === pinId) ?? null;
  const markers: MapMarker[] = useMemo(() => {
    if (!trip) return [];
    return [
      { id: "o", lat: trip.origin.lat, lng: trip.origin.lng, kind: "origin", label: trip.origin.label },
      { id: "d", lat: trip.destination.lat, lng: trip.destination.lng, kind: "destination", label: trip.destination.label },
      ...trip.pins.map((p, i) => ({ id: p.id, lat: p.lat, lng: p.lng, kind: p.id === pinId ? ("pin-active" as const) : ("pin" as const), index: i, label: p.label })),
    ];
  }, [trip, pinId]);

  async function request() {
    if (!trip || !pin || !trip.date) return;
    if (!agree) return setFormErr("Tick the box to agree to the rider terms.");
    setBusy(true);
    setFormErr(null);
    try {
      const b = await api<Booking>("/bookings", {
        body: { trip_id: trip.id, pin_id: pin.id, ride_date: trip.date, message, accept_terms: true },
      });
      router.push(`/app/rides/${b.id}`);
    } catch (e) {
      setFormErr((e as ApiError).message);
      setBusy(false);
    }
  }

  if (err) return <Empty title="This ride is not available" body={err} action={{ href: "/app/find", label: "Search again" }} />;
  if (!trip)
    return (
      <div className="grid gap-6 lg:grid-cols-[minmax(0,28rem)_1fr]">
        <div className="grid gap-4">
          <Skeleton className="h-10 w-56" />
          <Skeleton className="h-40" />
          <Skeleton className="h-64" />
        </div>
        <Skeleton className="hidden h-[70svh] lg:block" />
      </div>
    );

  const v = trip.driver.vehicle;
  const stats = trip.driver_stats;
  const unavailable = !trip.date ? "This ride has no upcoming days." : trip.seats_left <= 0 ? "The seat on this day is taken." : null;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,28rem)_1fr] lg:gap-x-10 lg:gap-y-0 lg:grid-rows-[auto_1fr]">
      <div className="lg:col-start-1">
        <button type="button" onClick={() => router.back()} className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-porcelain/60 hover:text-porcelain">
          <ArrowLeft className="size-4" aria-hidden /> Back to results
        </button>
        <h1 className="text-[1.9rem] sm:text-[2.2rem]">
          <span className="inline-block">{trip.origin.label}</span> <span className="text-porcelain/40">→</span>{" "}
          <span className="inline-block">{trip.destination.label}</span>
        </h1>
        <p className="mt-2 text-porcelain/65">
          {trip.date ? relDay(trip.date) : "No upcoming day"} · leaves {clock(trip.depart_time)}
          {trip.repeat_days.length > 0 && ` · ${repeatLabel(trip.repeat_days)}`}
        </p>
      </div>

      <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
        <div className="lg:sticky lg:top-24">
          <MapView
            className="h-64 rounded-[1.25rem] border border-porcelain/[0.07] sm:h-80 lg:h-[calc(100svh-8.5rem)] lg:min-h-[32rem] lg:rounded-[1.75rem]"
            routes={trip.route ? [{ id: "r", coords: trip.route as LngLat[], active: true }] : []}
            markers={markers}
            fitKey={trip.id}
            onMarkerClick={(mid) => trip.pins.some((p) => p.id === mid) && !review && setPinId(mid)}
            padding={48}
          />
        </div>
      </div>

      <div className="min-w-0 lg:col-start-1 lg:row-start-2">
        <AnimatePresence mode="wait" initial={false}>
          {!review ? (
            <motion.div key="detail" initial={{ opacity: 0, x: -16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16, transition: { duration: 0.14 } }} className="mt-6 grid gap-5">
              <Panel className="grid gap-5 bg-navy-2/60">
                <div className="flex items-center gap-3.5">
                  <Avatar user={trip.driver} size={52} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-lg font-bold">{trip.driver.name}</p>
                      {trip.driver.driver_verified && (
                        <Badge tone="ok">
                          <BadgeCheck aria-hidden /> Verified
                        </Badge>
                      )}
                      {trip.driver.is_demo && <SampleTag />}
                    </div>
                    <p className="truncate text-sm text-porcelain/55">{v ? [v.make_model, v.colour, v.plate].filter(Boolean).join(" · ") : "Bike not added"}</p>
                    <p className="mt-1 flex flex-wrap items-center gap-x-3 text-xs font-semibold text-porcelain/55">
                      <span className="inline-flex items-center gap-1">
                        <Star className="size-3.5 fill-mauve text-mauve" aria-hidden />
                        {stats?.rating ? `${stats.rating.toFixed(1)} · ${stats.ratings} rating${stats.ratings === 1 ? "" : "s"}` : "New driver"}
                      </span>
                      {stats?.responds_min && (
                        <span className="inline-flex items-center gap-1">
                          <Clock3 className="size-3.5" aria-hidden /> responds ~{stats.responds_min} min
                        </span>
                      )}
                    </p>
                  </div>
                </div>

                {/* Timeline */}
                <ol className="relative grid gap-4 pl-7">
                  <span aria-hidden className="absolute top-2 bottom-2 left-[0.53rem] w-px bg-gradient-to-b from-porcelain/30 via-mauve/60 to-porcelain/30" />
                  {[
                    { t: trip.depart_time, label: `Leaves ${trip.origin.label}`, sub: trip.route_label, kind: "end" },
                    ...(pin ? [{ t: addMin(trip.depart_time, pin.offset_min), label: `Your pickup · ${pin.label}`, sub: pin.zone?.approved ? "Approved pickup zone" : "Pin chosen by the driver", kind: "pin" }] : []),
                    { t: addMin(trip.depart_time, trip.duration_min), label: `Arrives ${trip.destination.label}`, sub: `${trip.distance_km} km · ${trip.duration_min} min`, kind: "end" },
                  ].map((row, i) => (
                    <li key={i} className="relative">
                      <span
                        aria-hidden
                        className={cn(
                          "absolute top-1 -left-7 grid size-[1.1rem] place-items-center rounded-full ring-4 ring-navy-2",
                          row.kind === "pin" ? "bg-mauve" : "bg-porcelain/70",
                        )}
                      />
                      <p className="flex items-baseline gap-3">
                        <span className={cn("figures w-[4.6rem] shrink-0 font-extrabold", row.kind === "pin" && "text-mauve")}>{clock(row.t)}</span>
                        <span className="min-w-0 font-semibold">{row.label}</span>
                      </p>
                      <p className="ml-[5.35rem] text-xs text-porcelain/50">{row.sub}</p>
                    </li>
                  ))}
                </ol>

                {trip.note && (
                  <div className="rounded-2xl bg-porcelain/[0.04] px-4 py-3.5 ring-1 ring-porcelain/[0.06] ring-inset">
                    <p className="flex items-center gap-1.5 text-xs font-semibold text-porcelain/50">
                      <MessageSquareQuote className="size-3.5" aria-hidden /> Driver note
                    </p>
                    <p className="mt-1 text-sm leading-relaxed text-porcelain/85">{trip.note}</p>
                  </div>
                )}

                <dl className="grid grid-cols-3 gap-2.5 text-sm">
                  <div className="rounded-2xl bg-porcelain/[0.04] p-3.5 ring-1 ring-porcelain/[0.05] ring-inset">
                    <dt className="flex items-center gap-1 text-xs text-porcelain/50">
                      <IndianRupee className="size-3.5" aria-hidden /> Cost share
                    </dt>
                    <dd className="figures mt-1 text-lg leading-tight font-extrabold">₹{pin?.fare ?? trip.fare}</dd>
                    <dd className={cn("text-[11px] font-bold", trip.fare_negotiable ? "text-ok" : "text-porcelain/45")}>{trip.fare_negotiable ? "Negotiable" : "Fixed"}</dd>
                  </div>
                  <div className="rounded-2xl bg-porcelain/[0.04] p-3.5 ring-1 ring-porcelain/[0.05] ring-inset">
                    <dt className="flex items-center gap-1 text-xs text-porcelain/50">
                      <HardHat className="size-3.5" aria-hidden /> Helmet
                    </dt>
                    <dd className="mt-1 leading-tight font-bold">{trip.features.includes("spare_helmet") ? "Provided" : "Bring yours"}</dd>
                    <dd className="text-[11px] text-porcelain/45">Required for both</dd>
                  </div>
                  <div className="rounded-2xl bg-porcelain/[0.04] p-3.5 ring-1 ring-porcelain/[0.05] ring-inset">
                    <dt className="flex items-center gap-1 text-xs text-porcelain/50">
                      <XCircle className="size-3.5" aria-hidden /> Cancels
                    </dt>
                    <dd className="figures mt-1 text-lg leading-tight font-extrabold">{stats?.cancel_percent != null ? `${stats.cancel_percent}%` : "–"}</dd>
                    <dd className="text-[11px] text-porcelain/45">{stats?.cancel_percent != null ? "of accepted rides" : "No record yet"}</dd>
                  </div>
                </dl>

                {(trip.features.length > 0 || trip.women_only || trip.repeat_days.length > 0) && (
                  <div className="flex flex-wrap gap-2">
                    {trip.features.map((f) => (
                      <Badge key={f}>{FEATURE_LABEL[f]}</Badge>
                    ))}
                    {trip.women_only && <Badge tone="accent">Women riders only</Badge>}
                    {trip.repeat_days.length > 0 && <Badge>{repeatLabel(trip.repeat_days)}</Badge>}
                  </div>
                )}
              </Panel>

              <div>
                <h2 className="text-lg">Choose your pickup</h2>
                <p className="mt-1 text-sm text-porcelain/55">Pins the driver agreed to stop at. Tap one here or on the map.</p>
                <ul className="mt-4 grid grid-cols-[minmax(0,1fr)] gap-2" role="radiogroup" aria-label="Pickup point">
                  {trip.pins.map((p, i) => {
                    const on = p.id === pinId;
                    return (
                      <li key={p.id}>
                        <button
                          type="button"
                          role="radio"
                          aria-checked={on}
                          onClick={() => setPinId(p.id)}
                          className={cn(
                            "flex w-full items-center gap-3.5 rounded-2xl border px-4 py-3.5 text-left transition-colors",
                            on ? "border-mauve bg-mauve/[0.08]" : "border-porcelain/10 bg-navy-2/50 hover:border-porcelain/25",
                          )}
                        >
                          <span className={cn("grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold", on ? "bg-mauve text-navy" : "bg-navy-3 text-porcelain/70")}>{i + 1}</span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-semibold">{p.label}</span>
                            <span className="flex flex-wrap items-center gap-2 text-sm text-porcelain/55">
                              {clock(addMin(trip.depart_time, p.offset_min))}
                              {p.zone?.approved && (
                                <span className="inline-flex items-center gap-1 text-xs font-semibold text-ok">
                                  <ShieldCheck className="size-3.5" aria-hidden /> Approved zone
                                </span>
                              )}
                            </span>
                          </span>
                          <span className="font-bold tabular-nums">₹{p.fare}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </div>

              {trip.my_booking_id ? (
                <Button asChild size="lg">
                  <Link href={`/app/rides/${trip.my_booking_id}`}>
                    You already asked for this seat <ArrowRight className="size-4" aria-hidden />
                  </Link>
                </Button>
              ) : unavailable ? (
                <p className="rounded-2xl bg-navy-2 px-4 py-3 text-sm text-porcelain/70">{unavailable}</p>
              ) : (
                <div className="grid gap-2.5">
                  <Button size="lg" disabled={!pin} onClick={() => setReview(true)}>
                    Review &amp; request this seat <ArrowRight className="size-4" aria-hidden />
                  </Button>
                  <p className="text-center text-xs text-porcelain/50">Seat is not reserved until {trip.driver.first} accepts.</p>
                </div>
              )}
            </motion.div>
          ) : (
            <motion.div key="review" initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 16, transition: { duration: 0.14 } }} className="mt-6 grid gap-5">
              <Panel className="p-0">
                <div className="flex items-center justify-between border-b border-dashed border-porcelain/15 p-5">
                  <div>
                    <p className="text-sm text-porcelain/55">{trip.date && relDay(trip.date)}</p>
                    <p className="mt-1 text-[1.7rem] leading-none font-extrabold">{pin && clock(addMin(trip.depart_time, pin.offset_min))}</p>
                  </div>
                  <div className="text-right">
                    <p className="text-sm text-porcelain/55">Est. cost share</p>
                    <p className="mt-1 text-[1.7rem] leading-none font-extrabold">₹{pin?.fare}</p>
                    <p className={cn("mt-1 text-[11px] font-bold", trip.fare_negotiable ? "text-ok" : "text-porcelain/45")}>{trip.fare_negotiable ? "Negotiable" : "Fixed"}</p>
                  </div>
                </div>
                <dl className="grid gap-3 p-5 text-sm">
                  {[
                    ["Pickup", pin?.label],
                    ["Drop", trip.destination.label],
                    ["Driver", `${trip.driver.name}${v ? ` · ${v.make_model}` : ""}`],
                    ["Seat", trip.features.includes("spare_helmet") ? "1 pillion seat · spare helmet provided" : "1 pillion seat · bring your own helmet"],
                    ["Payment", "Offline only. Agree the amount and pay the driver directly in cash or UPI. CampusLift never handles money."],
                  ].map(([k, val]) => (
                    <div key={k} className="grid grid-cols-[5.5rem_1fr] gap-3">
                      <dt className="text-porcelain/50">{k}</dt>
                      <dd className="font-semibold">{val}</dd>
                    </div>
                  ))}
                </dl>
              </Panel>
              <Field label="Message to the driver (optional)" htmlFor="msg">
                <TextArea id="msg" maxLength={280} placeholder="I'll be by the bus shelter in a blue jacket." value={message} onChange={(e) => setMessage(e.target.value)} />
              </Field>
              <label className="flex cursor-pointer items-start gap-3 text-sm leading-relaxed text-porcelain/80">
                <input type="checkbox" className="cl-check mt-0.5" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
                <span>
                  I will wear a helmet, be at the pin on time, and share my 4-digit pickup code only when I am with the driver. I understand
                  CampusLift only connects us and is not responsible for the ride or any payment (
                  <Link href="/legal/ride-terms" target="_blank" className="underline underline-offset-2">
                    ride terms
                  </Link>
                  ).
                </span>
              </label>
              {formErr && (
                <p role="alert" className="text-sm text-bad">
                  {formErr}
                </p>
              )}
              <div className="flex gap-3">
                <Button variant="outline" size="lg" onClick={() => setReview(false)} aria-label="Back">
                  <ArrowLeft className="size-4" aria-hidden />
                </Button>
                <Button size="lg" className="flex-1" disabled={busy} onClick={request}>
                  {busy && <Spinner />} Request this seat
                </Button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
