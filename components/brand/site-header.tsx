"use client";

import Link from "next/link";
import { useMotionValueEvent, useScroll } from "motion/react";
import { useState } from "react";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";


/** Top bar: translucent navy, gains a hairline once the page scrolls. */
export function SiteHeader() {
  const { scrollY } = useScroll();
  const [scrolled, setScrolled] = useState(false);
  useMotionValueEvent(scrollY, "change", (y) => setScrolled(y > 8));

  return (
    <header
      className={cn(
        "sticky top-0 z-50 border-b bg-background/80 pt-[env(safe-area-inset-top)] backdrop-blur-md transition-colors duration-300",
        scrolled ? "border-border" : "border-transparent",
      )}
    >
      <nav aria-label="Main" className="mx-auto flex h-[4.5rem] max-w-[80rem] items-center justify-between gap-3 px-4 sm:px-8">
        <Link href="/" aria-label={t.nav.home} className="-m-1 rounded-md p-1">
          <Logo />
        </Link>

        <div className="flex items-center gap-2">
          <Button asChild variant="outline" size="sm">
            <Link href="/auth?mode=login">{t.nav.logIn}</Link>
          </Button>
        </div>
      </nav>
    </header>
  );
}
