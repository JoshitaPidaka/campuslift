"use client";

import { ArrowRight, CalendarClock, MapPin, Trash2 } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api, type ApiError } from "@/lib/client/api";
import { clock, isoDate, relDay, repeatLabel } from "@/lib/client/format";
import { useLive } from "@/lib/client/live";
import { useSession } from "@/lib/client/session";
import type { Booking, MyTrip, RideRequest } from "@/lib/client/types";
import { cn } from "@/lib/utils";
import { Avatar, Empty, PageTitle, Segmented, Skeleton, Spinner, StatusPill, listMotion } from "./kit";

type Tab = "upcoming" | "requests" | "history";

function BookingRow({ b }: { b: Booking }) {
  const rider = b.role === "rider";
  const other = rider ? b.trip.driver : b.rider;
  return (
    <motion.li variants={listMotion.item}>
      <Link href={`/app/rides/${b.id}`} className="group flex items-center gap-4 rounded-[1.5rem] border border-porcelain/[0.07] bg-espresso/70 p-4 transition-colors hover:border-porcelain/20 sm:p-5">
        <div className="hidden w-16 shrink-0 text-center sm:block">
          <p className="text-xs font-semibold text-porcelain/50">{relDay(b.ride_date)}</p>
          <p className="mt-0.5 text-lg font-extrabold">{clock(b.pickup_time).replace(" ", " ")}</p>
        </div>
        <Avatar user={other} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold">{rider ? `With ${other.name}` : `${other.name} rides with you`}</p>
          <p className="truncate text-sm text-porcelain/55">
            <span className="sm:hidden">
              {relDay(b.ride_date)} {clock(b.pickup_time)} ·{" "}
            </span>
            {b.pickup_label} → {b.trip.destination.label}
          </p>
        </div>
        <div className="hidden text-right sm:block">
          <StatusPill status={b.status} />
          <p className="mt-1.5 text-sm font-semibold">₹{b.fare}</p>
        </div>
        <ArrowRight className="size-4 shrink-0 text-porcelain/40 transition-transform group-hover:translate-x-1" aria-hidden />
      </Link>
    </motion.li>
  );
}

