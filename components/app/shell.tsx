"use client";

import {
  Bell,
  Bike,
  CarFront,
  ChevronRight,
  FileCheck2,
  Home,
  LifeBuoy,
  LogOut,
  Monitor,
  Moon,
  Route,
  Search,
  ShieldCheck,
  Sun,
  UserCog,
  UserRound,
  type LucideIcon,
} from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { toast } from "sonner";
import { Logo } from "@/components/brand/logo";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetDescription, SheetTitle } from "@/components/ui/sheet";
import { api } from "@/lib/client/api";
import { connectLive, useLive } from "@/lib/client/live";
import { logOut, useSession } from "@/lib/client/session";
import type { AppNotification, Me } from "@/lib/client/types";
import { cn } from "@/lib/utils";
import { Avatar, Skeleton } from "./kit";

const NAV = [
  { href: "/app", label: "Home", short: "Home", icon: Home, exact: true },
  { href: "/app/find", label: "Find a ride", short: "Find", icon: Bike },
  { href: "/app/offer", label: "Offer a ride", short: "Offer", icon: CarFront },
  { href: "/app/rides", label: "My rides", short: "Rides", icon: Route },
  { href: "/app/safety", label: "Safety centre", short: "Safety", icon: LifeBuoy },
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

const useMounted = () =>
  useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );

const iconBtn =
  "relative grid size-10 shrink-0 place-items-center rounded-full text-porcelain/70 transition-[background-color,color,transform] hover:bg-porcelain/[0.07] hover:text-porcelain active:scale-95";

