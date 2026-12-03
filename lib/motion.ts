"use client";

import { useScroll, useSpring, type MotionValue } from "motion/react";
import type { RefObject } from "react";

/** Emil's strong ease-out, shared by every entrance. */
export const EASE_OUT = [0.23, 1, 0.32, 1] as const;

/**
 * Scroll progress through a pinned section, run through a spring so the camera
 * has a little weight: it keeps gliding for a beat after the wheel stops instead
 * of stepping with every scroll tick.
 */
export function useSmoothProgress(
  ref: RefObject<HTMLElement | null>,
  offset: NonNullable<Parameters<typeof useScroll>[0]>["offset"] = ["start start", "end end"],
): MotionValue<number> {
  const { scrollYProgress } = useScroll({ target: ref, offset });
  return useSpring(scrollYProgress, { stiffness: 140, damping: 32, mass: 0.6, restDelta: 0.0005 });
}
