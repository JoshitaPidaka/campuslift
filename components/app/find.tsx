"use client";

import { ArrowRight, BadgeCheck, Footprints, Megaphone, Pencil, Search } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { MapView, type MapMarker } from "@/components/map/map-view";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { api, type ApiError } from "@/lib/client/api";
import { clock, isoDate, relDay, repeatLabel } from "@/lib/client/format";
import type { Place, SearchCard } from "@/lib/client/types";
import { cn } from "@/lib/utils";
import { Avatar, Empty, Field, SampleTag, Spinner, TextArea, listMotion } from "./kit";
import { PlaceField, presets } from "./place-field";
import { DayPicker, TimeInput } from "./when";

type Results = { recommended: SearchCard[]; other: SearchCard[] };

function defaults() {
  const now = new Date();
  const late = now.getHours() >= 18;
  const date = isoDate(late ? new Date(Date.now() + 86400000) : now);
  if (late) return { date, start: "07:30", end: "09:30" };
  const m = Math.ceil((now.getHours() * 60 + now.getMinutes()) / 15) * 15;
  const f = (x: number) => `${String(Math.floor(x / 60) % 24).padStart(2, "0")}:${String(x % 60).padStart(2, "0")}`;
  return { date, start: f(m), end: f(Math.min(m + 120, 23 * 60 + 45)) };
}

function RideCard({ c, active, onHover }: { c: SearchCard; active: boolean; onHover: (id: string | null) => void }) {
  const v = c.driver.vehicle;
  return (
    <motion.li variants={listMotion.item} onMouseEnter={() => onHover(c.trip_id)} onMouseLeave={() => onHover(null)}>
      <Link
        href={`/app/ride/${c.trip_id}?date=${c.date}&pin=${c.pickup.id}`}
        className={cn(
          "group block rounded-[1.5rem] border bg-espresso/70 p-5 transition-[border-color,background-color,transform] active:scale-[0.99]",
          active ? "border-mauve/60 bg-espresso" : "border-porcelain/[0.07] hover:border-porcelain/20",
        )}
      >
        <div className="flex items-start gap-3.5">
          <Avatar user={c.driver} />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <p className="font-bold">{c.driver.name}</p>
              {c.driver.is_demo && <SampleTag />}
            </div>
            <p className="mt-0.5 truncate text-sm text-porcelain/55">
              {v ? `${v.make_model}${v.colour ? `, ${v.colour}` : ""}` : "Bike not added"}
            </p>
          </div>
          <div className="text-right">
            <p className="text-[1.6rem] leading-none font-extrabold tabular-nums">₹{c.fare}</p>
            <p className="mt-1 text-xs text-porcelain/45">cost share</p>
          </div>
        </div>
        <div className="mt-4 grid gap-2 border-t border-porcelain/[0.07] pt-4 text-sm sm:grid-cols-[1fr_auto] sm:items-end">
          <div className="min-w-0">
            <p className="text-porcelain/50">Pickup near</p>
            <p className="mt-0.5 truncate font-semibold">
              <span className="text-mauve">{clock(c.pickup.time)}</span> · {c.pickup.label}
            </p>
            <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-porcelain/55">
              <span className="inline-flex items-center gap-1">
                <Footprints className="size-3.5" aria-hidden /> {c.walk_min} min walk
              </span>
              <span>To {c.destination}</span>
              {c.repeat_days.length > 0 && <span>{repeatLabel(c.repeat_days)}</span>}
            </p>
          </div>
          <div className="flex items-center justify-between gap-3 sm:justify-end">
            <span className={cn("inline-flex items-center gap-1 text-xs font-semibold", c.driver.driver_verified ? "text-[#9cc5a9]" : "text-porcelain/45")}>
              {c.driver.driver_verified ? <BadgeCheck className="size-3.5" aria-hidden /> : null}
              Licence verified: {c.driver.driver_verified ? "Yes" : "No"}
            </span>
            <span className="inline-flex h-9 items-center gap-1.5 rounded-full bg-porcelain/[0.08] px-4 font-semibold transition-colors group-hover:bg-mauve group-hover:text-navy">
              Select <ArrowRight className="size-4" aria-hidden />
            </span>
          </div>
        </div>
        {c.women_only && <p className="mt-3 text-xs font-semibold text-mauve">Women riders only</p>}
      </Link>
    </motion.li>
  );
}

