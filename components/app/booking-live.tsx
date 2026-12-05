"use client";

import { ArrowLeft, Phone, Share2, ShieldAlert, Star } from "lucide-react";
import { AnimatePresence, motion, useAnimate } from "motion/react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast } from "sonner";
import { MapView, type MapMarker } from "@/components/map/map-view";
import { Button } from "@/components/ui/button";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { api, type ApiError } from "@/lib/client/api";
import { clock, relDay } from "@/lib/client/format";
import { sendLive, useLive, useLiveFast } from "@/lib/client/live";
import type { Booking, LiveLocation, LngLat } from "@/lib/client/types";
import { cn } from "@/lib/utils";
import { Avatar, Empty, Panel, SampleTag, Skeleton, Spinner, StatusPill } from "./kit";

const STEPS = [
  { key: "requested", label: "Requested" },
  { key: "confirmed", label: "Confirmed" },
  { key: "riding", label: "On the way" },
  { key: "completed", label: "Checked out" },
] as const;

function Progress({ status }: { status: Booking["status"] }) {
  const idx = STEPS.findIndex((s) => s.key === status);
  if (idx < 0) return null;
  return (
    <ol className="grid grid-cols-4 gap-2" aria-label="Ride progress">
      {STEPS.map((s, i) => (
        <li key={s.key} className="grid gap-2">
          <span className="h-1 overflow-hidden rounded-full bg-porcelain/10">
            <motion.span className="block h-full bg-mauve" initial={false} animate={{ width: i <= idx ? "100%" : "0%" }} transition={{ duration: 0.5, delay: i * 0.08 }} />
          </span>
          <span className={cn("text-xs font-semibold", i <= idx ? "text-porcelain" : "text-porcelain/40")} aria-current={i === idx ? "step" : undefined}>
            {s.label}
          </span>
        </li>
      ))}
    </ol>
  );
}

/** Press and hold for 1.5 s so it can't fire by accident. */
function SosButton({ bookingId }: { bookingId: string }) {
  const [scope, animate] = useAnimate();
  const timer = useRef<number | undefined>(undefined);
  const [sent, setSent] = useState(false);

  const fire = useCallback(() => {
    setSent(true);
    const send = (lat?: number, lng?: number) =>
      api<{ alerted: number }>("/safety/sos", { body: { booking_id: bookingId, lat, lng } })
        .then((r) => toast.error("SOS sent", { description: `${r.alerted} campus contact${r.alerted === 1 ? "" : "s"} alerted. Calling 112 now.` }))
        .catch(() => toast.error("Could not reach CampusLift. Calling 112."))
        .finally(() => {
          location.href = "tel:112";
        });
    if (!navigator.geolocation) return void send();
    navigator.geolocation.getCurrentPosition(
      (p) => send(p.coords.latitude, p.coords.longitude),
      () => send(),
      { timeout: 4000 },
    );
  }, [bookingId]);

  const start = () => {
    if (sent) return;
    animate(scope.current.querySelector("[data-fill]"), { scaleX: 1 }, { duration: 1.5, ease: "linear" });
    timer.current = window.setTimeout(fire, 1500);
  };
  const cancel = () => {
    window.clearTimeout(timer.current);
    if (!sent) animate(scope.current.querySelector("[data-fill]"), { scaleX: 0 }, { duration: 0.25 });
  };

  return (
    <button
      ref={scope}
      type="button"
      onPointerDown={start}
      onPointerUp={cancel}
      onPointerLeave={cancel}
      onKeyDown={(e) => (e.key === " " || e.key === "Enter") && !e.repeat && start()}
      onKeyUp={cancel}
      onContextMenu={(e) => e.preventDefault()}
      className="relative flex h-12 w-full touch-none items-center justify-center gap-2 overflow-hidden rounded-full border border-[#e6a5a0]/40 font-semibold text-[#f0c2be] select-none"
    >
      <span data-fill className="absolute inset-0 origin-left scale-x-0 bg-[#c5534a]/45" />
      <ShieldAlert className="relative size-4" aria-hidden />
      <span className="relative">{sent ? "SOS sent" : "Hold for SOS"}</span>
    </button>
  );
}