export function AppShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const { me, status, load, unread, setUnread } = useSession();
  const [inbox, setInbox] = useState(false);
  const [search, setSearch] = useState(false);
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

  // Cmd/Ctrl + K or "/" opens search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const typing = (e.target as HTMLElement | null)?.closest("input, textarea, [contenteditable=true]");
      if ((e.key === "k" && (e.metaKey || e.ctrlKey)) || (e.key === "/" && !typing)) {
        e.preventDefault();
        setSearch(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useLive(
    (m) => {
      if (m.type !== "notification") return;
      setItems((list) => [m.notification, ...(list ?? [])]);
      setUnread((n) => n + 1);
      toast(m.notification.title, {
        description: m.notification.body || undefined,
        action: m.notification.link ? { label: "View", onClick: () => router.push(m.notification.link) } : undefined,
      });
    },
    [router],
  );

  const openInbox = useCallback(() => {
    setInbox(true);
    if (unread) {
      api("/notifications/read", { method: "POST" }).catch(() => {});
      setUnread(0);
    }
  }, [unread, setUnread]);

  const ready = status === "ready" && me?.onboarded;

  return (
    <div className="flex min-h-svh flex-col">
      <header className="sticky top-0 z-40 border-b border-porcelain/[0.07] bg-navy/80 pt-[env(safe-area-inset-top)] backdrop-blur-xl backdrop-saturate-150">
        <nav aria-label="App" className="mx-auto flex h-16 max-w-[76rem] items-center gap-2 px-4 sm:px-6 lg:gap-6">
          <Link href="/app" className="-m-1 shrink-0 rounded-md p-1" aria-label="CampusLift home">
            <Logo />
          </Link>
          <ul className="hidden items-center gap-0.5 lg:flex">
            {NAV.map((n) => {
              const active = isActive(path, n.href, n.exact);
              return (
                <li key={n.href}>
                  <Link
                    href={n.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "relative inline-flex h-9 items-center rounded-full px-3.5 text-[0.9rem] font-semibold whitespace-nowrap transition-colors",
                      active ? "text-porcelain" : "text-porcelain/55 hover:text-porcelain",
                    )}
                  >
                    {active && (
                      <motion.span
                        layoutId="nav-pill"
                        className="absolute inset-0 rounded-full bg-porcelain/[0.08] ring-1 ring-porcelain/[0.06] ring-inset"
                        transition={{ type: "spring", stiffness: 480, damping: 38 }}
                      />
                    )}
                    <span className="relative">{n.label}</span>
                  </Link>
                </li>
              );
            })}
          </ul>

          <div className="ml-auto flex items-center gap-1 sm:gap-1.5">
            <button
              type="button"
              onClick={() => setSearch(true)}
              className="hidden h-9 items-center gap-2 rounded-full border border-porcelain/10 bg-navy-2/60 pr-2 pl-3 text-sm text-porcelain/50 transition-colors hover:border-porcelain/20 hover:text-porcelain/80 xl:inline-flex"
            >
              <Search className="size-4" aria-hidden />
              <span className="pr-6">Search</span>
              <kbd className="rounded-md border border-porcelain/10 px-1.5 font-sans text-[11px] font-semibold text-porcelain/45">⌘K</kbd>
            </button>
            <button type="button" onClick={() => setSearch(true)} aria-label="Search" className={cn(iconBtn, "xl:hidden")}>
              <Search className="size-[1.15rem]" aria-hidden />
            </button>
            <ThemeButton className="hidden sm:grid" />
            <button
              type="button"
              onClick={openInbox}
              aria-label={unread ? `Notifications, ${unread} new` : "Notifications"}
              className={iconBtn}
            >
              <Bell className="size-[1.15rem]" aria-hidden />
              <AnimatePresence>
                {unread > 0 && (
                  <motion.span
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    exit={{ scale: 0 }}
                    className="absolute top-1 right-1 grid min-w-[1.05rem] place-items-center rounded-full bg-mauve px-1 text-[10px] leading-[1.05rem] font-bold text-navy ring-2 ring-navy"
                  >
                    {unread > 9 ? "9+" : unread}
                  </motion.span>
                )}
              </AnimatePresence>
            </button>
            {me ? <AvatarMenu me={me} /> : <Skeleton className="ml-1 size-9 rounded-full" />}
          </div>
        </nav>
      </header>

      <main id="main" className="mx-auto w-full max-w-[76rem] flex-1 px-4 pt-7 pb-32 sm:px-6 sm:pt-10 lg:pb-20">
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

      {/* Phone and tablet tab bar */}
      <nav
        aria-label="App"
        className="fixed inset-x-0 bottom-0 z-40 border-t border-porcelain/[0.08] bg-navy/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl lg:hidden"
      >
        <ul className="mx-auto grid max-w-xl grid-cols-5">
          {NAV.map((n) => {
            const active = isActive(path, n.href, n.exact);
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
                  <Icon className={cn("size-5 transition-transform", active && "scale-110")} aria-hidden />
                  {n.short}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      <CommandPalette open={search} onOpenChange={setSearch} isAdmin={!!me?.is_admin} />

      <Sheet open={inbox} onOpenChange={setInbox}>
        <SheetContent side="right" className="w-full border-porcelain/10 bg-navy p-0 sm:max-w-md">
          <div className="border-b border-porcelain/[0.07] px-6 pt-6 pb-4">
            <SheetTitle className="text-xl font-bold">Notifications</SheetTitle>
            <SheetDescription className="text-porcelain/55">Requests, confirmations, ride updates and replies to your reports.</SheetDescription>
          </div>
          <div className="flex-1 overflow-y-auto px-3 pb-6" data-lenis-prevent>
            {!items?.length ? (
              <div className="grid place-items-center gap-3 px-6 py-16 text-center">
                <span className="grid size-12 place-items-center rounded-2xl bg-navy-2 text-porcelain/40">
                  <Bell className="size-5" aria-hidden />
                </span>
                <p className="text-sm text-porcelain/55">Nothing yet. Updates about your rides land here.</p>
              </div>
            ) : (
              <ul className="grid gap-1 pt-2">
                {items.map((n) => (
                  <li key={n.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setInbox(false);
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

/* ---------- theme ---------- */

const THEMES = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "Auto", icon: Monitor },
] as const;

export function ThemeButton({ className }: { className?: string }) {
  const { resolvedTheme, setTheme } = useTheme();
  const mounted = useMounted();
  const dark = !mounted || resolvedTheme !== "light";
  return (
    <button
      type="button"
      onClick={() => setTheme(dark ? "light" : "dark")}
      aria-label={dark ? "Switch to light mode" : "Switch to dark mode"}
      className={cn(iconBtn, "overflow-hidden", className)}
    >
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span
          key={dark ? "moon" : "sun"}
          initial={{ y: 14, opacity: 0, rotate: -40 }}
          animate={{ y: 0, opacity: 1, rotate: 0 }}
          exit={{ y: -14, opacity: 0, rotate: 40 }}
          transition={{ duration: 0.28, ease: [0.23, 1, 0.32, 1] }}
          className="grid place-items-center"
        >
          {dark ? <Moon className="size-[1.1rem]" aria-hidden /> : <Sun className="size-[1.15rem]" aria-hidden />}
        </motion.span>
      </AnimatePresence>
    </button>
  );
}

export function ThemeSegment({ className }: { className?: string }) {
  const { theme, setTheme } = useTheme();
  const mounted = useMounted();
  const current = mounted ? (theme ?? "system") : "system";
  return (
    <div role="radiogroup" aria-label="Appearance" className={cn("grid grid-cols-3 gap-1 rounded-xl bg-porcelain/[0.05] p-1", className)}>
      {THEMES.map((t) => {
        const on = current === t.value;
        return (
          <button
            key={t.value}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={(e) => {
              e.preventDefault();
              setTheme(t.value);
            }}
            className={cn(
              "flex h-8 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors",
              on ? "bg-navy-2 text-porcelain shadow-sm ring-1 ring-porcelain/10" : "text-porcelain/55 hover:text-porcelain",
            )}
          >
            <t.icon className="size-3.5" aria-hidden />
            {t.label}
          </button>
        );
      })}
    </div>
  );
}

/* ---------- avatar menu ---------- */

function contactLine(me: Me) {
  if (me.email) return me.email;
  if (me.phone) return `+91 ${me.phone.slice(0, 5)} ${me.phone.slice(5)}`;
  return "";
}

function AvatarMenu({ me }: { me: Me }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const verified = me.driver_verified || me.id_verified;
  return (
    <DropdownMenu modal={false}>
      <DropdownMenuTrigger
        aria-label="Account menu"
        className="ml-1 rounded-full ring-offset-2 ring-offset-navy transition-shadow outline-none hover:ring-2 hover:ring-porcelain/25 focus-visible:ring-2 focus-visible:ring-smoky data-[state=open]:ring-2 data-[state=open]:ring-mauve/60"
      >
        <Avatar user={me} size={36} />
      </DropdownMenuTrigger>
      <DropdownMenuContent className="w-[17.5rem]">
        <DropdownMenuLabel>
          <div className="flex items-center gap-3">
            <Avatar user={me} size={40} />
            <div className="min-w-0">
              <p className="truncate text-sm font-bold">{me.name}</p>
              <p className="truncate text-xs font-medium text-porcelain/50">{contactLine(me)}</p>
            </div>
          </div>
          <p
            className={cn(
              "mt-3 inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold",
              verified ? "bg-sage/15 text-ok" : "bg-porcelain/[0.06] text-porcelain/60",
            )}
          >
            <ShieldCheck className="size-3.5" aria-hidden />
            {me.driver_verified ? "Verified driver" : me.id_verified ? "Aadhaar verified" : "Not verified yet"}
          </p>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => router.push("/app/profile")}>
          <UserRound aria-hidden /> Profile
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => router.push("/app/verify")}>
          <FileCheck2 aria-hidden /> Documents and bike
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => router.push("/app/safety")}>
          <LifeBuoy aria-hidden /> Safety centre
        </DropdownMenuItem>
        {me.is_admin && (
          <DropdownMenuItem onSelect={() => router.push("/admin")}>
            <UserCog aria-hidden /> Admin console
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <div className="px-1.5 pt-1 pb-1.5">
          <p className="px-1.5 pb-1.5 text-[11px] font-bold tracking-wide text-porcelain/40 uppercase">Appearance</p>
          <ThemeSegment />
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          disabled={busy}
          onSelect={(e) => {
            e.preventDefault();
            setBusy(true);
            logOut();
          }}
          className="text-bad data-[highlighted]:text-bad [&_svg]:text-bad"
        >
          <LogOut aria-hidden /> {busy ? "Logging out…" : "Log out"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/* ---------- search ---------- */

type Command = { label: string; hint: string; href: string; icon: LucideIcon; group: string; keywords?: string };

const COMMANDS: Command[] = [
  { group: "Go to", label: "Home", hint: "Today at a glance", href: "/app", icon: Home },
  { group: "Go to", label: "Find a ride", hint: "Search seats on rides going your way", href: "/app/find", icon: Bike, keywords: "search seat book" },
  { group: "Go to", label: "Offer a ride", hint: "Publish the trip you already make", href: "/app/offer", icon: CarFront, keywords: "driver publish" },
  { group: "Go to", label: "My rides", hint: "Requests, bookings and trips", href: "/app/rides", icon: Route, keywords: "bookings trips history" },
  { group: "Go to", label: "Safety centre", hint: "SOS, trip sharing, reports", href: "/app/safety", icon: LifeBuoy, keywords: "sos emergency help" },
  { group: "Go to", label: "Profile", hint: "Personal details and trust profile", href: "/app/profile", icon: UserRound, keywords: "account" },
  { group: "Go to", label: "Documents and bike", hint: "Aadhaar, driving licence, RC", href: "/app/verify", icon: FileCheck2, keywords: "verify aadhaar licence rc upload" },
  { group: "Do", label: "Report an issue", hint: "Raise a ticket with our team", href: "/app/safety#report", icon: LifeBuoy, keywords: "complaint ticket support" },
  { group: "Do", label: "Share my trip", hint: "Send a live link to someone you trust", href: "/app/safety#share", icon: ShieldCheck },
  { group: "Do", label: "Active sessions", hint: "See and sign out other devices", href: "/app/profile#sessions", icon: Monitor, keywords: "devices logout" },
  { group: "Do", label: "Privacy and data", hint: "Location sharing, download my data", href: "/app/safety#privacy", icon: ShieldCheck, keywords: "download export consent" },
  { group: "Read", label: "Terms of use", hint: "Platform-only, payments and liability", href: "/legal/terms", icon: FileCheck2 },
  { group: "Read", label: "Privacy notice", hint: "What we keep and why", href: "/legal/privacy", icon: FileCheck2 },
];

function CommandPalette({ open, onOpenChange, isAdmin }: { open: boolean; onOpenChange: (v: boolean) => void; isAdmin: boolean }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [active, setActive] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);

  const results = useMemo(() => {
    const all = isAdmin
      ? [...COMMANDS, { group: "Go to", label: "Admin console", hint: "Stats, approvals, reports", href: "/admin", icon: UserCog, keywords: "admin review" }]
      : COMMANDS;
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    return all.filter((c) => words.every((w) => `${c.label} ${c.hint} ${c.keywords ?? ""}`.toLowerCase().includes(w)));
  }, [q, isAdmin]);

  const go = (c: Command | undefined) => {
    if (!c) return;
    onOpenChange(false);
    setQ("");
    router.push(c.href);
  };

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>(`[data-index="${active}"]`)?.scrollIntoView({ block: "nearest" });
  }, [active]);

  let index = -1;
  const groups = [...new Set(results.map((r) => r.group))];

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        onOpenChange(v);
        if (!v) setQ("");
        setActive(0);
      }}
    >
      <DialogContent showCloseButton={false} className="top-[18%] max-w-[calc(100%-2rem)] translate-y-0 gap-0 overflow-hidden rounded-2xl border-porcelain/10 bg-navy-2 p-0 sm:max-w-lg">
        <DialogTitle className="sr-only">Search CampusLift</DialogTitle>
        <DialogDescription className="sr-only">Jump to a page or action.</DialogDescription>
        <div className="flex items-center gap-3 border-b border-porcelain/[0.08] px-4">
          <Search className="size-4 shrink-0 text-porcelain/45" aria-hidden />
          <input
            autoFocus
            value={q}
            onChange={(e) => {
              setQ(e.target.value);
              setActive(0);
            }}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown") {
                e.preventDefault();
                setActive((a) => Math.min(results.length - 1, a + 1));
              } else if (e.key === "ArrowUp") {
                e.preventDefault();
                setActive((a) => Math.max(0, a - 1));
              } else if (e.key === "Enter") {
                e.preventDefault();
                go(results[active]);
              }
            }}
            placeholder="Search pages and actions"
            aria-label="Search pages and actions"
            role="combobox"
            aria-expanded
            aria-controls="cl-command-list"
            aria-activedescendant={results[active] ? `cmd-${active}` : undefined}
            className="h-14 flex-1 bg-transparent text-[16px] text-porcelain outline-none placeholder:text-porcelain/35"
          />
          <kbd className="rounded-md border border-porcelain/10 px-1.5 text-[11px] font-semibold text-porcelain/40">Esc</kbd>
        </div>
        <ul id="cl-command-list" role="listbox" ref={listRef} className="max-h-[min(24rem,60svh)] overflow-y-auto p-2" data-lenis-prevent>
          {!results.length && <li className="px-3 py-8 text-center text-sm text-porcelain/50">Nothing matches “{q}”.</li>}
          {groups.map((g) => (
            <li key={g} role="presentation">
              <p className="px-3 pt-2 pb-1 text-[11px] font-bold tracking-wide text-porcelain/40 uppercase">{g}</p>
              <ul role="presentation">
                {results
                  .filter((r) => r.group === g)
                  .map((c) => {
                    index += 1;
                    const i = index;
                    const on = i === active;
                    return (
                      <li
                        key={c.href + c.label}
                        id={`cmd-${i}`}
                        role="option"
                        aria-selected={on}
                        data-index={i}
                        onMouseMove={() => setActive(i)}
                        onClick={() => go(c)}
                        className={cn(
                          "flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 transition-colors",
                          on ? "bg-porcelain/[0.07]" : "",
                        )}
                      >
                        <span className={cn("grid size-8 shrink-0 place-items-center rounded-lg", on ? "bg-mauve text-navy" : "bg-porcelain/[0.06] text-porcelain/60")}>
                          <c.icon className="size-4" aria-hidden />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-semibold">{c.label}</span>
                          <span className="block truncate text-xs text-porcelain/50">{c.hint}</span>
                        </span>
                        {on && <ChevronRight className="size-4 text-porcelain/40" aria-hidden />}
                      </li>
                    );
                  })}
              </ul>
            </li>
          ))}
        </ul>
      </DialogContent>
    </Dialog>
  );
}

/** Shown while the shell streams in on routes whose URL is only known at request time. */
export function ShellFallback() {
  return (
    <div className="min-h-svh">
      <div className="sticky top-0 z-40 border-b border-porcelain/[0.07] bg-navy/85 pt-[env(safe-area-inset-top)]">
        <div className="mx-auto flex h-16 max-w-[76rem] items-center px-4 sm:px-6">
          <Logo />
        </div>
      </div>
    </div>
  );
}
