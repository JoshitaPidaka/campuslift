"use client";

import { useMemo } from "react";
import { DAY_SHORT, isoDate } from "@/lib/client/format";
import { cn } from "@/lib/utils";

/** The next two weeks as tappable days: Today, Tomorrow, then "Mon 8". */
export function DayPicker({ value, onChange, days = 14 }: { value: string; onChange: (iso: string) => void; days?: number }) {
  const list = useMemo(() => {
    const out: { iso: string; top: string; bottom: string }[] = [];
    for (let i = 0; i < days; i++) {
      const d = new Date();
      d.setDate(d.getDate() + i);
      out.push({
        iso: isoDate(d),
        top: i === 0 ? "Today" : i === 1 ? "Tmrw" : DAY_SHORT[(d.getDay() + 6) % 7],
        bottom: String(d.getDate()),
      });
    }
    return out;
  }, [days]);
  return (
    <div className="-mx-1 flex snap-x gap-2 overflow-x-auto px-1 pb-1 [scrollbar-width:none]" role="radiogroup" aria-label="Day">
      {list.map((d) => {
        const on = d.iso === value;
        return (
          <button
            key={d.iso}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(d.iso)}
            className={cn(
              "grid h-16 w-14 shrink-0 snap-start place-items-center content-center gap-0.5 rounded-2xl border text-center transition-[background-color,border-color,color,transform] active:scale-[0.96]",
              on ? "border-mauve bg-mauve text-navy" : "border-porcelain/10 bg-navy-2 text-porcelain/75 hover:border-porcelain/30",
            )}
          >
            <span className="text-[11px] font-semibold">{d.top}</span>
            <span className="text-lg leading-none font-extrabold">{d.bottom}</span>
          </button>
        );
      })}
    </div>
  );
}

export function TimeInput({ value, onChange, id, label }: { value: string; onChange: (v: string) => void; id: string; label: string }) {
  return (
    <input
      id={id}
      type="time"
      aria-label={label}
      value={value}
      step={300}
      onChange={(e) => onChange(e.target.value)}
      className="h-12 w-full rounded-xl border border-porcelain/10 bg-navy-2 px-4 text-[16px] font-semibold text-porcelain tabular-nums outline-none [color-scheme:dark] focus:border-smoky focus:shadow-[0_0_0_3px_color-mix(in_oklab,var(--color-smoky)_25%,transparent)]"
    />
  );
}

export function WeekdayToggles({ value, onChange }: { value: number[]; onChange: (v: number[]) => void }) {
  return (
    <div className="flex gap-1.5" role="group" aria-label="Repeat on">
      {DAY_SHORT.map((d, i) => {
        const on = value.includes(i);
        return (
          <button
            key={d}
            type="button"
            aria-pressed={on}
            aria-label={d}
            onClick={() => onChange(on ? value.filter((x) => x !== i) : [...value, i].sort())}
            className={cn(
              "grid h-10 flex-1 place-items-center rounded-xl text-sm font-bold transition-colors",
              on ? "bg-porcelain text-navy" : "bg-navy-2 text-porcelain/55 hover:text-porcelain",
            )}
          >
            {d[0]}
            <span className="sr-only">{d.slice(1)}</span>
          </button>
        );
      })}
    </div>
  );
}

/** Haversine distance in km */
export function km(a: [number, number], b: [number, number]) {
  const R = 6371;
  const toR = (x: number) => (x * Math.PI) / 180;
  const dLat = toR(b[1] - a[1]);
  const dLng = toR(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toR(a[1])) * Math.cos(toR(b[1])) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function cumulative(coords: [number, number][]) {
  const out = [0];
  for (let i = 1; i < coords.length; i++) out.push(out[i - 1] + km(coords[i - 1], coords[i]));
  return out;
}

export function nearestIndex(coords: [number, number][], p: [number, number]) {
  let best = 0;
  let d = Infinity;
  coords.forEach((c, i) => {
    const k = km(c, p);
    if (k < d) {
      d = k;
      best = i;
    }
  });
  return { index: best, km: d };
}

export const pinFare = (fare: number, frac: number) => Math.max(10, Math.round((fare * (1 - frac)) / 5) * 5);
