"use client";

import { AnimatePresence, motion } from "motion/react";
import { cn } from "@/lib/utils";

/**
 * One cell of an amber departures board. When the value changes the new
 * text flips down from the top edge, like a split-flap leaf.
 */
export function SplitFlap({ value, className }: { value: string; className?: string }) {
  return (
    <span
      className={cn(
        "relative inline-grid overflow-hidden rounded-[3px] bg-board px-2 py-1 text-led [perspective:400px]",
        /* the flap hinge, drawn behind the lettering */
        "bg-[linear-gradient(to_bottom,transparent_calc(50%-1px),rgb(255_255_255/0.07)_calc(50%-1px),rgb(255_255_255/0.07)_50%,transparent_50%)]",
        className,
      )}
    >
      <AnimatePresence initial={false} mode="popLayout">
        <motion.span
          key={value}
          initial={{ rotateX: -90, opacity: 0.4 }}
          animate={{ rotateX: 0, opacity: 1 }}
          exit={{ rotateX: 90, opacity: 0 }}
          transition={{ duration: 0.28, ease: [0.23, 1, 0.32, 1] }}
          style={{ transformOrigin: "50% 0%" }}
          className="sign figures col-start-1 row-start-1 block whitespace-nowrap"
        >
          {value}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}
