"use client";

import { ThemeProvider } from "next-themes";
import { MotionConfig } from "motion/react";
import { useEffect, type ReactNode } from "react";
import { useUiPrefs } from "@/lib/client/prefs";
import { Toaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { EmailLinkLogin } from "./email-link";
import { SmoothScroll } from "./smooth-scroll";

export function Providers({ children }: { children: ReactNode }) {
  const { reduceMotion, hydrate } = useUiPrefs();
  useEffect(hydrate, [hydrate]);
  return (
    <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
      {/* reducedMotion="user" makes every Motion animation respect the OS setting */}
      <MotionConfig reducedMotion={reduceMotion ? "always" : "user"} transition={{ duration: 0.22, ease: [0.23, 1, 0.32, 1] }}>
        <TooltipProvider delayDuration={250}>
          <SmoothScroll>{children}</SmoothScroll>
          <Toaster position="top-center" closeButton />
          <EmailLinkLogin />
        </TooltipProvider>
      </MotionConfig>
    </ThemeProvider>
  );
}
