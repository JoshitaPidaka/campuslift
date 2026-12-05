"use client";

import { ArrowRight, BadgeCheck, CalendarClock, ShieldCheck } from "lucide-react";
import { motion } from "motion/react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import { api, type ApiError } from "@/lib/client/api";
import { clock, greeting, longDate, relDay } from "@/lib/client/format";
import { useLive } from "@/lib/client/live";
import { useSession } from "@/lib/client/session";
import type { Booking, Summary } from "@/lib/client/types";
import { cn } from "@/lib/utils";
import { Avatar, Panel, Skeleton, Spinner, StatusPill, listMotion } from "./kit";

/** One sentence about where the person's day stands: no rides, seat requested, confirmed or on the way. */
function rideLine(s: Summary): { status: "none" | Booking["status"] | "driving"; text: string; href?: string } {
  const b = s.rider_booking;
  if (b) {
    const who = b.trip.driver.first;
    const when = `${clock(b.pickup_time)} ${relDay(b.ride_date).toLowerCase()}`;
    if (b.status === "requested") return { status: "requested", text: `Seat requested for ${when}. Waiting for ${who} to confirm.`, href: `/app/rides/${b.id}` };
    if (b.status === "confirmed") return { status: "confirmed", text: `Ride confirmed. ${who} picks you up at ${b.pickup_label}, ${when}.`, href: `/app/rides/${b.id}` };
    if (b.status === "riding") return { status: "riding", text: `You're on the way to ${b.trip.destination.label}.`, href: `/app/rides/${b.id}` };
  }
  if (s.driver_waiting.length) {
    const n = s.driver_waiting.length;
    return { status: "requested", text: `${n} rider${n > 1 ? "s" : ""} asked for your seat. Reply soon so they can plan.`, href: "/app/rides" };
  }
  const c = s.driver_confirmed[0];
  if (c) return { status: c.status, text: `${c.rider.first} rides with you from ${c.pickup_label} at ${clock(c.pickup_time)} ${relDay(c.ride_date).toLowerCase()}.`, href: `/app/rides/${c.id}` };
  if (s.driver_next) {
    const t = s.driver_next;
    return { status: "driving", text: `Your ride leaves ${t.trip.origin.label} at ${clock(t.depart_time)} ${relDay(t.date).toLowerCase()}. No riders yet.`, href: "/app/rides" };
  }
  return { status: "none", text: "No rides planned yet. Find a seat or offer the one on your bike." };
}

function DayCard({ summary, name, compact }: { summary: Summary | null; name: string; compact?: boolean }) {
  const now = summary ? new Date(summary.now) : new Date();
  const line = summary ? rideLine(summary) : null;
  return (
    <div className={cn("relative overflow-hidden", compact ? "" : "rounded-[1.75rem] border border-porcelain/[0.07] bg-espresso p-6 shadow-plate sm:p-8")}>
      {!compact && (
        <div aria-hidden className="pointer-events-none absolute -top-24 -right-16 size-72 rounded-full bg-mauve/[0.13] blur-3xl" />
      )}
      <p className="relative text-sm font-semibold text-porcelain/60">
        <span className="text-porcelain">{now.toLocaleDateString("en-IN", { weekday: "long" })}</span> · {longDate(now)}
      </p>
      <h1 className={cn("relative mt-3", compact ? "text-[1.9rem]" : "text-[2.2rem] sm:text-[3rem]")}>
        {greeting(now)}, {name}.
      </h1>
      <div className="relative mt-5 flex flex-wrap items-center gap-3">
        {!line ? (
          <Skeleton className="h-6 w-80" />
        ) : (
          <>
            {line.status !== "none" && line.status !== "driving" && <StatusPill status={line.status} />}
            {line.status === "driving" && (
              <span className="inline-flex h-7 items-center gap-1.5 rounded-full bg-smoky/20 px-3 text-xs font-bold text-[#b9c6dc]">
                <CalendarClock className="size-3.5" aria-hidden /> Ride published
              </span>
            )}
            <p className="max-w-[36rem] text-[1.05rem] leading-relaxed text-porcelain/80">{line.text}</p>
          </>
        )}
      </div>
      {line?.href && !compact && (
        <Link href={line.href} className="relative mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-mauve hover:text-porcelain">
          Open ride <ArrowRight className="size-4" aria-hidden />
        </Link>
      )}
    </div>
  );
}

