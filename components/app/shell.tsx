"use client";

import { Bell, Bike, CarFront, Home, Route, UserRound } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useCallback, useEffect, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { Logo } from "@/components/brand/logo";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { api } from "@/lib/client/api";
import { connectLive, useLive } from "@/lib/client/live";
import { useSession } from "@/lib/client/session";
import type { AppNotification } from "@/lib/client/types";
import { cn } from "@/lib/utils";
import { Avatar, Skeleton } from "./kit";

const NAV = [
  { href: "/app", label: "Home", icon: Home, exact: true },
  { href: "/app/find", label: "Find a ride", short: "Find", icon: Bike },
  { href: "/app/offer", label: "Offer a ride", short: "Offer", icon: CarFront },
  { href: "/app/rides", label: "My rides", short: "Rides", icon: Route },
];

function isActive(path: string, href: string, exact?: boolean) {
  return exact ? path === href : path === href || path.startsWith(href + "/");
}

function timeAgo(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });
}

export function AppShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const { me, status, load, unread, setUnread } = useSession();
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AppNotification[] | null>(null);

  useEffect(() => {
    load().then((u) => {
      if (!u) router.replace(`/auth?next=${encodeURIComponent(location.pathname + location.search)}`);
      else if (!u.onboarded) router.replace("/auth");
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (status !== "ready") return;
    api<AppNotification[]>("/notifications")
      .then((n) => {
        setItems(n);
        setUnread(n.filter((x) => !x.read).length);
      })
      .catch(() => {});
    return connectLive();
  }, [status, setUnread]);

  useLive(
    (m) => {
      if (m.type !== "notification") return;
      setItems((list) => [m.notification, ...(list ?? [])]);
      setUnread((n) => n + 1);
      toast(m.notification.title, {
        description: m.notification.body || undefined,
        action: m.notification.link
          ? { label: "View", onClick: () => router.push(m.notification.link) }
          : undefined,
      });
    },
    [router],
  );

  const openInbox = useCallback(() => {
    setOpen(true);
    if (unread) {
      api("/notifications/read", { method: "POST" }).catch(() => {});
      setUnread(0);
    }
  }, [unread, setUnread]);

  const ready = status === "ready" && me?.onboarded;

  return (
    <div className="flex min-h-svh flex-col">
      <header className="sticky top-0 z-40 border-b border-porcelain/[0.06] bg-navy/85 pt-[env(safe-area-inset-top)] backdrop-blur-md">
        <nav aria-label="App" className="mx-auto flex h-16 max-w-[72rem] items-center gap-6 px-4 sm:px-8">
          <Link href="/app" className="-m-1 rounded-md p-1" aria-label="CampusLift home">
            <Logo />
          </Link>
          <ul className="ml-4 hidden items-center gap-1 md:flex">
            {NAV.map((n) => {
              const active = isActive(path, n.href, n.exact);
              return (
                <li key={n.href}>
                  <Link
                    href={n.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "relative inline-flex h-10 items-center rounded-full px-4 text-sm font-semibold transition-colors",
                      active ? "text-porcelain" : "text-porcelain/55 hover:text-porcelain",
                    )}
                  >
                    {active && (
                      <motion.span
                        layoutId="nav-pill"
                        className="absolute inset-0 rounded-full bg-porcelain/[0.08]"
                        transition={{ type: "spring", stiffness: 480, damping: 38 }}
                      />
                    )}
                    <span className="relative">{n.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>
          <div className="ml-auto flex items-center gap-2">
            <button
              type="button"
              onClick={openInbox}
              aria-label={unread ? `Notifications, ${unread} new` : "Notifications"}
              className="relative grid size-10 place-items-center rounded-full text-porcelain/75 transition-colors hover:bg-porcelain/[0.06] hover:text-porcelain"
            >
              <Bell className="size-5" aria-hidden />
              <AnimatePresence>
                {unread > 0 && (
                  <motion.span
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    exit={{ scale: 0 }}
                    className="absolute top-1.5 right-1.5 grid min-w-4 place-items-center rounded-full bg-mauve px-1 text-[10px] leading-4 font-bold text-navy"
                  >
                    {unread > 9 ? "9+" : unread}
                  </motion.span>
                )}
              </AnimatePresence>
            </button>
            <Link
              href="/app/profile"
              aria-label="Profile"
              className="hidden rounded-full ring-offset-2 ring-offset-navy transition-shadow hover:ring-2 hover:ring-porcelain/20 md:block"
            >
              {me ? <Avatar user={me} size={36} /> : <Skeleton className="size-9 rounded-full" />}
            </Link>
          </div>
        </nav>
      </header>

      <main id="main" className="mx-auto w-full max-w-[72rem] flex-1 px-4 pt-8 pb-32 sm:px-8 sm:pt-12 md:pb-20">
        {ready ? (
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={path}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0, transition: { duration: 0.3, ease: [0.23, 1, 0.32, 1] } }}
              exit={{ opacity: 0, transition: { duration: 0.12 } }}
            >
              {children}
            </motion.div>
          </AnimatePresence>
        ) : (
          <div className="grid gap-4" aria-busy>
            <Skeleton className="h-10 w-64" />
            <Skeleton className="h-48" />
            <Skeleton className="h-32" />
          </div>
        )}
      </main>

      {/* Phone tab bar */}
      <nav
        aria-label="App"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-porcelain/[0.07] bg-navy/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
      >
        <ul className="grid grid-cols-5">
          {[...NAV, { href: "/app/profile", label: "Profile", short: "You", icon: UserRound }].map((n) => {
            const active = isActive(path, n.href, "exact" in n ? n.exact : false);
            const Icon = n.icon;
            return (
              <li key={n.href}>
                <Link
                  href={n.href}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "relative flex h-16 flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors",
                    active ? "text-porcelain" : "text-porcelain/50",
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId="tab-dot"
                      className="absolute top-0 h-0.5 w-8 rounded-full bg-mauve"
                      transition={{ type: "spring", stiffness: 480, damping: 38 }}
                    />
                  )}
                  <Icon className="size-5" aria-hidden />
                  {"short" in n ? n.short : n.label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="right" className="w-full border-porcelain/10 bg-navy p-0 sm:max-w-md">
          <div className="border-b border-porcelain/[0.07] px-6 pt-6 pb-4">
            <SheetTitle className="text-xl font-bold">Notifications</SheetTitle>
            <SheetDescription className="text-porcelain/55">Requests, confirmations and ride updates.</SheetDescription>
          </div>
          <div className="flex-1 overflow-y-auto px-3 pb-6" data-lenis-prevent>
            {!items?.length ? (
              <p className="px-3 py-10 text-center text-sm text-porcelain/50">Nothing yet. Updates about your rides land here.</p>
            ) : (
              <ul className="grid gap-1">
                {items.map((n) => (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        if (n.link) router.push(n.link);
                      }}
                      className="flex w-full gap-3 rounded-2xl px-3 py-3.5 text-left transition-colors hover:bg-porcelain/[0.05]"
                    >
                      <span className={cn("mt-1.5 size-2 shrink-0 rounded-full", n.read ? "bg-porcelain/15" : "bg-mauve")} />
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold">{n.title}</span>
                        {n.body && <span className="mt-0.5 block text-sm text-porcelain/60">{n.body}</span>}
                        <span className="mt-1 block text-xs text-porcelain/40">{timeAgo(n.created_at)}</span>
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </SheetContent>
      </Sheet>
    </div>
  );
}

/** Shown while the shell streams in on routes whose URL is only known at request time. */
export function ShellFallback() {
  return (
    <div className="min-h-svh">
      <div className="sticky top-0 z-40 border-b border-porcelain/[0.06] bg-navy/85 pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex h-16 max-w-[72rem] items-center px-4 sm:px-8">
          <Logo />
        </div>
      </div>
    </div>
  );
}
