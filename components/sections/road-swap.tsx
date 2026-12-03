"use client";

import Image from "next/image";
import { useLenis } from "lenis/react";
import {
  easeInOut,
  motion,
  useMotionTemplate,
  useMotionValueEvent,
  useReducedMotion,
  useTransform,
  type MotionValue,
} from "motion/react";
import { useRef, useState } from "react";
import { Milestone } from "@/components/station/milestone";
import { stills } from "@/data/media";
import { routes, type DemoRoute } from "@/data/geo";
import { t } from "@/lib/i18n";
import { useSmoothProgress } from "@/lib/motion";
import { cn } from "@/lib/utils";

const r = t.roads;

/** Stage 0 is the phone with three lines; stages 1-3 are the roads, in route order. */
const stages = [
  { key: "pick", img: stills.phone, alt: r.phoneAlt, route: null as DemoRoute | null },
  ...routes.map((route) => ({
    key: route.id,
    img: stills.roads[route.id as keyof typeof stills.roads],
    alt: r.alts[route.id as keyof typeof r.alts],
    route: route as DemoRoute | null,
  })),
];
const N = stages.length;
/** Share of the scroll each cross-dissolve takes, centred on the stage boundary. */
const W = 0.14;
/** The last few percent hand off to the departures board below. */
const END = 0.94;

const seg = (i: number) => (i / N) * END;

/**
 * Pinned photo stage, driven entirely by scroll through a spring.
 * Each road dissolves in over the last while the camera pushes through:
 * the outgoing shot keeps moving forward, the incoming one settles back,
 * so the cut reads as one continuous move instead of a slideshow.
 */
export function RoadSwap() {
  const ref = useRef<HTMLElement>(null);
  const reduce = !!useReducedMotion();
  const lenis = useLenis();
  const p = useSmoothProgress(ref);
  const [active, setActive] = useState(0);
  useMotionValueEvent(p, "change", (v) => {
    let i = 0;
    for (let k = 1; k < N; k++) if (v >= seg(k)) i = k;
    setActive((a) => (a === i ? a : i));
  });
  const exit = useTransform(p, [END, 1], [0, 1]);
  // Entrance: the stage opens out from an inset card to full bleed as it reaches the top.
  const enter = useSmoothProgress(ref, ["start end", "start start"]);
  const inset = useTransform(enter, [0.25, 1], [6, 0], { ease: easeInOut });
  const radius = useTransform(enter, [0.25, 1], [20, 0]);
  const clip = useMotionTemplate`inset(${inset}% ${inset}% 0% ${inset}% round ${radius}px)`;
  const enterScale = useTransform(enter, [0.25, 1], [1.12, 1]);

  function jump(i: number) {
    const el = ref.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY;
    const travel = el.offsetHeight - window.innerHeight;
    const mid = i === N - 1 ? (seg(i) + END) / 2 : (seg(i) + seg(i + 1)) / 2;
    const target = top + travel * (i === 0 ? 0.02 : mid);
    if (lenis) lenis.scrollTo(target, { duration: 1.4, easing: (x) => 1 - Math.pow(1 - x, 4) });
    else window.scrollTo({ top: target, behavior: reduce ? "auto" : "smooth" });
  }

  return (
    <section ref={ref} aria-labelledby="roads-title" className="relative h-[480svh] bg-background">
      <h2 id="roads-title" className="sr-only">{r.heading}</h2>
      <motion.div className="sticky top-[4.5rem] h-[calc(100svh-4.5rem)] overflow-hidden bg-board" style={reduce ? undefined : { clipPath: clip }}>
        <motion.div className="absolute inset-0" style={reduce ? undefined : { scale: enterScale }}>
          {stages.map((s, i) => (
            <Scene key={s.key} index={i} progress={p} reduce={reduce} src={s.img.src} alt={i === active ? s.alt : ""} />
          ))}
        </motion.div>

        <div aria-hidden="true" className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-t from-asphalt/90 via-asphalt/20 to-asphalt/5" />

        {/* Captions sit stacked and crossfade on the same timeline as the photos */}
        <div className="absolute inset-x-0 bottom-0 z-20 px-4 pb-6 sm:px-8 sm:pb-10 lg:pl-[max(2rem,calc((100vw-80rem)/2))]">
          <div className="relative grid max-w-xl text-stone">
            {stages.map((s, i) => (
              <Caption key={s.key} index={i} progress={p} reduce={reduce} route={s.route} hidden={i !== active} />
            ))}
          </div>
        </div>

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
                    "sign figures relative isolate flex min-h-11 items-center gap-2 overflow-hidden rounded-md border-2 px-2.5 text-sm transition-[color,border-color,transform] duration-300 ease-out-strong active:scale-[0.97]",
                    i === active ? "border-stone text-asphalt" : "border-stone/40 bg-asphalt/40 text-stone hover:border-stone",
                  )}
                >
                  {i === active && (
                    <motion.span
                      layoutId="road-index-pill"
                      aria-hidden="true"
                      className="absolute inset-0 -z-10 bg-stone"
                      transition={{ type: "spring", stiffness: 380, damping: 34 }}
                    />
                  )}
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

        {/* Hand-off to the departures board: the scene sinks into its black */}
        <motion.div aria-hidden="true" className="pointer-events-none absolute inset-0 z-30 bg-board" style={{ opacity: reduce ? 0 : exit }} />
      </motion.div>
    </section>
  );
}

