"use client";

import Link from "next/link";
import { Menu } from "lucide-react";
import { useMotionValueEvent, useScroll } from "motion/react";
import { useState } from "react";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/brand/theme-toggle";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const links = [
  { href: "/#how-it-works", label: t.nav.howItWorks },
  { href: "/#safety", label: t.nav.safety },
  { href: "/#drivers", label: t.nav.drivers },
];

/** Platform bar: flat on concrete, gains a hard rule once the page scrolls. */
export function SiteHeader() {
  const { scrollY } = useScroll();
  const [scrolled, setScrolled] = useState(false);
  useMotionValueEvent(scrollY, "change", (y) => setScrolled(y > 8));

  return (
    <header
      className={cn(
        "sticky top-0 z-50 border-b-[3px] bg-background/95 pt-[env(safe-area-inset-top)] transition-colors duration-200",
        scrolled ? "border-asphalt" : "border-transparent",
      )}
    >
      <nav aria-label="Main" className="mx-auto flex h-[4.5rem] max-w-[80rem] items-center justify-between gap-3 px-4 sm:px-8">
        <Link href="/" aria-label={t.nav.home} className="-m-1 rounded-md p-1">
          <Logo />
        </Link>

        <ul className="hidden items-center gap-1 md:flex">
          {links.map((l) => (
            <li key={l.href}>
              <Link
                href={l.href}
                className="sign relative inline-flex min-h-11 items-center px-3 text-lg after:absolute after:inset-x-3 after:bottom-2 after:h-[3px] after:origin-left after:scale-x-0 after:bg-sign after:transition-transform after:duration-200 after:ease-out-strong hover:after:scale-x-100"
              >
                {l.label}
              </Link>
            </li>
          ))}
        </ul>

        <div className="flex items-center gap-2">
          <div className="hidden sm:block">
            <ThemeToggle />
          </div>
          <Button asChild variant="ghost" size="sm" className="hidden md:inline-flex">
            <Link href="/auth?mode=login">{t.nav.logIn}</Link>
          </Button>
          <Button asChild size="sm" className="hidden sm:inline-flex">
            <Link href="/auth">{t.nav.getStarted}</Link>
          </Button>

          <Sheet>
            <SheetTrigger asChild>
              <Button variant="outline" size="icon" aria-label={t.nav.openMenu} className="md:hidden">
                <Menu />
              </Button>
            </SheetTrigger>
            <SheetContent side="top" className="border-b-[3px] border-asphalt bg-background p-5 pt-4">
              <div className="flex items-center justify-between pr-10">
                <Logo />
                <SheetTitle className="sr-only">{t.nav.menu}</SheetTitle>
              </div>
              <ul className="mt-4 flex flex-col">
                {links.map((l) => (
                  <li key={l.href} className="border-b-2 border-kerb">
                    <SheetClose asChild>
                      <Link href={l.href} className="sign block py-3 text-3xl">
                        {l.label}
                      </Link>
                    </SheetClose>
                  </li>
                ))}
              </ul>
              <div className="mt-4 flex items-center gap-2">
                <Button asChild size="lg" className="flex-1">
                  <Link href="/auth">{t.nav.getStarted}</Link>
                </Button>
                <Button asChild size="lg" variant="outline">
                  <Link href="/auth?mode=login">{t.nav.logIn}</Link>
                </Button>
                <ThemeToggle />
              </div>
            </SheetContent>
          </Sheet>
        </div>
      </nav>
    </header>
  );
}
