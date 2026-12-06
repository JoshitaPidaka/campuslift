"use client";

import { ArrowRight, LifeBuoy, LogOut, Route, UserCog, UserRound } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useMotionValueEvent, useScroll } from "motion/react";
import { useEffect, useState, useSyncExternalStore } from "react";
import { Avatar } from "@/components/app/kit";
import { ThemeButton } from "@/components/app/shell";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { apiUrl, getToken } from "@/lib/client/api";
import { logOut } from "@/lib/client/session";
import type { Me } from "@/lib/client/types";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const LINKS = [
  { href: "/app/find", label: "Find a ride" },
  { href: "/app/offer", label: "Offer a ride" },
  { href: "/legal/safety", label: "Safety" },
];

// Whether this browser holds a session token. The server always renders the signed-out bar.
const useHasToken = () =>
  useSyncExternalStore(
    () => () => {},
    () => !!getToken(),
    () => false,
  );

/**
 * Who is signed in, checked quietly: a stale token on the landing page just shows the signed-out bar
 * instead of sending the visitor to the login screen.
 */
function useQuietMe(hasToken: boolean) {
  const [me, setMe] = useState<Me | null>(null);
  const [checked, setChecked] = useState(false);
  useEffect(() => {
    if (!hasToken) return;
    const ctrl = new AbortController();
    fetch(apiUrl("/me"), { headers: { Authorization: `Bearer ${getToken()}` }, signal: ctrl.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((u: Me | null) => {
        setMe(u);
        setChecked(true);
      })
      .catch(() => setChecked(true));
    return () => ctrl.abort();
  }, [hasToken]);
  return { me, signedIn: hasToken && (!checked || !!me) };
}

/** Top bar: translucent, gains a hairline once the page scrolls. */
export function SiteHeader() {
  const { scrollY } = useScroll();
  const [scrolled, setScrolled] = useState(false);
  useMotionValueEvent(scrollY, "change", (y) => setScrolled(y > 8));
  const hasToken = useHasToken();
  const { me, signedIn } = useQuietMe(hasToken);

  return (
    <header
      className={cn(
        "sticky top-0 z-50 border-b bg-background/85 pt-[env(safe-area-inset-top)] backdrop-blur-xl backdrop-saturate-150 transition-colors duration-300",
        scrolled ? "border-border" : "border-transparent",
      )}
    >
      <nav aria-label="Main" className="mx-auto flex h-[4.5rem] max-w-[80rem] items-center gap-3 px-4 sm:px-8">
        <Link href="/" aria-label={t.nav.home} className="-m-1 shrink-0 rounded-md p-1">
          <Logo />
        </Link>

        <ul className="ml-6 hidden items-center gap-1 md:flex">
          {LINKS.map((l) => (
            <li key={l.href}>
              <Link
                href={l.href}
                className="inline-flex h-9 items-center rounded-full px-3.5 text-[0.92rem] font-semibold text-porcelain/60 transition-colors hover:bg-porcelain/[0.06] hover:text-porcelain"
              >
                {l.label}
              </Link>
            </li>
          ))}
        </ul>

        <div className="ml-auto flex items-center gap-1.5 sm:gap-2">
          <ThemeButton />
          {signedIn ? (
            <>
              <Button asChild size="sm" className="h-10 gap-1.5 rounded-full px-4 sm:px-5">
                <Link href="/app">
                  Open app <ArrowRight className="hidden size-4 sm:block" aria-hidden />
                </Link>
              </Button>
              <AccountMenu me={me} />
            </>
          ) : (
            <>
              <Link
                href="/auth?mode=login"
                className="hidden h-10 items-center rounded-full px-3.5 text-[0.92rem] font-semibold text-porcelain/80 transition-colors hover:bg-porcelain/[0.06] hover:text-porcelain sm:inline-flex"
              >
                {t.nav.logIn}
              </Link>
              <Button asChild size="sm" className="h-10 rounded-full px-4 sm:hidden">
                <Link href="/auth?mode=login">{t.nav.logIn}</Link>
              </Button>
              <Button asChild size="sm" className="hidden h-10 rounded-full px-5 sm:inline-flex">
                <Link href="/auth">{t.nav.getStarted}</Link>
              </Button>
            </>
          )}
        </div>
      </nav>
    </header>
  );
}

function AccountMenu({ me }: { me: Me | null }) {
  const router = useRouter();
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        aria-label="Account menu"
        className="rounded-full ring-offset-2 ring-offset-background transition-shadow outline-none hover:ring-2 hover:ring-porcelain/25 focus-visible:ring-2 focus-visible:ring-smoky data-[state=open]:ring-2 data-[state=open]:ring-mauve/60"
      >
        {me ? (
          <Avatar user={me} size={38} />
        ) : (
          <span className="grid size-[38px] place-items-center rounded-full bg-porcelain/[0.08] text-porcelain/60">
            <UserRound className="size-4" aria-hidden />
          </span>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        {me && (
          <>
            <DropdownMenuLabel>
              <p className="truncate font-bold">{me.name || "Your account"}</p>
              <p className="truncate text-xs font-medium text-porcelain/50">{me.email || (me.phone ? `+91 ${me.phone}` : "")}</p>
            </DropdownMenuLabel>
            <DropdownMenuSeparator />
          </>
        )}
        <DropdownMenuItem onSelect={() => router.push("/app/profile")}>
          <UserRound aria-hidden /> Profile
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => router.push("/app/rides")}>
          <Route aria-hidden /> My rides
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => router.push("/app/safety")}>
          <LifeBuoy aria-hidden /> Safety centre
        </DropdownMenuItem>
        {me?.is_admin && (
          <DropdownMenuItem onSelect={() => router.push("/admin")}>
            <UserCog aria-hidden /> Admin console
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => logOut("/")}>
          <LogOut aria-hidden /> Log out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