function Scene({
  index,
  progress,
  reduce,
  src,
  alt,
}: {
  index: number;
  progress: MotionValue<number>;
  reduce: boolean;
  src: string;
  alt: string;
}) {
  const first = index === 0;
  const inA = seg(index) - W / 2;
  const inB = seg(index) + W / 2;
  const outA = index < N - 1 ? seg(index + 1) - W / 2 : END;
  const outB = index < N - 1 ? seg(index + 1) + W / 2 : 1;

  // First shot is already on screen; the others dissolve in.
  const opacity = useTransform(progress, first ? [0, 1] : [inA, inB], first ? [1, 1] : [0, 1], { ease: easeInOut });
  // Push-through: arrive a touch close, settle back while on screen, push forward on the way out.
  const scale = useTransform(
    progress,
    first ? [0, outA, outB] : [inA, inB, outA, outB],
    first ? [1.04, 1.1, 1.22] : [1.22, 1.14, 1.06, 1.2],
  );
  // A slow lateral drift, alternating direction, so the camera never stops moving.
  const dir = index % 2 ? -1 : 1;
  const x = useTransform(progress, [Math.max(0, inA), outB], [`${dir * 1.5}%`, `${dir * -1.5}%`]);

  return (
    <motion.div className="absolute inset-0" style={{ zIndex: index, opacity: reduce ? (first ? 1 : 0) : opacity }}>
      <motion.div className="absolute inset-0 will-change-transform" style={reduce ? undefined : { scale, x }}>
        <Image src={src} alt={alt} fill sizes="100vw" className="object-cover object-[58%_50%]" />
      </motion.div>
    </motion.div>
  );
}

function Caption({
  index,
  progress,
  reduce,
  route,
  hidden,
}: {
  index: number;
  progress: MotionValue<number>;
  reduce: boolean;
  route: DemoRoute | null;
  hidden: boolean;
}) {
  const first = index === 0;
  const last = index === N - 1;
  const a = seg(index);
  const b = last ? END : seg(index + 1);
  // Fade in once the photo has mostly landed, out just before the next dissolve starts.
  const keys = first ? [0, b - W / 2 - 0.03, b - W / 2 + 0.01] : [a - 0.01, a + W / 2, b - W / 2 - 0.03, b - W / 2 + 0.01];
  const opacity = useTransform(progress, keys, first ? [1, 1, 0] : [0, 1, 1, last ? 1 : 0]);
  const y = useTransform(progress, keys, first ? [0, 0, -28] : [32, 0, 0, last ? 0 : -28]);

  return (
    <motion.div
      aria-hidden={hidden}
      className={cn("col-start-1 row-start-1 self-end", hidden && "pointer-events-none")}
      style={reduce ? { opacity: hidden ? 0 : 1 } : { opacity, y }}
    >
      {route ? (
        <>
          <div className="flex items-center gap-3">
            <span
              className="sign figures grid size-14 place-items-center rounded-md border-[3px] border-asphalt text-3xl shadow-[3px_3px_0_var(--color-asphalt)]"
              style={{ background: route.color, color: index === 1 ? "var(--color-asphalt)" : "var(--color-stone)" }}
            >
              {String(index).padStart(2, "0")}
            </span>
            <h3 className="text-[clamp(2rem,5vw,3.6rem)]">{route.label}</h3>
          </div>
          <p className="sign figures mt-3 text-2xl">
            {route.distanceKm} {t.demo.km} · {route.durationMin} {t.demo.min}
          </p>
          <ul aria-label={r.stops} className="mt-4 flex flex-wrap gap-2">
            {route.pins.map((pin) => (
              <li key={pin.id}>
                <Milestone place={pin.place} eta={pin.eta} dome={route.color} />
              </li>
            ))}
          </ul>
        </>
      ) : (
        <>
          <p className="sign text-[clamp(2.4rem,6vw,4.6rem)] leading-[0.95]">{r.heading}</p>
          <p className="mt-3 max-w-[40ch] text-lg text-stone/85">{r.sub}</p>
        </>
      )}
    </motion.div>
  );
}
