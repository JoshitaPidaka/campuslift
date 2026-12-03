"use client";

import Link from "next/link";
import { LogoMark } from "@/components/brand/logo";
import { t } from "@/lib/i18n";

const f = t.footer;
const columns = [
  {
    title: f.columns.product,
    links: [
      { href: "/#how-it-works", label: f.links.howItWorks },
      { href: "/auth?role=passenger", label: f.links.findRide },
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
      { href: `mailto:${f.links.email}`, label: f.links.email },
    ],
  },
];

export function SiteFooter() {
  return (
    <footer className="mt-auto bg-asphalt text-stone">
      <div className="mx-auto max-w-6xl px-4 pt-14 pb-8 sm:px-8">
        <div className="grid gap-10 sm:grid-cols-2 md:grid-cols-[1.2fr_repeat(3,minmax(0,1fr))_minmax(0,1.4fr)]">
          <div>
            <span className="inline-flex items-center gap-2">
              <LogoMark />
              <span className="sign text-[1.6rem] leading-none">CampusLift</span>
            </span>
            <p className="mt-3 max-w-[24ch] text-stone/70">{f.tagline}</p>
            <p className="sign mt-4 text-sm text-sign">{f.pilot}</p>
          </div>
          {columns.map((c) => (
            <nav key={c.title} aria-label={c.title}>
              <h2 className="text-lg text-sign">{c.title}</h2>
              <ul className="mt-3 flex flex-col">
                {c.links.map((l) => (
                  <li key={l.label}>
                    <Link
                      href={l.href}
                      className="inline-flex min-h-10 items-center [overflow-wrap:anywhere] text-stone/85 underline-offset-4 transition-colors hover:text-sign hover:underline"
                    >
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>
        <div className="mt-12 flex flex-col gap-2 border-t-2 border-asphalt-2 pt-6 text-sm text-stone/65 sm:flex-row sm:justify-between">
          <p>{t.legal.platformOnly}</p>
          <p>{f.rights}</p>
        </div>
      </div>
    </footer>
  );
}