export function MyRides() {
  const { me } = useSession();
  const [tab, setTab] = useState<Tab>("upcoming");
  const [bookings, setBookings] = useState<Booking[] | null>(null);
  const [trips, setTrips] = useState<MyTrip[] | null>(null);
  const [mine, setMine] = useState<RideRequest[] | null>(null);
  const [open, setOpen] = useState<RideRequest[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(() => {
    api<Booking[]>("/bookings").then(setBookings).catch(() => setBookings([]));
    api<MyTrip[]>("/trips/mine").then(setTrips).catch(() => setTrips([]));
    api<RideRequest[]>("/requests/mine").then(setMine).catch(() => setMine([]));
    api<RideRequest[]>("/requests/open").then(setOpen).catch(() => setOpen([]));
  }, []);
  useEffect(load, [load]);
  useLive((m) => {
    if (m.type === "booking" || m.type === "notification") load();
  }, [load]);

  const today = isoDate(new Date());
  const upcoming = (bookings ?? []).filter((b) => b.ride_date >= today && ["requested", "confirmed", "riding"].includes(b.status));
  const waiting = upcoming.filter((b) => b.role === "driver" && b.status === "requested");
  const history = (bookings ?? []).filter((b) => !upcoming.includes(b));

  async function cancelTrip(t: MyTrip) {
    if (!confirm(`Stop offering ${t.origin.label} to ${t.destination.label}? Riders already booked will be told.`)) return;
    setBusy(t.id);
    try {
      await api(`/trips/${t.id}`, { method: "DELETE" });
      toast.success("Ride removed");
      load();
    } catch (e) {
      toast.error((e as ApiError).message);
    } finally {
      setBusy(null);
    }
  }

  async function cancelRequest(r: RideRequest) {
    setBusy(r.id);
    try {
      await api(`/requests/${r.id}`, { method: "DELETE" });
      load();
    } finally {
      setBusy(null);
    }
  }

  async function offer(r: RideRequest, tripId: string) {
    setBusy(r.id);
    try {
      await api(`/requests/${r.id}/offer?trip_id=${tripId}`, { method: "POST" });
      toast.success(`${r.rider.first} has been told about your ride`);
    } catch (e) {
      toast.error((e as ApiError).message);
    } finally {
      setBusy(null);
    }
  }

  const loading = bookings === null || trips === null;
  const requestCount = waiting.length + (mine?.length ?? 0);

  return (
    <div className="mx-auto max-w-3xl">
      <PageTitle title="My rides" />
      <Segmented
        id="rides-tab"
        value={tab}
        onChange={setTab}
        className="mb-8 max-w-md"
        options={[
          { value: "upcoming", label: "Upcoming" },
          { value: "requests", label: requestCount ? `Requests · ${requestCount}` : "Requests" },
          { value: "history", label: "History" },
        ]}
      />

      {loading ? (
        <div className="grid gap-3">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
      ) : (
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={tab} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, transition: { duration: 0.12 } }} className="grid gap-10">
            {tab === "upcoming" && (
              <>
                <section>
                  <h2 className="mb-4 text-lg">Seats</h2>
                  {upcoming.length ? (
                    <motion.ul variants={listMotion.container} initial="hidden" animate="show" className="grid gap-3">
                      {upcoming.map((b) => (
                        <BookingRow key={b.id} b={b} />
                      ))}
                    </motion.ul>
                  ) : (
                    <Empty title="No upcoming rides" body="Seats you book and riders on your bike show up here." action={{ href: "/app/find", label: "Find a ride" }} />
                  )}
                </section>
                {!!trips?.length && (
                  <section>
                    <h2 className="mb-4 text-lg">Rides you offer</h2>
                    <motion.ul variants={listMotion.container} initial="hidden" animate="show" className="grid gap-3">
                      {trips.map((t) => (
                        <motion.li key={t.id} variants={listMotion.item} className="flex items-center gap-4 rounded-[1.5rem] border border-porcelain/[0.07] bg-navy-2/60 p-4 sm:p-5">
                          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-espresso text-mauve">
                            <CalendarClock className="size-5" aria-hidden />
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-semibold">
                              {t.origin.label} → {t.destination.label}
                            </p>
                            <p className="truncate text-sm text-porcelain/55">
                              {clock(t.depart_time)} · {repeatLabel(t.repeat_days)} · {t.pins.length} pins · ₹{t.fare}
                              {t.next_date ? ` · next ${relDay(t.next_date).toLowerCase()}` : " · no upcoming day"}
                            </p>
                          </div>
                          <Button size="icon-sm" variant="ghost" aria-label="Stop offering this ride" disabled={busy === t.id} onClick={() => cancelTrip(t)}>
                            {busy === t.id ? <Spinner /> : <Trash2 className="size-4" aria-hidden />}
                          </Button>
                        </motion.li>
                      ))}
                    </motion.ul>
                  </section>
                )}
              </>
            )}

            {tab === "requests" && (
              <>
                {waiting.length > 0 && (
                  <section>
                    <h2 className="mb-4 text-lg">Asking for your seat</h2>
                    <motion.ul variants={listMotion.container} initial="hidden" animate="show" className="grid gap-3">
                      {waiting.map((b) => (
                        <BookingRow key={b.id} b={b} />
                      ))}
                    </motion.ul>
                  </section>
                )}
                <section>
                  <h2 className="mb-1 text-lg">Your ride requests</h2>
                  <p className="mb-4 text-sm text-porcelain/55">Posted when no ride fit. Drivers can offer theirs.</p>
                  {mine?.length ? (
                    <ul className="grid gap-3">
                      {mine.map((r) => (
                        <li key={r.id} className="flex items-center gap-4 rounded-[1.5rem] border border-porcelain/[0.07] bg-navy-2/60 p-4 sm:p-5">
                          <MapPin className="size-5 shrink-0 text-mauve" aria-hidden />
                          <div className="min-w-0 flex-1">
                            <p className="truncate font-semibold">
                              {r.origin.label} → {r.destination.label}
                            </p>
                            <p className="text-sm text-porcelain/55">
                              {relDay(r.ride_date)}, {clock(r.window_start)} to {clock(r.window_end)} · {r.status === "matched" ? "Booked" : "Open"}
                            </p>
                          </div>
                          {r.status === "open" && (
                            <Button size="sm" variant="ghost" disabled={busy === r.id} onClick={() => cancelRequest(r)}>
                              Withdraw
                            </Button>
                          )}
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-porcelain/45">None right now.</p>
                  )}
                </section>
                {(me?.driver_status === "verified" || !!trips?.length) && (
                  <section>
                    <h2 className="mb-1 text-lg">Riders looking for a ride</h2>
                    <p className="mb-4 text-sm text-porcelain/55">Offer one of your published rides that runs that day.</p>
                    {open?.length ? (
                      <ul className="grid gap-3">
                        {open.map((r) => {
                          const fits = (trips ?? []).filter((t) => t.ride_date <= r.ride_date);
                          return (
                            <li key={r.id} className="grid gap-3 rounded-[1.5rem] border border-porcelain/[0.07] bg-espresso/60 p-4 sm:p-5">
                              <div className="flex items-center gap-3.5">
                                <Avatar user={r.rider} size={40} />
                                <div className="min-w-0 flex-1">
                                  <p className="truncate font-semibold">{r.rider.name}</p>
                                  <p className="truncate text-sm text-porcelain/55">
                                    {r.origin.label} → {r.destination.label} · {relDay(r.ride_date)}, {clock(r.window_start)}–{clock(r.window_end)}
                                  </p>
                                </div>
                              </div>
                              {r.note && <p className="text-sm text-porcelain/70">“{r.note}”</p>}
                              {fits.length ? (
                                <div className="flex flex-wrap gap-2">
                                  {fits.map((t) => (
                                    <Button key={t.id} size="sm" variant="outline" disabled={busy === r.id} onClick={() => offer(r, t.id)}>
                                      Offer {clock(t.depart_time)} from {t.origin.label}
                                    </Button>
                                  ))}
                                </div>
                              ) : (
                                <Link href="/app/offer" className="text-sm font-semibold text-mauve hover:text-porcelain">
                                  Publish a ride for this day →
                                </Link>
                              )}
                            </li>
                          );
                        })}
                      </ul>
                    ) : (
                      <p className="text-sm text-porcelain/45">No open requests.</p>
                    )}
                  </section>
                )}
              </>
            )}

            {tab === "history" && (
              <section>
                {history.length ? (
                  <motion.ul variants={listMotion.container} initial="hidden" animate="show" className={cn("grid gap-3")}>
                    {history.map((b) => (
                      <BookingRow key={b.id} b={b} />
                    ))}
                  </motion.ul>
                ) : (
                  <Empty title="Nothing here yet" body="Finished and cancelled rides are kept here." />
                )}
              </section>
            )}
          </motion.div>
        </AnimatePresence>
      )}
    </div>
  );
}
