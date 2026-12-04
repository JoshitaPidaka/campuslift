"use client";

import {
  easeIn,
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useTransform,
  type MotionValue,
} from "motion/react";
import { ArrowDown } from "lucide-react";
import { useEffect, useRef } from "react";
import { rideShots, type FrameSequence } from "@/data/media";
import { t } from "@/lib/i18n";
import { useSmoothProgress } from "@/lib/motion";
import { cn } from "@/lib/utils";

/**
 * Scroll timeline (0 to 1 through the pinned stage):
 *   shot 1 plays            0.00 to 0.40
 *   cross-dissolve to 2     0.38 to 0.47
 *   shot 2 plays            0.42 to 0.78   the bike leaves an empty wall
 *   title lands on the wall 0.74 to 0.86
 *   dissolve to the page    0.86 to 0.97   the driver/rider choice rises over it
 */
const T = {
  a: [0, 0.4],
  mix: [0.38, 0.47],
  b: [0.42, 0.78],
  title: 0.74,
  out: [0.86, 0.97],
} as const;

const TITLE = "CampusLift";
/** Where the generator's corner mark sits in every frame (fraction of frame width and height). The Skip button sits on it. */
const MARK = { x: 0.906, y: 0.833 };
const [SHOT_A, SHOT_B] = rideShots;
const frameSrc = (s: FrameSequence, i: number) => `/media/${s.name}/${String(i + 1).padStart(4, "0")}.webp`;
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const range = (v: number, [a, b]: readonly [number, number]) => clamp01((v - a) / (b - a));
const smooth = (x: number) => x * x * (3 - 2 * x);

