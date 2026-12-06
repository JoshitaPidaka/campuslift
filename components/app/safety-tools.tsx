"use client";

import { ShieldAlert } from "lucide-react";
import { useAnimate } from "motion/react";
import { useCallback, useRef, useState } from "react";
import { toast } from "sonner";
import { api } from "@/lib/client/api";
import { clock, relDay } from "@/lib/client/format";
import type { Booking } from "@/lib/client/types";
import { cn } from "@/lib/utils";

/** Press and hold for 1.5 s so it can't fire by accident. */
export function SosButton({ bookingId, className }: { bookingId?: string | null; className?: string }) {
  const [scope, animate] = useAnimate();
  const timer = useRef<number | undefined>(undefined);
  const [sent, setSent] = useState(false);

  const fire = useCallback(() => {
    setSent(true);
    const send = (lat?: number, lng?: number) =>
      api<{ alerted: number }>("/safety/sos", { body: { booking_id: bookingId ?? null, lat, lng } })
        .then(() => toast.error("SOS sent", { description: "Our team has your location. Calling 112 now." }))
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
      className={cn(
        "relative flex h-12 w-full touch-none items-center justify-center gap-2 overflow-hidden rounded-full border border-bad/40 font-semibold text-bad select-none",
        className,
      )}
    >
      <span data-fill className="absolute inset-0 origin-left scale-x-0 bg-stop/30" />
      <ShieldAlert className="relative size-4" aria-hidden />
      <span className="relative">{sent ? "SOS sent" : "Hold for SOS"}</span>
    </button>
  );
}


/** Send the ride's details to someone the rider trusts: the phone's share sheet, else the clipboard. */
export function shareTrip(b: Booking) {
  const d = b.trip.driver;
  const bike = d.vehicle ? `${d.vehicle.colour} ${d.vehicle.make_model}, ${d.vehicle.plate}`.trim() : "";
  const text = [
    `I'm taking a CampusLift ride ${relDay(b.ride_date).toLowerCase()}.`,
    `Driver: ${d.name}${bike ? ` (${bike})` : ""}.`,
    `Pickup: ${b.pickup_label} at ${clock(b.pickup_time)}, going to ${b.trip.destination.label}.`,
  ].join(" ");
  if (typeof navigator !== "undefined" && navigator.share) {
    navigator.share({ title: "My CampusLift ride", text }).catch(() => {});
  } else {
    navigator.clipboard.writeText(text).then(
      () => toast.success("Trip details copied", { description: "Paste them into WhatsApp or SMS." }),
      () => toast.error("Couldn't copy. Long-press to select the text instead."),
    );
  }
}
