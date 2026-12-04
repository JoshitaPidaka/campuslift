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
  { key: "driver", copy: c.driver, img: stills.phone.src, focus: "35% 50%", href: "/auth?role=driver", plate: "bg-mauve text-navy" },
  { key: "rider", copy: c.rider, img: "/media/ride-b/0010.webp", focus: "40% 50%", href: "/auth?role=rider", plate: "bg-smoky text-navy" },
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
      id="choose"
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
        <motion.h1 id="choose-title" variants={item} className="text-center text-[clamp(2rem,4.4vw,3.6rem)]">
          {c.heading}
        </motion.h1>

        <ul className="mt-8 grid gap-4 sm:mt-10 md:grid-cols-2 md:gap-6">
          {options.map((o) => (
            <motion.li key={o.key} variants={item}>
              <Link
                href={o.href}
                className="group relative flex aspect-[4/3] md:aspect-[4/5] max-h-[62svh] w-full flex-col justify-end overflow-hidden rounded-[1.75rem] border border-porcelain/10 bg-espresso text-porcelain shadow-plate transition-[transform,border-color] duration-500 ease-out-strong hover:-translate-y-1.5 hover:border-porcelain/25 active:translate-y-0 active:scale-[0.99]"
              >
                <Image
                  src={o.img}
                  alt={o.copy.alt}
                  fill
                  sizes="(min-width: 768px) 50vw, 100vw"
                  style={{ objectPosition: o.focus }}
                  className="object-cover transition-transform duration-[900ms] ease-out-strong group-hover:scale-[1.05]"
                />
                <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-navy via-navy/40 to-transparent" />

                <span className={cn("absolute top-5 left-5 rounded-full px-3.5 py-1 text-sm font-bold tracking-[0.04em]", o.plate)}>
                  {o.copy.label}
                </span>

                <span className="relative block p-6 sm:p-8">
                  <span className="block text-[clamp(1.75rem,3.2vw,2.75rem)] leading-[1.05] font-extrabold tracking-[-0.04em]">{o.copy.title}</span>
                  <span className="mt-2 block max-w-[34ch] text-porcelain/80">{o.copy.body}</span>
                  <span className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-full bg-mauve px-5 text-[0.95rem] font-semibold text-navy transition-colors duration-300 group-hover:bg-porcelain">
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
