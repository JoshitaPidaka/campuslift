"use client";

import Image from "next/image";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { motion, useReducedMotion, type Variants } from "motion/react";
import { stills } from "@/data/media";
import { t } from "@/lib/i18n";
import { EASE_OUT } from "@/lib/motion";
import { cn } from "@/lib/utils";

const c = t.choose;

const options = [
  { key: "driver", copy: c.driver, img: stills.phone.src, focus: "35% 50%", href: "/auth?role=driver", plate: "bg-sign text-asphalt" },
  { key: "rider", copy: c.rider, img: "/media/ride-b/0010.webp", focus: "40% 50%", href: "/auth?role=rider", plate: "bg-stone text-asphalt" },
] as const;

const list: Variants = { hidden: {}, shown: { transition: { staggerChildren: 0.12, delayChildren: 0.1 } } };
const item: Variants = {
  hidden: { opacity: 0, y: 48 },
  shown: { opacity: 1, y: 0, transition: { duration: 1, ease: EASE_OUT } },
};

/**
 * The only choice on the landing page: driver or rider.
 * Pulled up over the end of the opener so it rises onto the dissolving gate.
 */
export function ChooseRole() {
  const reduce = useReducedMotion();
  return (
    <section
      aria-labelledby="choose-title"
      className="relative -mt-[50svh] flex min-h-[calc(100svh-4.5rem)] flex-col justify-center px-4 py-10 sm:px-8"
    >
      <motion.div
        className="mx-auto w-full max-w-6xl"
        variants={list}
        initial={reduce ? false : "hidden"}
        whileInView="shown"
        viewport={{ once: true, amount: 0.35 }}
      >
        <motion.h1 id="choose-title" variants={item} className="text-center text-[clamp(2.2rem,5vw,4rem)]">
          {c.heading}
        </motion.h1>

        <ul className="mt-8 grid gap-4 sm:mt-10 md:grid-cols-2 md:gap-6">
          {options.map((o) => (
            <motion.li key={o.key} variants={item}>
              <Link
                href={o.href}
                className="group relative flex aspect-[4/3] md:aspect-[4/5] max-h-[62svh] w-full flex-col justify-end overflow-hidden rounded-md border-[3px] border-asphalt bg-asphalt text-stone shadow-[5px_5px_0_var(--color-asphalt)] transition-[transform,box-shadow] duration-300 ease-out-strong hover:-translate-y-1 hover:shadow-[5px_9px_0_var(--color-asphalt)] active:translate-y-0 active:scale-[0.99] active:shadow-[3px_3px_0_var(--color-asphalt)]"
              >
                <Image
                  src={o.img}
                  alt={o.copy.alt}
                  fill
                  sizes="(min-width: 768px) 50vw, 100vw"
                  style={{ objectPosition: o.focus }}
                  className="object-cover transition-transform duration-[900ms] ease-out-strong group-hover:scale-[1.05]"
                />
                <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-asphalt/95 via-asphalt/35 to-transparent" />

                <span className={cn("sign absolute top-4 left-4 rounded-[4px] border-2 border-asphalt px-3 py-1 text-xl shadow-[0_3px_0_var(--color-asphalt)]", o.plate)}>
                  {o.copy.label}
                </span>

                <span className="relative block p-5 sm:p-7">
                  <span className="sign block text-[clamp(2rem,4vw,3.25rem)] leading-[0.95]">{o.copy.title}</span>
                  <span className="mt-2 block max-w-[34ch] text-stone/85">{o.copy.body}</span>
                  <span className="sign mt-5 inline-flex min-h-12 items-center gap-2 rounded-md border-2 border-asphalt bg-sign px-5 text-lg text-asphalt shadow-[3px_3px_0_var(--color-asphalt)]">
                    {o.copy.cta}
                    <ArrowRight aria-hidden="true" className="size-5 transition-transform duration-300 ease-out-strong group-hover:translate-x-1" />
                  </span>
                </span>
              </Link>
            </motion.li>
          ))}
        </ul>
      </motion.div>
    </section>
  );
}
