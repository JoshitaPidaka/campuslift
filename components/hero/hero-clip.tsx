"use client";

import Image from "next/image";
import { easeIn, easeInOut, motion, useReducedMotion, useTransform } from "motion/react";
import { useRef } from "react";
import { FrameScrub } from "@/components/hero/frame-scrub";
import { Nameboard } from "@/components/station/nameboard";
import { heroSequence, stills } from "@/data/media";
import { t } from "@/lib/i18n";
import { EASE_OUT, useSmoothProgress } from "@/lib/motion";

/**
 * Cinematic opener. With a generated clip, the frames are scrubbed by scroll.
 * Without one, a slow camera dolly moves over the gate still: the camera pushes
 * toward the gate, the sun blooms, and the station sign settles in at the end.
 */
export function HeroClip() {
  if (heroSequence) {
    return (
      <FrameScrub seq={heroSequence} height="260svh">
        {(p) => <SignIn k={Math.min(1, Math.max(0, (p - 0.62) / 0.3))} />}
      </FrameScrub>
    );
  }
  return <GateDolly />;
}

function SignIn({ k }: { k: number }) {
  return (
    <div
      className="absolute inset-x-0 bottom-[12svh] flex justify-center px-4"
      style={{ opacity: k, transform: `translateY(${(1 - k) * 24}px)` }}
    >
      <Nameboard lines={t.nameboard} size="md" posts />
    </div>
  );
}

function GateDolly() {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = useReducedMotion();
  const p = useSmoothProgress(ref);

  // Camera: one continuous push toward the gate opening, easing in and out.
  const scale = useTransform(p, [0, 1], [1.02, 1.38], { ease: easeInOut });
  const x = useTransform(p, [0, 1], ["0%", "-3%"], { ease: easeInOut });
  const y = useTransform(p, [0, 1], ["0%", "-2%"], { ease: easeInOut });
  // Sun blooms as we approach; the bottom darkens to seat the sign.
  const bloom = useTransform(p, [0, 0.7], [0.12, 0.5]);
  const shade = useTransform(p, [0.3, 0.6], [0, 0.5]);
  // Opening line drifts up and dissolves rather than scrolling away.
  const lineOpacity = useTransform(p, [0, 0.08, 0.28], [1, 1, 0]);
  const lineY = useTransform(p, [0, 0.28], [0, -60]);
  const cue = useTransform(p, [0, 0.06], [1, 0]);
  // Station sign settles in, holds, then leaves with the scene.
  const signOpacity = useTransform(p, [0.3, 0.45, 0.58, 0.68], [0, 1, 1, 0]);
  const signY = useTransform(p, [0.3, 0.45, 0.58, 0.68], [36, 0, 0, -24]);
  const signScale = useTransform(p, [0.3, 0.45], [0.94, 1]);
  // Hand-off: the frame dissolves into the page ground while the hero content
  // (pulled up over this stage) rises onto it, so nothing scrolls off like a slide.
  const handoff = useTransform(p, [0.6, 0.82], [0, 1], { ease: easeIn });

  return (
    <div ref={ref} className="relative h-[200svh] bg-background">
      <div className="sticky top-[4.5rem] h-[calc(100svh-4.5rem)] overflow-hidden bg-asphalt">
        <motion.div
          className="absolute inset-0 origin-[60%_56%] will-change-transform"
          style={reduce ? undefined : { scale, x, y }}
        >
          <Image
            src={stills.gate.src}
            alt={t.opener.alt}
            fill
            priority
            sizes="100vw"
            className="object-cover object-[38%_60%]"
          />
        </motion.div>

        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 mix-blend-screen"
          style={{
            opacity: reduce ? 0.3 : bloom,
            background: "radial-gradient(ellipse 45% 55% at 18% 44%, rgb(255 196 110 / 0.9), transparent 70%)",
          }}
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{ background: "radial-gradient(ellipse 120% 90% at 50% 45%, transparent 55%, rgb(20 20 19 / 0.5))" }}
        />
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-asphalt via-asphalt/30 to-transparent"
          style={{ opacity: reduce ? 0.5 : shade }}
        />

        <motion.p
          className="sign absolute top-[9%] left-4 max-w-[14ch] text-[clamp(2.4rem,6.5vw,5.5rem)] leading-[0.92] text-stone drop-shadow-[0_2px_18px_rgb(20_20_19/0.45)] sm:left-8 lg:left-[max(2rem,calc((100vw-80rem)/2))]"
          initial={reduce ? false : { opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 1.1, ease: EASE_OUT, delay: 0.15 }}
        >
          <motion.span className="block" style={reduce ? undefined : { opacity: lineOpacity, y: lineY }}>
            {t.opener.line}
          </motion.span>
        </motion.p>

        <motion.div
          aria-hidden="true"
          className="sign absolute bottom-6 left-1/2 flex -translate-x-1/2 flex-col items-center gap-2 text-sm tracking-[0.2em] text-stone"
          style={{ opacity: reduce ? 0 : cue }}
        >
          {t.opener.scroll}
          <span className="block h-10 w-[2px] origin-top animate-[cl-cue_1.6s_var(--ease-in-out-strong)_infinite] bg-stone" />
        </motion.div>

        <motion.div
          className="absolute inset-x-0 bottom-[12%] flex justify-center px-4"
          style={reduce ? { opacity: 1 } : { opacity: signOpacity, y: signY, scale: signScale }}
        >
          <Nameboard lines={t.nameboard} size="md" posts />
        </motion.div>

        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-background"
          style={{ opacity: reduce ? 0 : handoff }}
        />
      </div>
    </div>
  );
}
