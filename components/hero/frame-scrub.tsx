"use client";

import { useMotionValueEvent, useReducedMotion, useScroll, type MotionValue } from "motion/react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { FrameSequence } from "@/data/media";
import { cn } from "@/lib/utils";

const src = (seq: FrameSequence, i: number) => `/media/${seq.name}/${String(i + 1).padStart(4, "0")}.webp`;

/**
 * Apple-style scroll scrub: a tall section pins a canvas, and scroll position picks the frame.
 * Frames preload in order of need (first, last, then evenly spread), so the scrub is usable early.
 * Reduced motion shows the final frame, still, with the overlay content.
 */
export function FrameScrub({
  seq,
  height = "240svh",
  className,
  children,
}: {
  seq: FrameSequence;
  height?: string;
  className?: string;
  children?: (progress: number) => ReactNode;
}) {
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const images = useRef<HTMLImageElement[]>([]);
  const current = useRef(0);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: wrap, offset: ["start start", "end end"] });

  const draw = (i: number) => {
    const c = canvas.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    // nearest loaded frame at or before i
    let k = i;
    while (k > 0 && !images.current[k]?.complete) k--;
    const img = images.current[k];
    if (!img?.complete || !img.naturalWidth) return;
    const { width: w, height: h } = c;
    const s = Math.max(w / img.naturalWidth, h / img.naturalHeight); // cover
    const dw = img.naturalWidth * s;
    const dh = img.naturalHeight * s;
    ctx.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
  };

  useEffect(() => {
    const order = [0, seq.frames - 1];
    for (let step = 16; step >= 1; step = Math.floor(step / 2)) {
      for (let i = 0; i < seq.frames; i += step) if (!order.includes(i)) order.push(i);
      if (step === 1) break;
    }
    images.current = new Array(seq.frames);
    order.forEach((i) => {
      const img = new Image();
      img.decoding = "async";
      img.src = src(seq, i);
      img.onload = () => {
        if (i === current.current || i === 0) draw(current.current);
      };
      images.current[i] = img;
    });

    const resize = () => {
      const c = canvas.current;
      if (!c) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      c.width = c.clientWidth * dpr;
      c.height = c.clientHeight * dpr;
      draw(current.current);
    };
    resize();
    window.addEventListener("resize", resize);
    if (reduce) {
      current.current = seq.frames - 1;
    }
    return () => window.removeEventListener("resize", resize);
     
  }, [seq, reduce]);

  useMotionValueEvent(scrollYProgress, "change", (p) => {
    if (reduce) return;
    const i = Math.min(seq.frames - 1, Math.max(0, Math.round(p * (seq.frames - 1))));
    if (i === current.current) return;
    current.current = i;
    requestAnimationFrame(() => draw(i));
  });

  return (
    <div ref={wrap} className={cn("relative", className)} style={{ height: reduce ? "100svh" : height }}>
      <div className="sticky top-0 h-svh overflow-hidden bg-asphalt">
        <canvas ref={canvas} aria-hidden="true" className="size-full" />
        {children && <Overlay progress={scrollYProgress} render={children} />}
      </div>
    </div>
  );
}

function Overlay({ progress, render }: { progress: MotionValue<number>; render: (p: number) => ReactNode }) {
  const [p, setP] = useState(0);
  useMotionValueEvent(progress, "change", setP);
  return <div className="pointer-events-none absolute inset-0">{render(p)}</div>;
}
