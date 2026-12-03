"use client";

import Image from "next/image";
import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import { useRef } from "react";
import { FrameScrub } from "@/components/hero/frame-scrub";
import { Nameboard } from "@/components/station/nameboard";
import { heroSequence, stills } from "@/data/media";
import { t } from "@/lib/i18n";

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
  const { scrollYProgress: p } = useScroll({ target: ref, offset: ["start start", "end end"] });

  // Camera: push in toward the gate opening, drifting slightly right and down as it goes.
  const scale = useTransform(p, [0, 1], [1.02, 1.42]);
  const x = useTransform(p, [0, 1], ["0%", "-3%"]);
  const y = useTransform(p, [0, 1], ["0%", "-2%"]);
  // Sun bloom grows as we get closer; the frame darkens at the bottom for the sign.
  const bloom = useTransform(p, [0, 0.7], [0.15, 0.55]);
  const shade = useTransform(p, [0.45, 0.9], [0, 0.55]);
  const lineOpacity = useTransform(p, [0, 0.12, 0.3], [1, 1, 0]);
  const lineY = useTransform(p, [0, 0.3], [0, -40]);
  const cue = useTransform(p, [0, 0.08], [1, 0]);
  const signOpacity = useTransform(p, [0.55, 0.85], [0, 1]);
  const signY = useTransform(p, [0.55, 0.85], [28, 0]);

  return (
    <div ref={ref} className="relative h-[230svh] bg-asphalt">
      <div className="sticky top-[4.5rem] h-[calc(100svh-4.5rem)] overflow-hidden">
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

        {/* Morning sun blooming behind the trees on the left */}
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 mix-blend-screen"
          style={{
            opacity: reduce ? 0.3 : bloom,
            background: "radial-gradient(ellipse 45% 55% at 18% 44%, rgb(255 196 110 / 0.9), transparent 70%)",
          }}
        />
        {/* Light film grain and vignette keep it photographic, not flat */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0"
          style={{ background: "radial-gradient(ellipse 120% 90% at 50% 45%, transparent 55%, rgb(20 20 19 / 0.55))" }}
        />
        <motion.div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-asphalt via-asphalt/30 to-transparent"
          style={{ opacity: reduce ? 0.5 : shade }}
        />

        <motion.p
          className="sign absolute top-[9%] left-4 max-w-[14ch] text-[clamp(2.4rem,6.5vw,5.5rem)] leading-[0.92] text-stone drop-shadow-[0_2px_18px_rgb(20_20_19/0.45)] sm:left-8 lg:left-[max(2rem,calc((100vw-80rem)/2))]"
          style={reduce ? undefined : { opacity: lineOpacity, y: lineY }}
        >
          {t.opener.line}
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
          className="absolute inset-x-0 bottom-[10%] flex justify-center px-4"
          style={reduce ? { opacity: 1 } : { opacity: signOpacity, y: signY }}
        >
          <Nameboard lines={t.nameboard} size="md" posts />
        </motion.div>
      </div>
    </div>
  );
}