/** The opening film, scrubbed frame by frame on a canvas. Every shot gets its own stretch of scroll. */
export function RideFilm() {
  const ref = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const frames = useRef<HTMLImageElement[][]>([[], []]);
  const pending = useRef(0);
  const skip = useRef<HTMLAnchorElement>(null);
  const reduce = !!useReducedMotion();
  const p = useSmoothProgress(ref);

  const draw = () => {
    pending.current = 0;
    const c = canvas.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    const v = reduce ? T.b[1] : p.get();
    const ia = Math.round(range(v, T.a) * (SHOT_A.frames - 1));
    const ib = Math.round(range(v, T.b) * (SHOT_B.frames - 1));
    const mix = reduce ? 1 : smooth(range(v, T.mix));
    if (mix < 1) paint(ctx, c, nearest(frames.current[0], ia), SHOT_A.focusX, 1);
    if (mix > 0) paint(ctx, c, nearest(frames.current[1], ib), SHOT_B.focusX, mix);
    placeSkip(skip.current, c, mix);
  };
  const schedule = () => {
    if (!pending.current) pending.current = requestAnimationFrame(draw);
  };

  // Load both shots in the order the scrub needs them: ends first, then ever finer passes.
  useEffect(() => {
    const shots = [SHOT_A, SHOT_B];
    const order: [number, number][] = [
      [0, 0],
      [1, 0],
      [1, SHOT_B.frames - 1],
      [0, SHOT_A.frames - 1],
    ];
    for (let step = 16; step >= 1; step = Math.floor(step / 2)) {
      shots.forEach((s, k) => {
        for (let i = 0; i < s.frames; i += step) if (!order.some(([a, b]) => a === k && b === i)) order.push([k, i]);
      });
      if (step === 1) break;
    }
    frames.current = [new Array(SHOT_A.frames), new Array(SHOT_B.frames)];
    for (const [k, i] of order) {
      const img = new window.Image();
      img.decoding = "async";
      img.onload = schedule;
      img.src = frameSrc(shots[k], i);
      frames.current[k][i] = img;
    }

    const resize = () => {
      const c = canvas.current;
      if (!c) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
      c.width = Math.round(c.clientWidth * dpr);
      c.height = Math.round(c.clientHeight * dpr);
      schedule();
    };
    resize();
    window.addEventListener("resize", resize);
    return () => {
      window.removeEventListener("resize", resize);
      cancelAnimationFrame(pending.current);
      pending.current = 0;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reduce]);

  useMotionValueEvent(p, "change", schedule);

  // Overlays share the same spring-smoothed timeline as the frames.
  const line1 = useWindow(p, [0.02, 0.08, 0.3, 0.37]);
  const line2 = useWindow(p, [0.53, 0.58, 0.67, 0.72]);
  const tagline = useTransform(p, [0.82, 0.87], [0, 1]);
  const taglineY = useTransform(p, [0.82, 0.87], [16, 0]);
  const cue = useTransform(p, [0, 0.04], [1, 0]);
  const bar = useTransform(p, [0, T.out[0]], [0, 1]);
  const handoff = useTransform(p, [...T.out], [0, 1], { ease: easeIn });
  const skipOpacity = useTransform(p, [0.8, 0.86], [1, 0]);

  return (
    <section
      ref={ref}
      aria-label={t.film.label}
      className="relative bg-background"
      style={{ height: reduce ? "calc(100svh - 4.5rem)" : "560svh" }}
    >
      <div className="sticky top-[4.5rem] h-[calc(100svh-4.5rem)] overflow-hidden bg-espresso">
        <canvas ref={canvas} aria-hidden="true" className="absolute inset-0 size-full" />

        {/* Skip control, positioned over the generator's corner mark by placeSkip() */}
        <motion.a
          ref={skip}
          href="#choose"
          className="absolute z-20 inline-flex min-h-11 -translate-x-1/2 -translate-y-1/2 items-center gap-1.5 rounded-full border border-porcelain/25 bg-navy/75 px-4 text-sm font-semibold text-porcelain backdrop-blur-md transition-[background-color,border-color] duration-200 hover:border-porcelain/50 hover:bg-navy/90"
          style={{ left: "auto", right: "1rem", bottom: "1.5rem", opacity: reduce ? 1 : skipOpacity }}
        >
          {t.film.skip}
          <ArrowDown aria-hidden="true" className="size-4" />
        </motion.a>

        {/* Soft grade: keeps the road dark enough for light type on phones */}
        <div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-gradient-to-t from-navy/60 via-transparent to-transparent md:from-navy/30" />

        {!reduce && (
          <>
            <FilmLine progress={line1}>{t.film.shot1}</FilmLine>
            <FilmLine progress={line2} side="left">{t.film.shot2}</FilmLine>
          </>
        )}

        {/* Title lands on the empty wall, letter by letter */}
        <div className="pointer-events-none absolute inset-x-0 top-[16%] flex flex-col items-center px-4 md:top-[20%]">
          <p aria-hidden="true" className="flex text-[clamp(3.2rem,11.5vw,10.5rem)] leading-[0.9] font-extrabold tracking-[-0.055em] text-navy">
            {TITLE.split("").map((ch, i) => (
              <Letter key={i} ch={ch} i={i} progress={p} reduce={reduce} />
            ))}
          </p>
          <motion.p
            className="mt-5 text-center text-[clamp(1rem,1.8vw,1.35rem)] font-medium tracking-[-0.01em] text-navy/80"
            style={reduce ? undefined : { opacity: tagline, y: taglineY }}
          >
            {t.film.tagline}
          </motion.p>
        </div>

        {!reduce && (
          <>
            <motion.div
              aria-hidden="true"
              className="absolute bottom-8 left-1/2 flex -translate-x-1/2 flex-col items-center gap-2 text-xs font-semibold tracking-[0.25em] text-porcelain uppercase"
              style={{ opacity: cue }}
            >
              {t.film.scroll}
              <span className="block h-10 w-[2px] origin-top animate-[cl-cue_1.6s_var(--ease-in-out-strong)_infinite] bg-porcelain" />
            </motion.div>

            {/* Route-line progress: one stone per shot, the title is the destination */}
            <div aria-hidden="true" className="absolute inset-x-4 bottom-3 h-[3px] rounded-full bg-porcelain/20 sm:inset-x-8">
              <motion.div className="h-full origin-left rounded-full bg-mauve" style={{ scaleX: bar }} />
              {[0, T.b[0] / T.out[0], T.title / T.out[0]].map((x) => (
                <span
                  key={x}
                  className="absolute top-1/2 size-2.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-navy bg-smoky"
                  style={{ left: `${x * 100}%` }}
                />
              ))}
            </div>

            <motion.div aria-hidden="true" className="pointer-events-none absolute inset-0 bg-background" style={{ opacity: handoff }} />
          </>
        )}
      </div>
    </section>
  );
}

/** opacity 0 → 1 → 1 → 0 across four stops, returned as one progress value. */
function useWindow(p: MotionValue<number>, stops: [number, number, number, number]) {
  return useTransform(p, stops, [0, 1, 1, 0]);
}

/** Shot 1 keeps the right side of the wall clear; in shot 2 the bike exits right, so its line sits left. */
function FilmLine({ progress, side = "right", children }: { progress: MotionValue<number>; side?: "left" | "right"; children: string }) {
  const y = useTransform(progress, [0, 1], [28, 0]);
  const blur = useTransform(progress, [0, 1], ["blur(8px)", "blur(0px)"]);
  return (
    <motion.p
      aria-hidden="true"
      className={cn(
        "pointer-events-none absolute inset-x-4 bottom-[16%] max-w-[15ch] text-[clamp(2rem,4.6vw,4.2rem)] leading-[1.02] font-extrabold tracking-[-0.045em] text-porcelain drop-shadow-[0_2px_16px_rgb(19_26_44/0.6)] md:inset-x-auto md:top-[12%] md:bottom-auto md:text-navy md:drop-shadow-none",
        side === "right" ? "md:right-[7%] md:text-right" : "md:left-[7%]",
      )}
      style={{ opacity: progress, y, filter: blur }}
    >
      {children}
    </motion.p>
  );
}

function Letter({ ch, i, progress, reduce }: { ch: string; i: number; progress: MotionValue<number>; reduce: boolean }) {
  const a = T.title + i * 0.007;
  const b = a + 0.05;
  const opacity = useTransform(progress, [a, b], [0, 1]);
  const y = useTransform(progress, [a, b], ["0.45em", "0em"]);
  const blur = useTransform(progress, [a, b], ["blur(10px)", "blur(0px)"]);
  return (
    <motion.span className="inline-block" style={reduce ? undefined : { opacity, y, filter: blur }}>
      {ch}
    </motion.span>
  );
}

function nearest(list: HTMLImageElement[], i: number) {
  for (let d = 0; d < list.length; d++) {
    const lo = list[i - d];
    if (lo?.complete && lo.naturalWidth) return lo;
    const hi = list[i + d];
    if (hi?.complete && hi.naturalWidth) return hi;
  }
  return undefined;
}

/** Same cover-fit maths as paint(), in CSS pixels: where a point of the frame lands on screen. */
function frameToScreen(c: HTMLCanvasElement, focusX: number, fx: number, fy: number) {
  const w = c.clientWidth;
  const h = c.clientHeight;
  const s = Math.max(w / 1600, h / 900);
  const dw = 1600 * s;
  const dh = 900 * s;
  const x0 = Math.min(0, Math.max(w - dw, w / 2 - focusX * dw));
  return { x: x0 + fx * dw, y: (h - dh) / 2 + fy * dh, w, h, dw };
}

/** Keep the Skip button sitting on the corner mark while the crop changes between shots and window sizes. */
function placeSkip(el: HTMLAnchorElement | null, c: HTMLCanvasElement, mix: number) {
  if (!el) return;
  const a = frameToScreen(c, SHOT_A.focusX, MARK.x, MARK.y);
  const b = frameToScreen(c, SHOT_B.focusX, MARK.x, MARK.y);
  const x = a.x + (b.x - a.x) * mix;
  const y = a.y + (b.y - a.y) * mix;
  // The mark is about 1/26 of the frame width; keep the button taller than it so no point shows.
  el.style.minHeight = `${Math.max(44, Math.ceil(a.dw / 26) + 14)}px`;
  const half = el.offsetWidth / 2 + 8;
  if (x > half && x < a.w - half && y > 30 && y < a.h - 30) {
    // On the mark
    el.style.left = `${x}px`;
    el.style.top = `${y}px`;
    el.style.right = "auto";
    el.style.bottom = "auto";
    el.style.translate = "";
  } else {
    // Mark is cropped off a narrow screen: rest in the bottom-right corner
    el.style.minHeight = "44px";
    el.style.left = "auto";
    el.style.top = "auto";
    el.style.right = "1rem";
    el.style.bottom = "1.5rem";
    el.style.translate = "0 0";
  }
}

/** Cover-fit, keeping the shot's focal point in view on narrow screens. */
function paint(ctx: CanvasRenderingContext2D, c: HTMLCanvasElement, img: HTMLImageElement | undefined, focusX: number, alpha: number) {
  if (!img) return;
  const s = Math.max(c.width / img.naturalWidth, c.height / img.naturalHeight);
  const dw = img.naturalWidth * s;
  const dh = img.naturalHeight * s;
  const x = Math.min(0, Math.max(c.width - dw, c.width / 2 - focusX * dw));
  ctx.globalAlpha = alpha;
  ctx.drawImage(img, x, (c.height - dh) / 2, dw, dh);
  ctx.globalAlpha = 1;
}