export function FindRide() {
  const [d0] = useState(defaults);
  const [origin, setOrigin] = useState<Place | null>(null);
  const [dest, setDest] = useState<Place | null>(null);
  const [date, setDate] = useState(d0.date);
  const [start, setStart] = useState(d0.start);
  const [end, setEnd] = useState(d0.end);
  const [results, setResults] = useState<Results | null>(null);
  const [editing, setEditing] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hover, setHover] = useState<string | null>(null);
  const [reqOpen, setReqOpen] = useState(false);
  const [reqNote, setReqNote] = useState("");
  const [reqBusy, setReqBusy] = useState(false);

  useEffect(() => {
    presets().then((p) => setDest((d) => d ?? p.find((x) => x.campus) ?? null));
  }, []);

  async function search(e?: React.FormEvent) {
    e?.preventDefault();
    if (!origin || !dest) return setError("Choose where you are and where you are going.");
    setError(null);
    setBusy(true);
    try {
      const r = await api<Results>("/search", {
        body: { origin, destination: dest, ride_date: date, window_start: start, window_end: end },
      });
      setResults(r);
      setEditing(false);
    } catch (err) {
      setError((err as ApiError).message);
    } finally {
      setBusy(false);
    }
  }

  async function postRequest() {
    if (!origin || !dest) return;
    setReqBusy(true);
    try {
      await api("/requests", {
        body: { origin, destination: dest, ride_date: date, window_start: start, window_end: end, note: reqNote },
      });
      setReqOpen(false);
      toast.success("Request posted", { description: "Drivers on your way can see it. We will tell you when one offers a ride." });
    } catch (err) {
      toast.error((err as ApiError).message);
    } finally {
      setReqBusy(false);
    }
  }

  const all = results ? [...results.recommended, ...results.other] : [];
  const markers: MapMarker[] = useMemo(() => {
    const m: MapMarker[] = [];
    if (origin) m.push({ id: "me", lat: origin.lat, lng: origin.lng, kind: "me", label: "You" });
    if (dest) m.push({ id: "d", lat: dest.lat, lng: dest.lng, kind: "destination", label: dest.label });
    all.forEach((c) =>
      m.push({ id: c.trip_id, lat: c.pickup.lat, lng: c.pickup.lng, kind: hover === c.trip_id ? "pin-active" : "pin-off", label: c.pickup.label }),
    );
    return m;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [origin, dest, results, hover]);

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,30rem)_1fr] lg:gap-x-10 lg:gap-y-0 lg:grid-rows-[auto_auto_1fr]">
      <header className="lg:col-start-1">
        <p className="text-sm font-semibold text-mauve">Need a ride?</p>
        <h1 className="mt-2 text-[2rem] sm:text-[2.4rem]">Find a seat</h1>
      </header>

      <div className="lg:col-start-2 lg:row-span-3 lg:row-start-1">
        <div className="lg:sticky lg:top-24">
          <MapView
            className="h-56 rounded-[1.25rem] border border-porcelain/[0.07] sm:h-72 lg:h-[calc(100svh-8.5rem)] lg:min-h-[32rem] lg:rounded-[1.75rem]"
            markers={markers}
            fitKey={`${origin?.lat}-${dest?.lat}-${results ? all.length : "x"}`}
            onMarkerClick={(id) => setHover(id)}
            padding={48}
          />
        </div>
      </div>

      <div className="min-w-0 lg:col-start-1 lg:row-start-2">
        <AnimatePresence mode="wait" initial={false}>
          {editing ? (
            <motion.form
              key="form"
              onSubmit={search}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8, transition: { duration: 0.15 } }}
              className="grid gap-6"
              noValidate
            >
              <PlaceField label="From" value={origin} onChange={setOrigin} placeholder="Where you are" />
              <PlaceField label="To" value={dest} onChange={setDest} placeholder="Where you are going" />
              <Field label="Date">
                <DayPicker value={date} onChange={setDate} />
              </Field>
              <Field label="Time window" hint="When you could be at a pickup point.">
                <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
                  <TimeInput id="ws" label="Earliest" value={start} onChange={setStart} />
                  <span className="text-sm text-porcelain/40">to</span>
                  <TimeInput id="we" label="Latest" value={end} onChange={setEnd} />
                </div>
              </Field>
              {error && (
                <p role="alert" className="text-sm text-[#e6a5a0]">
                  {error}
                </p>
              )}
              <Button type="submit" size="lg" disabled={busy}>
                {busy ? <Spinner /> : <Search className="size-4" aria-hidden />} Search rides
              </Button>
            </motion.form>
          ) : (
            <motion.button
              key="summary"
              type="button"
              onClick={() => setEditing(true)}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, transition: { duration: 0.12 } }}
              className="flex w-full items-center gap-4 rounded-[1.25rem] border border-porcelain/10 bg-navy-2 px-5 py-4 text-left transition-colors hover:border-porcelain/25"
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate font-bold">
                  {origin?.label} → {dest?.label}
                </span>
                <span className="text-sm text-porcelain/60">
                  {relDay(date)} · {clock(start)} to {clock(end)}
                </span>
              </span>
              <Pencil className="size-4 shrink-0 text-porcelain/50" aria-label="Edit search" />
            </motion.button>
          )}
        </AnimatePresence>
      </div>

      {results && !editing && (
        <div className="min-w-0 lg:col-start-1 lg:row-start-3">
          {results.recommended.length > 0 && (
            <section className="mt-2">
              <h2 className="text-lg">Recommended for you</h2>
              <p className="mt-1 text-sm text-porcelain/55">In your time window, with a pickup within a short walk.</p>
              <motion.ul variants={listMotion.container} initial="hidden" animate="show" className="mt-4 grid gap-3">
                {results.recommended.map((c) => (
                  <RideCard key={c.trip_id} c={c} active={hover === c.trip_id} onHover={setHover} />
                ))}
              </motion.ul>
            </section>
          )}
          {results.other.length > 0 && (
            <section className="mt-10">
              <h2 className="text-lg">Other rides {relDay(date).toLowerCase()}</h2>
              <p className="mt-1 text-sm text-porcelain/55">Going your way, but a longer walk or outside your window.</p>
              <motion.ul variants={listMotion.container} initial="hidden" animate="show" className="mt-4 grid gap-3">
                {results.other.map((c) => (
                  <RideCard key={c.trip_id} c={c} active={hover === c.trip_id} onHover={setHover} />
                ))}
              </motion.ul>
            </section>
          )}
          {!all.length && (
            <Empty
              title="No rides fit yet"
              body="Nobody has published this journey for that day. Post a request and drivers going your way will see it."
            />
          )}
          <div className="mt-8 flex items-center gap-4 rounded-[1.5rem] bg-navy-2/70 p-5">
            <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-espresso text-mauve">
              <Megaphone className="size-5" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="font-semibold">Can&apos;t find the right one?</p>
              <p className="text-sm text-porcelain/60">Post a ride request on the map for drivers to answer.</p>
            </div>
            <Button size="sm" onClick={() => setReqOpen(true)}>
              Post request
            </Button>
          </div>
        </div>
      )}

      <Dialog open={reqOpen} onOpenChange={setReqOpen}>
        <DialogContent className="max-w-md gap-0 rounded-[1.75rem] border-porcelain/10 bg-espresso p-0">
          <div className="p-6 pb-0">
            <DialogTitle className="text-xl font-bold">Post a ride request</DialogTitle>
            <DialogDescription className="mt-1 text-porcelain/60">Drivers heading this way can offer you their ride.</DialogDescription>
          </div>
          <MapView
            className="mx-6 mt-5 h-44 rounded-2xl"
            markers={[
              ...(origin ? [{ id: "o", lat: origin.lat, lng: origin.lng, kind: "origin" as const }] : []),
              ...(dest ? [{ id: "d", lat: dest.lat, lng: dest.lng, kind: "destination" as const }] : []),
            ]}
            fitKey={reqOpen ? "open" : undefined}
            padding={32}
          />
          <dl className="mx-6 mt-4 grid gap-1 text-sm">
            <div className="flex justify-between gap-4">
              <dt className="text-porcelain/55">From</dt>
              <dd className="truncate font-semibold">{origin?.label}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-porcelain/55">To</dt>
              <dd className="truncate font-semibold">{dest?.label}</dd>
            </div>
            <div className="flex justify-between gap-4">
              <dt className="text-porcelain/55">When</dt>
              <dd className="font-semibold">
                {relDay(date)}, {clock(start)} to {clock(end)}
              </dd>
            </div>
          </dl>
          <div className="p-6">
            <TextArea placeholder="Anything drivers should know (optional)" value={reqNote} onChange={(e) => setReqNote(e.target.value)} maxLength={280} className="min-h-20" />
            <Button size="lg" className="mt-4 w-full" disabled={reqBusy} onClick={postRequest}>
              {reqBusy && <Spinner />} Post request
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
