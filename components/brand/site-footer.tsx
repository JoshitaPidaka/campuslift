"use client";

import Link from "next/link";
import { LogoMark } from "@/components/brand/logo";
import { t } from "@/lib/i18n";

const CONTACT = process.env.NEXT_PUBLIC_CONTACT_EMAIL ?? "";

const f = t.footer;
const columns = [
  {
    title: f.columns.product,
    links: [
      { href: "/auth?role=rider", label: f.links.findRide },
      { href: "/auth?role=driver", label: f.links.offerSeat },
    ],
  },
  {
    title: f.columns.safety,
    links: [
      { href: "/legal/safety", label: f.links.safetyCentre },
      { href: "/legal/guidelines", label: f.links.guidelines },
      { href: "/legal/grievance", label: f.links.report },
    ],
  },
  {
    title: f.columns.legal,
    links: [
      { href: "/legal/terms", label: f.links.terms },
      { href: "/legal/ride-terms", label: f.links.rideTerms },
      { href: "/legal/privacy", label: f.links.privacy },
      { href: "/legal/refunds", label: f.links.refunds },
      { href: "/legal/grievance", label: f.links.grievance },
    ],
  },
  {
    title: f.columns.contact,
    links: [
      { href: "/legal/safety", label: f.links.help },
      // Shown once a real support address is configured
      ...(CONTACT ? [{ href: `mailto:${CONTACT}`, label: CONTACT }] : [{ href: "/legal/grievance", label: f.links.report }]),
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="mt-auto bg-espresso text-porcelain">
      <div className="mx-auto max-w-6xl px-4 pt-14 pb-8 sm:px-8">
        <div className="grid gap-10 sm:grid-cols-2 md:grid-cols-[1.2fr_repeat(3,minmax(0,1fr))_minmax(0,1.4fr)]">
          <div>
            <span className="inline-flex items-center gap-2.5">
              <LogoMark className="drop-shadow-[0_0_0.6px_rgb(255_255_255_/_0.55)]" />
              <span className="text-[1.3rem] leading-none font-extrabold tracking-[-0.04em]">CampusLift</span>
            </span>
            <p className="mt-3 max-w-[24ch] text-porcelain/70">{f.tagline}</p>
            <p className="mt-4 text-sm font-semibold text-mauve">{f.campus}</p>
          </div>
          {columns.map((c) => (
            <nav key={c.title} aria-label={c.title}>
              <h2 className="text-sm font-bold tracking-[0.08em] text-porcelain/60 uppercase">{c.title}</h2>
              <ul className="mt-3 flex flex-col">
                {c.links.map((l) => (
                  <li key={l.label}>
                    <Link
                      href={l.href}
                      className="inline-flex min-h-10 items-center [overflow-wrap:anywhere] text-porcelain/80 underline-offset-4 transition-colors hover:text-porcelain hover:underline"
                    >
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <div className="mt-12 flex flex-col gap-2 border-t border-espresso-2 pt-6 text-sm text-porcelain/60 sm:flex-row sm:justify-between">
          <p>{t.legal.platformOnly}</p>
          <p>{f.rights}</p>
        </div>
      </div>
    </footer>
  );
}