function WaitingRequest({ b, onDone }: { b: Booking; onDone: () => void }) {
  const [busy, setBusy] = useState<"accept" | "decline" | null>(null);
  async function act(kind: "accept" | "decline") {
    setBusy(kind);
    try {
      await api(`/bookings/${b.id}/${kind}`, { method: "POST" });
      toast.success(kind === "accept" ? `${b.rider.first} is confirmed` : "Request declined");
      onDone();
    } catch (e) {
      toast.error((e as ApiError).message);
    } finally {
      setBusy(null);
    }
  }
  return (
    <motion.li variants={listMotion.item} className="flex flex-wrap items-center gap-4 rounded-2xl bg-navy-2/70 p-4">
      <Avatar user={b.rider} />
      <div className="min-w-0 flex-1">
        <p className="font-semibold">
          {b.rider.name}{" "}
          {b.rider.student_verified && <BadgeCheck className="inline size-4 text-[#9cc5a9]" aria-label="Student verified" />}
        </p>
        <p className="text-sm text-porcelain/60">
          {b.pickup_label} · {clock(b.pickup_time)} {relDay(b.ride_date).toLowerCase()} · ₹{b.fare}
        </p>
      </div>
      <div className="flex gap-2">
        <Button size="sm" variant="outline" disabled={!!busy} onClick={() => act("decline")}>
          {busy === "decline" && <Spinner />} Decline
        </Button>
        <Button size="sm" disabled={!!busy} onClick={() => act("accept")}>
          {busy === "accept" && <Spinner />} Accept
        </Button>
      </div>
    </motion.li>
  );
}

