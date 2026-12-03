"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { SplitFlap } from "@/components/station/split-flap";
import { t } from "@/lib/i18n";

const b = t.board;
/** Sample rows only. Real departures come from /lib/api after login. */
const rows = [
  { time: "7:40", from: "Tadepalli", via: "Undavalli Road", fare: 40 },
  { time: "7:55", from: "Mangalagiri", via: "Seed Access Road", fare: 45 },
  { time: "8:00", from: "Undavalli", via: "Krishnayapalem", fare: 30 },
  { time: "8:10", from: "Vijayawada", via: "West Bypass", fare: 50 },
  { time: "8:20", from: "Krishnayapalem", via: "E8", fare: 20 },
  { time: "8:35", from: "Ainavolu", via: "E8", fare: 10 },
];

export function DeparturesBoard() {
  const ref = useRef<HTMLDivElement>(null);
  const [full, setFull] = useState<number[]>([1]);

  // While the board is on screen, a seat occasionally gets taken.
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let id = 0;
    const io = new IntersectionObserver(([e]) => {
      window.clearInterval(id);
      if (!e.isIntersecting) return;
      id = window.setInterval(() => {
        setFull((f) => {
          const open = rows.map((_, i) => i).filter((i) => !f.includes(i));
          if (open.length <= 2) return [1];
          return [...f, open[Math.floor(Math.random() * open.length)]];
        });
      }, 2600);
    });
    io.observe(el);
    return () => {
      io.disconnect();
      window.clearInterval(id);
    };
  }, []);

  return (
    <section id="how-it-works" aria-labelledby="board-title" className="bg-asphalt py-16 text-stone sm:py-24">
      <div className="mx-auto max-w-6xl px-4 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <h2 id="board-title" className="inline-block rounded-md border-[3px] border-stone bg-sign px-4 pt-2 pb-1 text-[clamp(2rem,5vw,3.5rem)] text-asphalt">
            {b.heading}
          </h2>
          <p className="max-w-xs text-[0.95rem] text-stone/70">{b.sample}</p>
        </div>

        <div ref={ref} className="mt-8 overflow-hidden rounded-md border-[3px] border-asphalt-2 bg-board p-2 sm:p-4">
          <table className="w-full border-separate border-spacing-y-1.5 text-left">
            <thead>
              <tr className="sign text-sm text-led/60">
                <th scope="col" className="px-2 font-bold">{b.cols.time}</th>
                <th scope="col" className="px-2 font-bold">{b.cols.from}</th>
                <th scope="col" className="hidden px-2 font-bold md:table-cell">{b.cols.via}</th>
                <th scope="col" className="px-2 text-right font-bold">{b.cols.fare}</th>
                <th scope="col" className="px-2 text-right font-bold">{b.cols.seat}</th>
              </tr>
            </thead>
            <tbody className="sign figures text-led">
              {rows.map((r, i) => {
                const isFull = full.includes(i);
                return (
                  <tr key={r.time} className={isFull ? "text-led/45" : undefined}>
                    <td className="rounded-l-[3px] bg-white/[0.03] px-2 py-2 text-xl sm:text-2xl">{r.time}</td>
                    <td className="bg-white/[0.03] px-2 py-2 text-xl sm:text-2xl">
                      {r.from}
                      <span className="block text-sm text-led/60 md:hidden">{r.via}</span>
                    </td>
                    <td className="hidden bg-white/[0.03] px-2 py-2 text-xl md:table-cell">{r.via}</td>
                    <td className="bg-white/[0.03] px-2 py-2 text-right text-xl sm:text-2xl">₹{r.fare}</td>
                    <td className="rounded-r-[3px] bg-white/[0.03] px-1 py-1 text-right">
                      <SplitFlap value={isFull ? b.full : b.open} className={isFull ? "text-led-dim" : "text-go"} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <ol className="mt-14 grid gap-x-8 gap-y-10 md:grid-cols-3">
          {t.how.steps.map((s) => (
            <li key={s.title} className="relative border-t-[3px] border-sign pt-5">
              <span aria-hidden="true" className="absolute -top-[0.6rem] left-0 size-4 rounded-full border-[3px] border-sign bg-asphalt" />
              <h3 className="text-3xl text-sign">{s.title}</h3>
              <p className="mt-2 max-w-[30ch] text-stone/80">{s.body}</p>
            </li>
          ))}
        </ol>

        <Link
          href="/auth?role=passenger"
          className="sign group mt-12 inline-flex min-h-11 items-center gap-2 text-xl text-sign underline decoration-2 underline-offset-[6px] hover:decoration-stone"
        >
          {b.cta}
          <ArrowRight className="size-5 transition-transform duration-150 ease-out-strong group-hover:translate-x-1" aria-hidden="true" />
        </Link>
      </div>
    </section>
  );
}