function Stars({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <div className="flex gap-1" role="radiogroup" aria-label="Rating">
      {[1, 2, 3, 4, 5].map((n) => (
        <motion.button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n} star${n > 1 ? "s" : ""}`} whileTap={{ scale: 0.85 }} onClick={() => onChange(n)} className="p-1">
          <Star className={cn("size-8 transition-colors", n <= value ? "fill-mauve text-mauve" : "text-porcelain/25")} />
        </motion.button>
      ))}
    </div>
  );
}

export function BookingLive() {
  const { id } = useParams<{ id: string }>();
  const [b, setB] = useState<Booking | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [live, setLive] = useState<LiveLocation | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [otp, setOtp] = useState("");
  const [otpErr, setOtpErr] = useState<string | null>(null);
  const [sharing, setSharing] = useState(false);
  const watch = useRef<number | null>(null);

  const load = useCallback(() => {
    api<Booking>(`/bookings/${id}`)
      .then((x) => {
        setB(x);
        if (x.live) setLive(x.live);
      })
      .catch((e) => setErr((e as ApiError).message));
  }, [id]);
  useEffect(load, [load]);

  useLiveFast(!!b && ["requested", "confirmed", "riding"].includes(b.status));
  useLive(
    (m) => {
      if (m.type === "booking" && m.booking_id === id) load();
      if (m.type === "location" && m.booking_id === id) setLive(m);
    },
    [id, load],
  );

  // Driver's phone shares its position while the ride is active
  useEffect(() => {
    if (!sharing || !b) return;
    watch.current = navigator.geolocation.watchPosition(
      (p) => sendLive({ type: "location", booking_id: b.id, lat: p.coords.latitude, lng: p.coords.longitude }),
      () => {
        toast.error("Location is blocked. Allow it in the browser to share your position.");
        setSharing(false);
      },
      { enableHighAccuracy: true, maximumAge: 3000 },
    );
    return () => {
      if (watch.current !== null) navigator.geolocation.clearWatch(watch.current);
    };
  }, [sharing, b]);

  async function act(path: string, body?: unknown, okMsg?: string) {
    setBusy(path);
    try {
      const x = await api<Booking>(`/bookings/${id}/${path}`, { method: "POST", body });
      setB((prev) => ({ ...prev, ...x }));
      if (okMsg) toast.success(okMsg);
      load();
      return true;
    } catch (e) {
      toast.error((e as ApiError).message);
      return false;
    } finally {
      setBusy(null);
    }
  }

  const markers: MapMarker[] = useMemo(() => {
    if (!b) return [];
    const m: MapMarker[] = [{ id: "d", lat: b.trip.destination.lat, lng: b.trip.destination.lng, kind: "destination", label: b.trip.destination.label }];
    if (b.pin) m.push({ id: "pin", lat: b.pin.lat, lng: b.pin.lng, kind: "pin-active", index: b.pin.idx, label: b.pickup_label });
    if (live && (b.status === "confirmed" || b.status === "riding")) m.push({ id: "live", lat: live.lat, lng: live.lng, kind: "live", label: `${b.trip.driver.first} now` });
    return m;
  }, [b, live]);

  if (err) return <Empty title="Ride not found" body={err} action={{ href: "/app/rides", label: "My rides" }} />;
  if (!b)
    return (
      <div className="grid gap-4">
        <Skeleton className="h-10 w-72" />
        <Skeleton className="h-80" />
      </div>
    );

  const rider = b.role === "rider";
  const other = rider ? b.trip.driver : b.rider;
  const phone = rider ? b.driver_phone : b.rider_phone;
  const active = b.status === "confirmed" || b.status === "riding";
  const demo = b.trip.driver.is_demo;

  return (
    <div className="grid gap-6 lg:grid-cols-[minmax(0,28rem)_1fr] lg:gap-x-10 lg:gap-y-0 lg:grid-rows-[auto_1fr]">
      <div className="lg:col-start-1">
        <Link href="/app/rides" className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-porcelain/60 hover:text-porcelain">
          <ArrowLeft className="size-4" aria-hidden /> My rides
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <StatusPill status={b.status} />
          {demo && <SampleTag />}
        </div>
        <h1 className="mt-3 text-[1.9rem] sm:text-[2.2rem]">{rider ? (
            <>
              Ride to <span className="inline-block">{b.trip.destination.label}</span>
            </>
          ) : (
            `${b.rider.first} rides with you`
          )}</h1>
        <p className="mt-2 text-porcelain/65">
          {relDay(b.ride_date)} · pickup {clock(b.pickup_time)} at {b.pickup_label}
        </p>
        <div className="mt-6">
          <Progress status={b.status} />
        </div>
      </div>

      <div className="lg:col-start-2 lg:row-span-2 lg:row-start-1">
        <div className="relative lg:sticky lg:top-24">
          <MapView
            className="h-64 rounded-[1.25rem] border border-porcelain/[0.07] sm:h-80 lg:h-[calc(100svh-8.5rem)] lg:min-h-[32rem] lg:rounded-[1.75rem]"
            routes={b.trip.route ? [{ id: "r", coords: b.trip.route as LngLat[], active: true }] : []}
            markers={markers}
            fitKey={b.id}
            padding={48}
          />
          <AnimatePresence>
            {live && active && (
              <motion.div
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                className="absolute top-3 left-3 rounded-2xl bg-navy/90 px-4 py-2.5 shadow-plate backdrop-blur"
              >
                <p className="flex items-center gap-2 text-xs font-semibold text-porcelain/60">
                  <span className="size-1.5 animate-pulse rounded-full bg-mauve" /> Live
                </p>
                <p className="text-sm font-bold">
                  {live.phase === "to_pickup" ? `${b.trip.driver.first} reaches the pickup` : "Reaching destination"}
                  {live.eta_min !== undefined && ` in ${live.eta_min} min`}
                </p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <div className="min-w-0 lg:col-start-1 lg:row-start-2">
        <div className="mt-2 grid gap-5 lg:mt-8">
          <Panel className="flex items-center gap-3.5">
            <Avatar user={other} size={48} />
            <div className="min-w-0 flex-1">
              <p className="font-bold">{other.name}</p>
              <p className="truncate text-sm text-porcelain/55">
                {rider ? (b.trip.driver.vehicle ? `${b.trip.driver.vehicle.make_model} · ${b.trip.driver.vehicle.plate}` : "Driver") : other.programme || "Rider"}
              </p>
            </div>
            {phone ? (
              <Button asChild size="sm" variant="outline">
                <a href={`tel:${phone}`}>
                  <Phone className="size-4" aria-hidden /> Call
                </a>
              </Button>
            ) : (
              <p className="text-lg font-extrabold">₹{b.fare}</p>
            )}
          </Panel>

          <AnimatePresence mode="wait">
            <motion.div key={b.status} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6, transition: { duration: 0.12 } }} className="grid gap-4">
              {/* ---------- rider ---------- */}
              {rider && b.status === "requested" && (
                <Panel>
                  <p className="font-semibold">Waiting for {b.trip.driver.first} to confirm</p>
                  <p className="mt-1 text-sm leading-relaxed text-porcelain/60">You will get a notification the moment they reply. Most drivers answer within the hour.</p>
                </Panel>
              )}
              {rider && b.status === "confirmed" && b.otp && (
                <Panel className="text-center">
                  <p className="text-sm font-semibold text-porcelain/60">Your pickup code</p>
                  <p className="mt-3 flex justify-center gap-2.5" aria-label={`Pickup code ${b.otp.split("").join(" ")}`}>
                    {b.otp.split("").map((d, i) => (
                      <motion.span
                        key={i}
                        initial={{ rotateX: 90, opacity: 0 }}
                        animate={{ rotateX: 0, opacity: 1, transition: { delay: 0.1 + i * 0.08, type: "spring", stiffness: 300, damping: 22 } }}
                        className="grid h-16 w-13 place-items-center rounded-2xl bg-porcelain text-[2rem] font-extrabold text-navy"
                      >
                        {d}
                      </motion.span>
                    ))}
                  </p>
                  <p className="mx-auto mt-4 max-w-xs text-sm leading-relaxed text-porcelain/65">
                    Read it to {b.trip.driver.first} only when you are with them at {b.pickup_label}. The ride starts when they enter it.
                  </p>
                  {demo && (
                    <Button className="mt-5" variant="secondary" disabled={!!busy} onClick={() => act("start", { otp: b.otp }, "Ride started")}>
                      {busy === "start" && <Spinner />} Sample ride: hand the code to the driver
                    </Button>
                  )}
                </Panel>
              )}
              {b.status === "riding" && (
                <Panel>
                  <p className="font-semibold">{rider ? "Enjoy the ride. Helmet on." : `${b.rider.first} is on board`}</p>
                  <p className="mt-1 text-sm leading-relaxed text-porcelain/60">
                    {rider ? `Check out when you reach ${b.trip.destination.label}, then pay ₹${b.fare} by UPI or cash.` : `Check out at the drop. ${b.rider.first} pays ₹${b.fare} by UPI or cash.`}
                  </p>
                  <div className="mt-4 flex gap-2">
                    <Button className="flex-1" disabled={!!busy} onClick={() => act("complete", undefined, "Checked out")}>
                      {busy === "complete" && <Spinner />} Check out
                    </Button>
                    {rider && (
                      <Button
                        variant="outline"
                        aria-label="Share trip"
                        onClick={() => {
                          const text = `I'm riding with ${b.trip.driver.name} (${b.trip.driver.vehicle?.plate ?? ""}) to ${b.trip.destination.label}. Picked up at ${b.pickup_label}, ${clock(b.pickup_time)}.`;
                          if (navigator.share) navigator.share({ title: "My CampusLift ride", text }).catch(() => {});
                          else navigator.clipboard.writeText(text).then(() => toast.success("Trip details copied"));
                        }}
                      >
                        <Share2 className="size-4" aria-hidden />
                      </Button>
                    )}
                  </div>
                </Panel>
              )}
              {rider && b.status === "completed" && (
                <Panel className="text-center">
                  <p className="text-lg font-bold">You made it.</p>
                  <p className="mt-1 text-sm text-porcelain/60">Pay ₹{b.fare} to {b.trip.driver.first} by UPI or cash if you haven&apos;t.</p>
                  <div className="mt-5 flex justify-center">
                    <Stars value={b.rating ?? 0} onChange={(n) => act("rate", { rating: n }, "Thanks for rating")} />
                  </div>
                  <p className="mt-2 text-xs text-porcelain/45">{b.rating ? "Rated. You can change it." : "How was the ride?"}</p>
                </Panel>
              )}

              {/* ---------- driver ---------- */}
              {!rider && b.status === "requested" && (
                <Panel>
                  <p className="font-semibold">{b.rider.first} asked for your seat</p>
                  {b.message && <p className="mt-2 rounded-xl bg-navy-2/70 px-3 py-2 text-sm text-porcelain/75">“{b.message}”</p>}
                  <p className="mt-2 text-sm text-porcelain/60">Accepting declines any other requests for this day.</p>
                  <div className="mt-4 flex gap-2">
                    <Button variant="outline" className="flex-1" disabled={!!busy} onClick={() => act("decline", undefined, "Declined")}>
                      Decline
                    </Button>
                    <Button className="flex-1" disabled={!!busy} onClick={() => act("accept", undefined, `${b.rider.first} is confirmed`)}>
                      {busy === "accept" && <Spinner />} Accept
                    </Button>
                  </div>
                </Panel>
              )}
              {!rider && b.status === "confirmed" && (
                <Panel>
                  <p className="font-semibold">Start the ride at pickup</p>
                  <p className="mt-1 text-sm text-porcelain/60">Ask {b.rider.first} for their 4-digit code and enter it here.</p>
                  <InputOTP
                    maxLength={4}
                    value={otp}
                    onChange={(v) => {
                      setOtp(v.replace(/\D/g, ""));
                      setOtpErr(null);
                    }}
                    onComplete={async (v: string) => {
                      const ok = await act("start", { otp: v }, "Ride started");
                      if (!ok) {
                        setOtp("");
                        setOtpErr("That code didn't match.");
                      }
                    }}
                    inputMode="numeric"
                    containerClassName="mt-4"
                    aria-label="Rider's pickup code"
                  >
                    <InputOTPGroup className="gap-2.5">
                      {[0, 1, 2, 3].map((i) => (
                        <InputOTPSlot key={i} index={i} className="h-14 w-13 rounded-xl border border-porcelain/10 bg-navy-2 text-xl font-bold first:rounded-xl last:rounded-xl data-[active=true]:border-smoky" />
                      ))}
                    </InputOTPGroup>
                  </InputOTP>
                  {otpErr && <p className="mt-2 text-sm text-[#e6a5a0]">{otpErr}</p>}
                </Panel>
              )}
              {!rider && active && (
                <label className="flex cursor-pointer items-center justify-between gap-4 rounded-[1.5rem] bg-navy-2/60 p-5">
                  <span>
                    <span className="block font-semibold">Share my live location</span>
                    <span className="text-sm text-porcelain/55">{b.rider.first} sees you approach on the map.</span>
                  </span>
                  <input type="checkbox" className="cl-switch" checked={sharing} onChange={(e) => {
                      if (e.target.checked && !navigator.geolocation) return void toast.error("This browser can't share location.");
                      setSharing(e.target.checked);
                    }} />
                </label>
              )}
              {!rider && b.status === "completed" && (
                <Panel>
                  <p className="font-semibold">Ride checked out</p>
                  <p className="mt-1 text-sm text-porcelain/60">Collect ₹{b.fare} from {b.rider.first} by UPI or cash.</p>
                </Panel>
              )}

              {(b.status === "declined" || b.status === "cancelled") && (
                <Empty
                  title={b.status === "declined" ? "This request was declined" : "This ride was cancelled"}
                  body={rider ? "There may be another ride going your way." : undefined}
                  action={rider ? { href: "/app/find", label: "Search again" } : undefined}
                />
              )}

              {active && <SosButton bookingId={b.id} />}
              {(b.status === "requested" || b.status === "confirmed") && (
                <button
                  type="button"
                  disabled={!!busy}
                  onClick={() => confirm("Cancel this ride?") && act("cancel", undefined, "Cancelled")}
                  className="justify-self-center text-sm font-semibold text-porcelain/50 underline-offset-4 hover:text-porcelain hover:underline"
                >
                  Cancel ride
                </button>
              )}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
