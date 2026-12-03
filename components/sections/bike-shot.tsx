"use client";

import Image from "next/image";
import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import { useRef } from "react";
import { stills } from "@/data/media";
import { t } from "@/lib/i18n";

/** Studio shot of the bike and both helmets. The camera eases back as it scrolls into view. */
export function BikeShot() {
  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress: p } = useScroll({ target: ref, offset: ["start end", "end start"] });
  const scale = useTransform(p, [0, 0.6], [1.18, 1]);
  const x = useTransform(p, [0, 0.6], ["4%", "0%"]);

  return (
    <figure ref={ref} className="overflow-hidden rounded-md border-[3px] border-asphalt bg-asphalt shadow-[4px_4px_0_var(--color-asphalt)]">
      <div className="relative aspect-[3/2] overflow-hidden">
        <motion.div className="absolute inset-0 will-change-transform" style={reduce ? undefined : { scale, x }}>
          <Image src={stills.bike.src} alt={t.bike.alt} fill sizes="(min-width: 1024px) 40rem, 100vw" className="object-cover" />
        </motion.div>
      </div>
      <figcaption className="sign border-t-[3px] border-asphalt bg-asphalt px-4 py-2.5 text-lg text-stone">
        {t.bike.caption}
      </figcaption>
    </figure>
  );
}
