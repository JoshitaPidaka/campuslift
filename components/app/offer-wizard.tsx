"use client";

import { ArrowLeft, ArrowRight, ArrowUpDown, Check, Clock, IndianRupee, Route as RouteIcon, ShieldCheck } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { MapView, type MapMarker, type MapRoute } from "@/components/map/map-view";
import { Button } from "@/components/ui/button";
import { api, type ApiError } from "@/lib/client/api";
import { clock, FEATURE_LABEL, isoDate, relDay, repeatLabel } from "@/lib/client/format";
import { reversePlace } from "@/lib/client/geo";
import { useSession } from "@/lib/client/session";
import type { Feature, LngLat, Place, RouteOption, Trip } from "@/lib/client/types";
import { cn } from "@/lib/utils";
import { Chip, Field, Panel, Spinner, TextArea } from "./kit";
import { PlaceField, presets } from "./place-field";
import { DayPicker, TimeInput, WeekdayToggles, cumulative, nearestIndex, pinFare } from "./when";

const STEPS = ["Where are you going", "Pick the route", "Add pickup pins", "One seat, one cost share", "Review before publishing"];
const MAX_PINS = 6;
const FRACTIONS = [0, 0.17, 0.34, 0.5, 0.67, 0.84];

interface Candidate {
  key: string;
  lat: number;
  lng: number;
  frac: number;
  label: string | null;
  on: boolean;
}

const DECLARATION = [
  "I hold a valid driving licence, and the bike's RC, insurance and PUC are current. My insurance covers a pillion rider.",
  "Both of us wear helmets. I ride within speed limits and never after drinking.",
  "Any cost share only covers fuel, is agreed with the rider and paid to me directly. I am not running a commercial taxi service.",
  "I start the ride only after the rider gives me their 4-digit pickup code.",
  "I understand CampusLift only connects us and is not responsible for the ride, its safety or any payment.",
];

function candidatesOn(route: RouteOption, cum: number[], firstLabel: string | null): Candidate[] {
  const total = cum[cum.length - 1] || 1;
  return FRACTIONS.map((f, i) => {
    const idx = Math.max(0, cum.findIndex((c) => c >= total * f));
    const [lng, lat] = route.coords[idx];
    return { key: `${route.id}-${i}`, lat, lng, frac: cum[idx] / total, label: i === 0 ? firstLabel : null, on: i % 2 === 0 };
  });
}

