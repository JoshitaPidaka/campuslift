"use client";

import { ArrowDownUp, ArrowRight } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";

const h = t.hero;
export const places = [
  "Tadepalli",
  "Undavalli",
  "Mangalagiri",
  "Vijayawada, Benz Circle",
  "Krishnayapalem",
  "Ainavolu",
  "Guntur",
  "University campus",
];

/** From / To plate. Native selects: fast, accessible and familiar on phones. */
export function SeatSearch() {
  const [from, setFrom] = useState("Tadepalli");
  const [to, setTo] = useState("University campus");
  return (
    <form action="/rides" method="get" className="rounded-md border-[3px] border-asphalt bg-card text-card-foreground shadow-plate">
      <div className="relative">
        <Field id="from" label={h.from} value={from} onChange={setFrom} />
        <div className="mx-4 border-t-2 border-dashed border-kerb" />
        <Field id="to" label={h.to} value={to} onChange={setTo} />
        <button
          type="button"
          aria-label={h.swap}
          onClick={() => {
            setFrom(to);
            setTo(from);
          }}
          className="absolute top-1/2 right-3 grid size-11 -translate-y-1/2 place-items-center rounded-md border-2 border-asphalt bg-card text-card-foreground transition-[transform,background-color] duration-150 ease-out-strong hover:bg-sign active:scale-95"
        >
          <ArrowDownUp className="size-5" aria-hidden="true" />
        </button>
      </div>
      <div className="border-t-[3px] border-asphalt p-2">
        <Button type="submit" size="lg" className="w-full">
          {h.find}
          <ArrowRight aria-hidden="true" />
        </Button>
      </div>
    </form>
  );
}

function Field({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label htmlFor={id} className="block cursor-pointer px-4 pt-2.5 pb-2 pr-16">
      <span className="block text-sm text-muted-foreground">{label}</span>
      <select
        id={id}
        name={id}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="sign -ml-0.5 block w-full cursor-pointer appearance-none bg-transparent text-2xl leading-tight outline-none focus-visible:underline focus-visible:decoration-route-2 focus-visible:decoration-[3px] focus-visible:underline-offset-4"
      >
        {places.map((p) => (
          <option key={p} value={p}>
            {p}
          </option>
        ))}
      </select>
    </label>
  );
}
