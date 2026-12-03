"use client";

import Image from "next/image";
import { useLenis } from "lenis/react";
import { motion, useMotionValueEvent, useReducedMotion, useScroll, useTransform, type MotionValue } from "motion/react";
import { useRef, useState } from "react";
import { Milestone } from "@/components/station/milestone";
import { stills } from "@/data/media";
import { routes } from "@/data/geo";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const r = t.roads;

/** Stage 0 is the phone with three lines; stages 1-3 are the roads, in route order. */
const stages = [
  { key: "pick", img: stills.phone, alt: r.phoneAlt, route: null },
  ...routes.map((route) => ({
    key: route.id,
    img: stills.roads[route.id as keyof typeof stills.roads],
    alt: r.alts[route.id as keyof typeof r.alts],
    route,
  })),
];
const N = stages.length;

/**
 * Pinned photo stage. Scrolling swaps the scene from the rider's phone to each road,
 * one wipe per stage, while the camera keeps drifting forward inside each shot.
 */
export function RoadSwap() {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const lenis = useLenis();
  const { scrollYProgress: p } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const [active, setActive] = useState(0);
  useMotionValueEvent(p, "change", (v) => setActive(Math.min(N - 1, Math.floor(v * N * 0.999))));

  function jump(i: number) {
    const el = ref.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY;
    const travel = el.offsetHeight - window.innerHeight;
    const target = top + travel * ((i + 0.5) / N);
    if (lenis) lenis.scrollTo(target, { duration: 1.1 });
    else window.scrollTo({ top: target, behavior: reduce ? "auto" : "smooth" });
  }

  const stage = stages[active];

  return (
    <section ref={ref} aria-labelledby="roads-title" className="relative h-[420svh] border-b-[3px] border-asphalt bg-asphalt">
      <h2 id="roads-title" className="sr-only">{r.heading}</h2>
      <div className="sticky top-[4.5rem] h-[calc(100svh-4.5rem)] overflow-hidden">
        {stages.map((s, i) => (
          <Scene key={s.key} index={i} active={active} progress={p} reduce={!!reduce} src={s.img.src} alt={s.alt} />
        ))}

        <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-t from-asphalt/90 via-asphalt/25 to-asphalt/10" />

        {/* Caption plate, bottom left */}
        <div className="absolute inset-x-0 bottom-0 z-20 px-4 pb-6 sm:px-8 sm:pb-10 lg:pl-[max(2rem,calc((100vw-80rem)/2))]">
          <motion.div
            key={stage.key}
            initial={reduce ? false : { opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: reduce ? 0 : 0.45, ease: [0.23, 1, 0.32, 1] }}
            className="max-w-xl text-stone"
          >
            {stage.route ? (
              <>
                <div className="flex items-center gap-3">
                  <span
                    className="sign figures grid size-14 place-items-center rounded-md border-[3px] border-asphalt text-3xl text-asphalt shadow-[3px_3px_0_var(--color-asphalt)]"
                    style={{ background: stage.route.color, color: active === 1 ? undefined : "var(--color-stone)" }}
                  >
                    {String(active).padStart(2, "0")}
                  </span>
                  <h3 className="text-[clamp(2rem,5vw,3.6rem)]">{stage.route.label}</h3>
                </div>
                <p className="sign figures mt-3 text-2xl">
                  {stage.route.distanceKm} {t.demo.km} · {stage.route.durationMin} {t.demo.min}
                </p>
                <ul aria-label={r.stops} className="mt-4 flex flex-wrap gap-2">
                  {stage.route.pins.map((pin) => (
                    <li key={pin.id}>
                      <Milestone place={pin.place} eta={pin.eta} dome={stage.route!.color} />
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <>
                <p aria-hidden="true" className="sign text-[clamp(2.4rem,6vw,4.6rem)] leading-[0.95]">{r.heading}</p>
                <p className="mt-3 max-w-[40ch] text-lg text-stone/85">{r.sub}</p>
              </>
            )}
          </motion.div>
        </div>

        {/* Numbered index, right side: tap to jump */}
        <nav aria-label={r.heading} className="absolute top-1/2 right-3 z-20 -translate-y-1/2 sm:right-8">
          <ol className="flex flex-col gap-2">
            {stages.map((s, i) => (
              <li key={s.key}>
                <button
                  type="button"
                  onClick={() => jump(i)}
                  aria-current={i === active ? "step" : undefined}
                  aria-label={`${r.jump} ${s.route ? s.route.label : r.pickLabel}`}
                  className={cn(
                    "sign figures flex min-h-11 items-center gap-2 rounded-md border-2 px-2.5 text-sm transition-[background-color,color,border-color,transform] duration-200 ease-out-strong active:scale-[0.97]",
                    i === active ? "border-stone bg-stone text-asphalt" : "border-stone/40 bg-asphalt/40 text-stone hover:border-stone",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className="size-3 rounded-full border-2 border-asphalt"
                    style={{ background: s.route ? s.route.color : "var(--color-stone)" }}
                  />
                  {String(i).padStart(2, "0")}
                  <span className="hidden sm:inline">{s.route ? s.route.label.replace(/^via /, "") : r.pickLabel}</span>
                </button>
              </li>
            ))}
          </ol>
        </nav>
      </div>
    </section>
  );
}

function Scene({
  index,
  active,
  progress,
  reduce,
  src,
  alt,
}: {
  index: number;
  active: number;
  progress: MotionValue<number>;
  reduce: boolean;
  src: string;
  alt: string;
}) {
  // Each scene keeps a slow forward drift across its own slice of the scroll.
  const a = index / N;
  const b = (index + 1) / N;
  const scale = useTransform(progress, [a - 0.1, b], [1.12, 1.02]);
  const shown = index <= active;

  return (
    <motion.div
      className="absolute inset-0"
      style={{ zIndex: index }}
      initial={false}
      animate={{ clipPath: shown ? "inset(0% 0% 0% 0%)" : "inset(0% 0% 0% 100%)" }}
      transition={{ duration: reduce ? 0 : 0.8, ease: [0.77, 0, 0.175, 1] }}
    >
      <motion.div className="absolute inset-0 will-change-transform" style={reduce ? undefined : { scale }}>
        <Image src={src} alt={index === active ? alt : ""} fill sizes="100vw" className="object-cover object-[58%_50%]" />
      </motion.div>
    </motion.div>
  );
}