export function OfferWizard() {
  const { me } = useSession();
  const [step, setStep] = useState(0);
  const [dir, setDir] = useState(1);

  const [origin, setOrigin] = useState<Place | null>(null);
  const [dest, setDest] = useState<Place | null>(null);
  const [date, setDate] = useState(() => isoDate(new Date(Date.now() + 86400000)));
  const [time, setTime] = useState("08:00");
  const [repeat, setRepeat] = useState<number[]>([]);

  const [routes, setRoutes] = useState<RouteOption[] | null>(null);
  const [routeId, setRouteId] = useState<string | null>(null);
  const [routeErr, setRouteErr] = useState<string | null>(null);
  const [cands, setCands] = useState<Candidate[]>([]);
  const [fare, setFare] = useState(30);
  const [note, setNote] = useState("");
  const [womenOnly, setWomenOnly] = useState(false);
  const [negotiable, setNegotiable] = useState(true);
  const [features, setFeatures] = useState<Feature[]>(["spare_helmet"]);
  const [agree, setAgree] = useState(false);
  const [busy, setBusy] = useState(false);
  const [published, setPublished] = useState<Trip | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Default destination: the campus
  useEffect(() => {
    presets().then((p) => setDest((d) => d ?? p.find((x) => x.campus) ?? null));
  }, []);

  const route = routes?.find((r) => r.id === routeId) ?? null;
  const cum = useMemo(() => (route ? cumulative(route.coords) : []), [route]);

  // New ends: forget the old routes during render, then fetch fresh ones
  const routeKey = origin && dest ? `${origin.lat},${origin.lng}>${dest.lat},${dest.lng}` : null;
  const [routesFor, setRoutesFor] = useState(routeKey);
  if (routesFor !== routeKey) {
    setRoutesFor(routeKey);
    setRoutes(null);
    setRouteId(null);
    setRouteErr(null);
  }
  useEffect(() => {
    if (!origin || !dest) return;
    const ctl = new AbortController();
    api<RouteOption[]>(
      `/geo/routes?from_lat=${origin.lat}&from_lng=${origin.lng}&to_lat=${dest.lat}&to_lng=${dest.lng}`,
      { signal: ctl.signal },
    )
      .then((r) => {
        setRoutes(r);
        setRouteId(r[0]?.id ?? null);
      })
      .catch((e) => e.name !== "AbortError" && setRouteErr(e.message));
    return () => ctl.abort();
  }, [origin, dest]);

  // Six candidate pickup points along the chosen road, reset during render when the road changes
  const candKey = route ? `${routeKey}:${route.id}` : null;
  const [candsFor, setCandsFor] = useState<string | null>(null);
  if (candsFor !== candKey) {
    setCandsFor(candKey);
    setCands(route ? candidatesOn(route, cum, origin?.label ?? null) : []);
    if (route) setFare(route.suggested_fare);
  }

  // Name the stops one by one (the free geocoder allows one lookup a second)
  useEffect(() => {
    if (!route) return;
    const next = candidatesOn(route, cum, null);
    let live = true;
    (async () => {
      for (let i = 1; i < next.length && live; i++) {
        let label: string;
        try {
          label = (await reversePlace(next[i].lat, next[i].lng)).label;
        } catch {
          label = `Stop ${i + 1}`;
        }
        if (!live) return;
        setCands((cs) => cs.map((c) => (c.key === next[i].key && !c.label ? { ...c, label } : c)));
      }
    })();
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [candKey]);

  const chosen = cands.filter((c) => c.on).sort((a, b) => a.frac - b.frac);

  async function movePin(p: { lat: number; lng: number }) {
    if (!route || step !== 2) return;
    const { index, km } = nearestIndex(route.coords, [p.lng, p.lat]);
    if (km > 0.6) {
      toast("Tap on the highlighted road", { description: "Pickup pins have to be on the route you ride." });
      return;
    }
    const total = cum[cum.length - 1] || 1;
    const frac = cum[index] / total;
    const [lng, lat] = route.coords[index];
    // Move the closest pin along the route to where the driver tapped
    let nearest = 0;
    cands.forEach((c, i) => {
      if (Math.abs(c.frac - frac) < Math.abs(cands[nearest].frac - frac)) nearest = i;
    });
    const key = `${route.id}-custom-${Date.now()}`;
    setCands((cs) => cs.map((c, i) => (i === nearest ? { key, lat, lng, frac, label: null, on: true } : c)));
    try {
      const place = await reversePlace(lat, lng);
      setCands((cs) => cs.map((c) => (c.key === key ? { ...c, label: place.label } : c)));
    } catch {
      setCands((cs) => cs.map((c) => (c.key === key ? { ...c, label: "Pin on route" } : c)));
    }
  }

  const go = (n: number) => {
    setError(null);
    setDir(n > step ? 1 : -1);
    setStep(n);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  function nextStep() {
    if (step === 0) {
      if (!origin || !dest) return setError("Choose where you start and where you are going.");
    }
    if (step === 1 && !route) return setError("Pick one of the routes.");
    if (step === 2 && !chosen.length) return setError("Keep at least one pickup pin.");
    go(step + 1);
  }

  async function publish() {
    if (!agree) return setError("Tick the declaration to publish.");
    if (!origin || !dest || !route) return;
    setBusy(true);
    setError(null);
    try {
      const trip = await api<Trip>("/trips", {
        body: {
          origin,
          destination: dest,
          ride_date: date,
          depart_time: time,
          repeat_days: repeat,
          route_id: route.id,
          pins: chosen.map((c, i) => ({ label: c.label ?? `Stop ${i + 1}`, lat: c.lat, lng: c.lng })),
          fare,
          note,
          women_only: womenOnly,
          fare_negotiable: negotiable,
          features,
          accept_declaration: true,
        },
      });
      setPublished(trip);
    } catch (e) {
      setError((e as ApiError).message);
    } finally {
      setBusy(false);
    }
  }

  const mapRoutes: MapRoute[] = useMemo(
    () =>
      (routes ?? [])
        .filter((r) => step <= 1 || r.id === routeId)
        .map((r) => ({ id: r.id, coords: r.coords as LngLat[], active: r.id === routeId && step >= 1 })),
    [routes, routeId, step],
  );
  const markers: MapMarker[] = useMemo(() => {
    const m: MapMarker[] = [];
    if (origin) m.push({ id: "o", lat: origin.lat, lng: origin.lng, kind: "origin", label: origin.label });
    if (dest) m.push({ id: "d", lat: dest.lat, lng: dest.lng, kind: "destination", label: dest.label });
    if (step >= 2)
      cands.forEach((c) => {
        const i = chosen.findIndex((x) => x.key === c.key);
        m.push({ id: c.key, lat: c.lat, lng: c.lng, kind: i >= 0 ? "pin-active" : "pin-off", index: i, label: c.label ?? "" });
      });
    return m;
  }, [origin, dest, cands, chosen, step]);

  const toggle = (key: string) => setCands((cs) => cs.map((x) => (x.key === key ? { ...x, on: !x.on } : x)));

  if (!me) return null;
  if (me.driver_status !== "verified" || !me.vehicle) {
    return (
      <Panel className="mx-auto max-w-xl p-8 text-center sm:p-10">
        <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-navy-2 text-mauve">
          <ShieldCheck className="size-7" aria-hidden />
        </span>
        <h1 className="mt-6 text-[2rem]">Verify before you offer</h1>
        <p className="mx-auto mt-3 max-w-md leading-relaxed text-porcelain/70">
          Riders only see drivers whose Aadhaar, driving licence and RC are verified. Verify your documents and add your bike to start offering rides.
        </p>
        <ul className="mx-auto mt-6 grid max-w-xs gap-2 text-left text-sm">
          <li className="flex items-center gap-2">
            <Check className={cn("size-4", me.driver_status === "verified" ? "text-ok" : "text-porcelain/25")} />
            Aadhaar, licence and RC verified
          </li>
          <li className="flex items-center gap-2">
            <Check className={cn("size-4", me.vehicle ? "text-ok" : "text-porcelain/25")} />
            Bike details added
          </li>
        </ul>
        <Button asChild size="lg" className="mt-8">
          <Link href="/app/verify?next=/app/offer">
            Verify now <ArrowRight className="size-4" aria-hidden />
          </Link>
        </Button>
      </Panel>
    );
  }

  if (published) {
    return (
      <motion.div initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} className="mx-auto max-w-xl">
        <Panel className="p-8 text-center sm:p-10">
          <motion.span
            initial={{ scale: 0.4, rotate: -20 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: "spring", stiffness: 380, damping: 18 }}
            className="mx-auto grid size-16 place-items-center rounded-full bg-mauve text-navy"
          >
            <Check className="size-8" strokeWidth={3} aria-hidden />
          </motion.span>
          <h1 className="mt-6 text-[2rem]">Your ride is live</h1>
          <p className="mx-auto mt-3 max-w-md leading-relaxed text-porcelain/70">
            {published.origin.label} to {published.destination.label}, leaving {clock(published.depart_time)}{" "}
            {relDay(published.ride_date).toLowerCase()}
            {published.repeat_days.length ? `, repeating ${repeatLabel(published.repeat_days).toLowerCase()}` : ""}. We will
            notify you the moment someone asks for the seat.
          </p>
          <div className="mt-8 flex flex-wrap justify-center gap-3">
            <Button asChild size="lg">
              <Link href="/app/rides">See my rides</Link>
            </Button>
            <Button
              size="lg"
              variant="outline"
              onClick={() => {
                setPublished(null);
                setAgree(false);
                go(0);
              }}
            >
              Offer another
            </Button>
          </div>
        </Panel>
      </motion.div>
    );
  }

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,27rem)_1fr] lg:gap-x-10 lg:gap-y-0 lg:grid-rows-[auto_1fr]">
      <div className="lg:col-start-1">
        <p className="text-sm font-semibold text-mauve">
          Offer a ride · Step {step + 1} of {STEPS.length}
        </p>
        <div className="mt-3 flex gap-1.5 lg:mb-6" aria-hidden>
          {STEPS.map((s, i) => (
            <span key={s} className="h-1 flex-1 overflow-hidden rounded-full bg-porcelain/10">
              <motion.span className="block h-full bg-mauve" initial={false} animate={{ width: i <= step ? "100%" : "0%" }} transition={{ duration: 0.4 }} />
            </span>
          ))}
        </div>
      </div>
      <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
        <div className="lg:sticky lg:top-24">
          <MapView
            className="h-64 rounded-[1.25rem] border border-porcelain/[0.07] sm:h-80 lg:h-[calc(100svh-8.5rem)] lg:min-h-[32rem] lg:rounded-[1.75rem]"
            routes={step >= 1 ? mapRoutes : []}
            markers={markers}
            fitKey={`${origin?.lat}-${dest?.lat}-${routeId}-${step >= 1}-${step >= 2}`}
            onRouteClick={step === 1 ? setRouteId : undefined}
            onMarkerClick={step === 2 ? (id) => cands.some((c) => c.key === id) && toggle(id) : undefined}
            onMapClick={step === 2 ? movePin : undefined}
            cursor={step === 2 ? "crosshair" : "default"}
            padding={48}
          />
          {step === 2 && (
            <p className="mt-3 text-center text-sm text-porcelain/50">Tap a pin to switch it on or off. Tap the pink road to move the nearest pin there.</p>
          )}
        </div>
      </div>
      <div className="min-w-0 lg:col-start-1 lg:row-start-2">

        <AnimatePresence mode="wait" custom={dir} initial={false}>
          <motion.div
            key={step}
            custom={dir}
            initial={{ opacity: 0, x: 24 * dir }}
            animate={{ opacity: 1, x: 0, transition: { duration: 0.3, ease: [0.23, 1, 0.32, 1] } }}
            exit={{ opacity: 0, x: -16 * dir, transition: { duration: 0.15 } }}
            className="grid grid-cols-[minmax(0,1fr)] gap-6"
          >
            <h1 className="text-[1.9rem] sm:text-[2.2rem]">{STEPS[step]}</h1>

            {step === 0 && (
              <>
                <div className="grid gap-4">
                  <PlaceField label="From" value={origin} onChange={setOrigin} placeholder="Where you start" />
                  <PlaceField
                    label="To"
                    value={dest}
                    onChange={setDest}
                    placeholder="Where you are going"
                    action={
                      <button
                        type="button"
                        onClick={() => {
                          setOrigin(dest);
                          setDest(origin);
                        }}
                        className="inline-flex items-center gap-1 text-xs font-semibold text-smoky hover:text-porcelain"
                      >
                        <ArrowUpDown className="size-3.5" aria-hidden /> Swap
                      </button>
                    }
                  />
                </div>
                <Field label="Date">
                  <DayPicker value={date} onChange={setDate} />
                </Field>
                <Field label="Departure time" htmlFor="dep">
                  <TimeInput id="dep" label="Departure time" value={time} onChange={setTime} />
                </Field>
                <Field label="Repeat this trip" hint={repeat.length ? `Runs ${repeatLabel(repeat).toLowerCase()} from ${relDay(date).toLowerCase()}.` : "Leave empty for a one-off ride."}>
                  <WeekdayToggles value={repeat} onChange={setRepeat} />
                </Field>
              </>
            )}

            {step === 1 && (
              <>
                <p className="-mt-2 leading-relaxed text-porcelain/65">Tap a road on the map or a card below. Riders along it will find you.</p>
                {!routes && !routeErr && (
                  <div className="flex items-center gap-2 text-sm text-porcelain/60">
                    <Spinner /> Finding roads…
                  </div>
                )}
                {routeErr && <p className="text-sm text-bad">{routeErr}</p>}
                <div className="grid grid-cols-[minmax(0,1fr)] gap-3" role="radiogroup" aria-label="Route">
                  {routes?.map((r, i) => {
                    const on = r.id === routeId;
                    const fastest = i === 0;
                    return (
                      <button
                        key={r.id}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        onClick={() => setRouteId(r.id)}
                        className={cn(
                          "flex items-center gap-4 rounded-2xl border p-4 text-left transition-[border-color,background-color]",
                          on ? "border-mauve bg-mauve/[0.08]" : "border-porcelain/10 bg-navy-2/60 hover:border-porcelain/25",
                        )}
                      >
                        <span className={cn("grid size-9 shrink-0 place-items-center rounded-full text-sm font-extrabold", on ? "bg-mauve text-navy" : "bg-navy-3 text-porcelain/70")}>
                          {i + 1}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate font-semibold">{r.label}</span>
                          <span className="mt-0.5 flex flex-wrap gap-x-3 text-sm text-porcelain/60">
                            <span className="inline-flex items-center gap-1">
                              <Clock className="size-3.5" aria-hidden /> {r.duration_min} min
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <RouteIcon className="size-3.5" aria-hidden /> {r.distance_km} km
                            </span>
                            {fastest && <span className="font-semibold text-ok">Fastest</span>}
                          </span>
                        </span>
                      </button>
                    );
                  })}
                </div>
              </>
            )}

            {step === 2 && (
              <>
                <p className="-mt-2 leading-relaxed text-porcelain/65">
                  Six spots along your road. Keep the ones you are happy to stop at, up to {MAX_PINS}. Tap the road on the map to move the nearest pin.
                </p>
                <ul className="grid grid-cols-[minmax(0,1fr)] gap-2">
                  {cands.map((c) => {
                    const order = chosen.findIndex((x) => x.key === c.key);
                    return (
                      <li key={c.key}>
                        <button
                          type="button"
                          aria-pressed={c.on}
                          onClick={() => toggle(c.key)}
                          className={cn(
                            "flex w-full items-center gap-3.5 rounded-2xl border px-4 py-3 text-left transition-colors",
                            c.on ? "border-porcelain/20 bg-navy-2" : "border-transparent bg-navy-2/40 text-porcelain/55",
                          )}
                        >
                          <span className={cn("grid size-7 shrink-0 place-items-center rounded-full text-xs font-bold transition-colors", c.on ? "bg-mauve text-navy" : "border border-porcelain/20")}>
                            {c.on ? order + 1 : ""}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate font-semibold">{c.label ?? <span className="text-porcelain/40">Naming this spot…</span>}</span>
                            <span className="text-xs text-porcelain/50">
                              {Math.round(c.frac * (route?.duration_min ?? 0))} min after you leave · {(c.frac * (route?.distance_km ?? 0)).toFixed(1)} km in
                            </span>
                          </span>
                          <span className={cn("text-sm font-semibold", c.on ? "text-porcelain/80" : "text-porcelain/35")}>{c.on ? "On" : "Off"}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </>
            )}

            {step === 3 && route && (
              <>
                <div className="flex items-center gap-4 rounded-2xl bg-navy-2/70 p-4">
                  <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-porcelain/[0.07] text-lg font-extrabold">1</span>
                  <p className="text-sm leading-relaxed text-porcelain/75">
                    One pillion seat on your {me.vehicle?.make_model}. Both of you wear a helmet for the whole ride.
                  </p>
                </div>
                <Field label="Estimated cost share for the full route" hint={`Estimate: ₹${route.suggested_fare} for ${route.distance_km} km (about ₹3 a km). Riders see this as an estimate.`}>
                  <div className="rounded-2xl bg-navy-2 p-5">
                    <div className="flex items-baseline justify-between">
                      <motion.span key={fare} initial={{ y: -6, opacity: 0.4 }} animate={{ y: 0, opacity: 1 }} className="text-[2.6rem] leading-none font-extrabold tabular-nums">
                        ₹{fare}
                      </motion.span>
                      {fare !== route.suggested_fare && (
                        <button type="button" className="text-sm font-semibold text-smoky hover:text-porcelain" onClick={() => setFare(route.suggested_fare)}>
                          Reset to ₹{route.suggested_fare}
                        </button>
                      )}
                    </div>
                    <input
                      type="range"
                      min={10}
                      max={50}
                      step={5}
                      value={fare}
                      onChange={(e) => setFare(Number(e.target.value))}
                      aria-label="Cost share in rupees"
                      className="cl-range mt-5 w-full"
                      style={{ ["--p" as string]: `${((fare - 10) / 40) * 100}%` }}
                    />
                    <div className="mt-2 flex justify-between text-xs text-porcelain/40">
                      <span>₹10</span>
                      <span>₹50 cap</span>
                    </div>
                    <label className="mt-5 flex cursor-pointer items-center gap-3 border-t border-porcelain/[0.08] pt-4 text-sm">
                      <input type="checkbox" className="cl-check" checked={negotiable} onChange={(e) => setNegotiable(e.target.checked)} />
                      <span>
                        <span className="block font-semibold">Can be negotiated</span>
                        <span className="text-porcelain/55">Riders see a “Negotiable” tag and can agree a different amount with you.</span>
                      </span>
                    </label>
                  </div>
                </Field>
                <p className="-mt-2 flex items-start gap-2 rounded-2xl bg-smoky/10 px-4 py-3 text-sm leading-relaxed text-info">
                  <IndianRupee className="mt-0.5 size-4 shrink-0" aria-hidden />
                  Payments are offline. The rider pays you directly in cash or UPI. CampusLift never collects or handles money.
                </p>
                <div>
                  <p className="mb-2 text-sm font-semibold text-porcelain/85">On this ride</p>
                  <div className="flex flex-wrap gap-2">
                    {(Object.keys(FEATURE_LABEL) as Feature[]).map((f) => (
                      <Chip key={f} active={features.includes(f)} onClick={() => setFeatures((x) => (x.includes(f) ? x.filter((y) => y !== f) : [...x, f]))}>
                        {features.includes(f) && <Check className="size-3.5" aria-hidden />}
                        {FEATURE_LABEL[f]}
                      </Chip>
                    ))}
                  </div>
                </div>
                <div>
                  <p className="mb-2 text-sm font-semibold text-porcelain/85">What each pickup pays</p>
                  <ul className="divide-y divide-porcelain/[0.07] rounded-2xl bg-navy-2/60 px-4">
                    {chosen.map((c, i) => (
                      <li key={c.key} className="flex items-center justify-between gap-3 py-3 text-sm">
                        <span className="min-w-0 truncate">
                          <span className="mr-2 font-bold text-mauve">{i + 1}</span>
                          {c.label}
                        </span>
                        <span className="shrink-0 font-semibold tabular-nums">₹{pinFare(fare, c.frac)}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                {me.gender === "woman" && (
                  <label className="flex cursor-pointer items-center justify-between gap-4 rounded-2xl bg-navy-2/60 p-4">
                    <span>
                      <span className="block font-semibold">Women riders only</span>
                      <span className="text-sm text-porcelain/55">Only women can see and book this ride.</span>
                    </span>
                    <input type="checkbox" className="cl-switch" checked={womenOnly} onChange={(e) => setWomenOnly(e.target.checked)} />
                  </label>
                )}
                <Field label="Note for riders (optional)" htmlFor="note">
                  <TextArea id="note" maxLength={280} placeholder="I wait 3 minutes at each pin. Text if you are running late." value={note} onChange={(e) => setNote(e.target.value)} />
                </Field>
              </>
            )}

            {step === 4 && route && origin && dest && (
              <>
                <dl className="grid gap-px overflow-hidden rounded-2xl bg-porcelain/[0.07]">
                  {[
                    ["Journey", `${origin.label} → ${dest.label}`],
                    ["When", `${relDay(date)}, ${clock(time)}${repeat.length ? ` · ${repeatLabel(repeat)}` : ""}`],
                    ["Route", `${route.label} · ${route.distance_km} km · ${route.duration_min} min`],
                    ["Pickup pins", chosen.map((c) => c.label).join(" · ")],
                    ["Seat and cost share", `1 seat · est. ₹${fare} full route · ${negotiable ? "negotiable" : "fixed"}${womenOnly ? " · Women only" : ""}`],
                    ["On this ride", features.length ? features.map((f) => FEATURE_LABEL[f]).join(" · ") : "Nothing extra"],
                    ["Bike", `${me.vehicle?.make_model}${me.vehicle?.colour ? `, ${me.vehicle.colour}` : ""} · ${me.vehicle?.plate}`],
                  ].map(([k, v]) => (
                    <div key={k} className="grid gap-1 bg-navy-2 px-4 py-3.5 sm:grid-cols-[9rem_1fr] sm:gap-4">
                      <dt className="text-sm text-porcelain/50">{k}</dt>
                      <dd className="text-sm font-semibold">{v}</dd>
                    </div>
                  ))}
                </dl>
                <div className="rounded-2xl border border-porcelain/10 p-4">
                  <p className="font-semibold">Driver declaration</p>
                  <ul className="mt-3 grid gap-2 text-sm leading-relaxed text-porcelain/70">
                    {DECLARATION.map((d) => (
                      <li key={d} className="flex gap-2.5">
                        <span className="mt-2 size-1 shrink-0 rounded-full bg-mauve" />
                        {d}
                      </li>
                    ))}
                  </ul>
                  <label className="mt-4 flex cursor-pointer items-start gap-3 text-sm font-semibold">
                    <input type="checkbox" className="cl-check mt-0.5" checked={agree} onChange={(e) => setAgree(e.target.checked)} />
                    <span>
                      I agree to the declaration, the{" "}
                      <Link href="/legal/terms" target="_blank" className="underline underline-offset-2">
                        terms of use
                      </Link>{" "}
                      and the{" "}
                      <Link href="/legal/ride-terms" target="_blank" className="underline underline-offset-2">
                        ride terms
                      </Link>
                      .
                    </span>
                  </label>
                </div>
              </>
            )}

            {error && (
              <p role="alert" className="text-sm text-bad">
                {error}
              </p>
            )}

            <div className="flex gap-3 pt-2">
              {step > 0 && (
                <Button variant="outline" size="lg" onClick={() => go(step - 1)} aria-label="Back">
                  <ArrowLeft className="size-4" aria-hidden />
                </Button>
              )}
              {step < STEPS.length - 1 ? (
                <Button size="lg" className="flex-1" onClick={nextStep} disabled={step === 1 && !route}>
                  Continue <ArrowRight className="size-4" aria-hidden />
                </Button>
              ) : (
                <Button size="lg" className="flex-1" onClick={publish} disabled={busy}>
                  {busy && <Spinner />} Publish ride
                </Button>
              )}
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

    </div>
  );
}
