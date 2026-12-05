"use client";

import { ArrowLeft, ArrowRight, BadgeCheck, Bike, Clock, Route as RouteIcon } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { MapView, type MapMarker } from "@/components/map/map-view";
import { Button } from "@/components/ui/button";
import { api, type ApiError } from "@/lib/client/api";
import { clock, relDay, repeatLabel } from "@/lib/client/format";
import type { Booking, LngLat, TripDetail } from "@/lib/client/types";
import { cn } from "@/lib/utils";
import { Avatar, Empty, Field, Panel, SampleTag, Skeleton, Spinner, TextArea } from "./kit";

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
              <Panel className="grid gap-4">
                <div className="flex items-center gap-3.5">
                  <Avatar user={trip.driver} size={52} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-lg font-bold">{trip.driver.name}</p>
                      {trip.driver.is_demo && <SampleTag />}
                    </div>
                    <p className="truncate text-sm text-porcelain/55">{trip.driver.programme || "Student"}</p>
                  </div>
                </div>
                <dl className="grid grid-cols-2 gap-3 text-sm">
                  <div className="rounded-2xl bg-navy-2/70 p-3.5">
                    <dt className="flex items-center gap-1.5 text-porcelain/50">
                      <Bike className="size-3.5" aria-hidden /> Bike
                    </dt>
                    <dd className="mt-1 font-semibold">{v ? `${v.make_model}${v.colour ? `, ${v.colour}` : ""}` : "Not added"}</dd>
                  </div>
                  <div className="rounded-2xl bg-navy-2/70 p-3.5">
                    <dt className="flex items-center gap-1.5 text-porcelain/50">
                      <BadgeCheck className="size-3.5" aria-hidden /> Licence and RC
                    </dt>
                    <dd className={cn("mt-1 font-semibold", trip.driver.driver_verified ? "text-[#b6d3bf]" : "text-porcelain/60")}>
                      {trip.driver.driver_verified ? "Verified" : "Not verified"}
                    </dd>
                  </div>
                  <div className="rounded-2xl bg-navy-2/70 p-3.5">
                    <dt className="flex items-center gap-1.5 text-porcelain/50">
                      <RouteIcon className="size-3.5" aria-hidden /> Route
                    </dt>
                    <dd className="mt-1 truncate font-semibold">{trip.route_label}</dd>
                  </div>
                  <div className="rounded-2xl bg-navy-2/70 p-3.5">
                    <dt className="flex items-center gap-1.5 text-porcelain/50">
                      <Clock className="size-3.5" aria-hidden /> Ride time
                    </dt>
                    <dd className="mt-1 font-semibold">
                      {trip.duration_min} min · {trip.distance_km} km
                    </dd>
                  </div>
                </dl>
                {trip.note && <p className="rounded-2xl border border-porcelain/[0.07] px-4 py-3 text-sm leading-relaxed text-porcelain/75">“{trip.note}”</p>}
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
                            <span className="text-sm text-porcelain/55">{clock(addMin(trip.depart_time, p.offset_min))}</span>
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
                <Button size="lg" disabled={!pin} onClick={() => setReview(true)}>
                  Review &amp; request this seat <ArrowRight className="size-4" aria-hidden />
                </Button>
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
                    <p className="text-sm text-porcelain/55">Cost share</p>
                    <p className="mt-1 text-[1.7rem] leading-none font-extrabold">₹{pin?.fare}</p>
                  </div>
                </div>
                <dl className="grid gap-3 p-5 text-sm">
                  {[
                    ["Pickup", pin?.label],
                    ["Drop", trip.destination.label],
                    ["Driver", `${trip.driver.name}${v ? ` · ${v.make_model}` : ""}`],
                    ["Seat", "1 pillion seat, helmet provided by the driver"],
                    ["Payment", "Pay the driver directly by UPI or cash after the ride"],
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
                I will wear the helmet, be at the pin on time, and share my 4-digit pickup code only when I am with the driver.
              </label>
              {formErr && (
                <p role="alert" className="text-sm text-[#e6a5a0]">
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