export function HomeScreen() {
  const { me } = useSession();
  const params = useSearchParams();
  const router = useRouter();
  const intent = params.get("intent");
  const [summary, setSummary] = useState<Summary | null>(null);
  const [welcome, setWelcome] = useState(params.get("welcome") === "1");

  const refresh = useCallback(() => {
    api<Summary>("/me/summary").then(setSummary).catch(() => {});
  }, []);
  useEffect(refresh, [refresh]);
  useLive((m) => {
    if (m.type === "booking" || m.type === "notification") refresh();
  }, [refresh]);

  const closeWelcome = () => {
    setWelcome(false);
    router.replace("/app", { scroll: false });
  };

  if (!me) return null;
  const driverReady = me.driver_status === "verified" && !!me.vehicle;
  const actions = [
    {
      key: "rider",
      href: "/app/find",
      eyebrow: "Need a ride?",
      title: "Find a seat",
      body: "Rides from students already heading your way, with a pickup a short walk from you.",
      image: "/media/ride-b/0010.webp",
      plate: "bg-smoky",
    },
    {
      key: "driver",
      href: driverReady ? "/app/offer" : "/app/verify?next=/app/offer",
      eyebrow: "Going anyway?",
      title: "Offer a ride",
      body: driverReady
        ? "Publish your route, choose pickup pins, and share the fuel cost for one seat."
        : "Verify your licence and RC with DigiLocker first. It takes about a minute.",
      image: "/media/stills/phone-routes.webp",
      plate: "bg-mauve",
    },
  ];
  if (intent === "driver") actions.reverse();

  return (
    <div className="grid gap-10">
      <DayCard summary={summary} name={me.first} />

      <motion.div variants={listMotion.container} initial="hidden" animate="show" className="grid gap-4 sm:grid-cols-2">
        {actions.map((a) => (
          <motion.div key={a.key} variants={listMotion.item}>
            <Link
              href={a.href}
              className="group relative flex h-full min-h-[17rem] flex-col justify-end overflow-hidden rounded-[1.75rem] border border-porcelain/[0.07] bg-espresso p-6 shadow-plate"
            >
              <Image
                src={a.image}
                alt=""
                fill
                sizes="(min-width: 640px) 50vw, 100vw"
                className="object-cover opacity-55 transition-[transform,opacity] duration-700 ease-out group-hover:scale-[1.04] group-hover:opacity-70"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-espresso via-espresso/75 to-espresso/10" />
              <div className="relative">
                <span className={cn("inline-flex h-7 items-center rounded-full px-3 text-xs font-bold text-navy", a.plate)}>{a.eyebrow}</span>
                <h2 className="mt-3 text-[1.8rem]">{a.title}</h2>
                <p className="mt-2 max-w-[24rem] text-sm leading-relaxed text-porcelain/75">{a.body}</p>
                <span className="mt-5 inline-flex h-10 items-center gap-2 rounded-full bg-porcelain/[0.1] px-4 text-sm font-semibold transition-colors group-hover:bg-porcelain group-hover:text-navy">
                  {a.key === "driver" && !driverReady ? "Verify now" : "Start"} <ArrowRight className="size-4" aria-hidden />
                </span>
              </div>
            </Link>
          </motion.div>
        ))}
      </motion.div>

      {summary && summary.driver_waiting.length > 0 && (
        <Panel>
          <h2 className="text-xl">Asking for your seat</h2>
          <p className="mt-1 text-sm text-porcelain/60">Accepting one rider declines the others for that day.</p>
          <motion.ul variants={listMotion.container} initial="hidden" animate="show" className="mt-5 grid gap-3">
            {summary.driver_waiting.map((b) => (
              <WaitingRequest key={b.id} b={b} onDone={refresh} />
            ))}
          </motion.ul>
        </Panel>
      )}

      {me.driver_status !== "verified" && (
        <Link href="/app/verify" className="group flex items-center gap-4 rounded-[1.5rem] border border-porcelain/[0.07] bg-navy-2/60 p-5 transition-colors hover:bg-navy-2">
          <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-espresso text-mauve">
            <ShieldCheck className="size-5" aria-hidden />
          </span>
          <span className="flex-1">
            <span className="block font-semibold">Verify your documents</span>
            <span className="block text-sm text-porcelain/60">
              Drivers verify their licence and RC with DigiLocker. Riders can add a college ID for the verified badge.
            </span>
          </span>
          <ArrowRight className="size-5 text-porcelain/50 transition-transform group-hover:translate-x-1" aria-hidden />
        </Link>
      )}

      <Dialog open={welcome} onOpenChange={(o) => !o && closeWelcome()}>
        <DialogContent className="max-w-[26rem] gap-0 rounded-[1.75rem] border-porcelain/10 bg-espresso p-7 sm:p-8">
          <DialogTitle className="sr-only">Welcome</DialogTitle>
          <DialogDescription className="sr-only">Today at a glance</DialogDescription>
          <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0, transition: { delay: 0.08 } }}>
            <DayCard summary={summary} name={me.first} compact />
          </motion.div>
          <div className="mt-7 grid gap-2">
            {intent === "driver" ? (
              <Button size="lg" onClick={() => router.push(driverReady ? "/app/offer" : "/app/verify?next=/app/offer")}>
                {driverReady ? "Offer a ride" : "Verify to offer rides"} <ArrowRight className="size-4" aria-hidden />
              </Button>
            ) : (
              <Button size="lg" onClick={() => router.push("/app/find")}>
                Find a ride <ArrowRight className="size-4" aria-hidden />
              </Button>
            )}
            <Button size="lg" variant="ghost" onClick={closeWelcome}>
              Go to home
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
