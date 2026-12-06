"use client";

import { ArrowLeft, FileCheck2, Flag, LayoutDashboard, LogOut, MapPin, Users, type LucideIcon } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { Logo } from "@/components/brand/logo";
import { Avatar, Skeleton } from "@/components/app/kit";
import { ThemeButton } from "@/components/app/shell";
import { api } from "@/lib/client/api";
import { logOut, useSession } from "@/lib/client/session";
import { cn } from "@/lib/utils";

export interface Overview {
  members: number;
  new_this_week: number;
  verified_drivers: number;
  verified_ids: number;
  open_trips: number;
  open_requests: number;
  bookings: number;
  bookings_this_week: number;
  completed: number;
  pending_documents: number;
  open_reports: number;
  urgent_reports: number;
}

type Counts = { overview: Overview | null; refresh: () => void };
const CountsContext = createContext<Counts>({ overview: null, refresh: () => {} });
/** The console's figures, shared so a page can refresh the sidebar badges after a change. */
export const useAdminCounts = () => useContext(CountsContext);

const NAV: { href: string; label: string; icon: LucideIcon; exact?: boolean; count?: (o: Overview) => number; urgent?: (o: Overview) => boolean }[] = [
  { href: "/admin", label: "Overview", icon: LayoutDashboard, exact: true },
  { href: "/admin/documents", label: "Documents", icon: FileCheck2, count: (o) => o.pending_documents },
  { href: "/admin/reports", label: "Reports", icon: Flag, count: (o) => o.open_reports, urgent: (o) => o.urgent_reports > 0 },
  { href: "/admin/zones", label: "Pickup zones", icon: MapPin },
  { href: "/admin/members", label: "Members", icon: Users },
];

const isActive = (path: string, href: string, exact?: boolean) => (exact ? path === href : path === href || path.startsWith(href + "/"));

function CountBadge({ n, urgent, active }: { n: number; urgent?: boolean; active?: boolean }) {
  if (!n) return null;
  return (
    <span
      className={cn(
        "figures ml-auto grid h-5 min-w-5 place-items-center rounded-full px-1.5 text-[11px] font-bold",
        urgent ? "bg-stop text-white" : active ? "bg-mauve text-navy" : "bg-porcelain/[0.09] text-porcelain/70",
      )}
    >
      {n > 99 ? "99+" : n}
    </span>
  );
}

export function AdminShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const router = useRouter();
  const { me, status, load } = useSession();
  const [overview, setOverview] = useState<Overview | null>(null);

  useEffect(() => {
    load().then((u) => {
      if (!u) router.replace(`/auth?next=${encodeURIComponent(location.pathname)}`);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const refresh = useCallback(() => {
    api<Overview>("/admin/overview").then(setOverview).catch(() => {});
  }, []);

  useEffect(() => {
    if (me?.is_admin) refresh();
  }, [me?.is_admin, refresh, path]);

  if (status === "ready" && me && !me.is_admin) {
    return (
      <main className="grid min-h-svh place-items-center px-6">
        <div className="max-w-sm text-center">
          <Logo className="justify-center" />
          <h1 className="mt-8 text-2xl">Admins only</h1>
          <p className="mt-2 text-porcelain/60">
            This console is for the CampusLift team. If you should have access, ask an admin to add your email to the admin list.
          </p>
          <Link
            href="/app"
            className="mt-6 inline-flex h-11 items-center gap-2 rounded-full bg-mauve px-5 text-sm font-semibold text-navy transition-colors hover:bg-mauve-deep"
          >
            <ArrowLeft className="size-4" aria-hidden /> Back to the app
          </Link>
        </div>
      </main>
    );
  }

  const ready = status === "ready" && !!me?.is_admin;
  const current = NAV.find((n) => isActive(path, n.href, n.exact));

  return (
    <CountsContext.Provider value={{ overview, refresh }}>
      <div className="min-h-svh lg:grid lg:grid-cols-[16.5rem_minmax(0,1fr)]">
        {/* Desktop sidebar */}
        <aside className="sticky top-0 hidden h-svh flex-col border-r border-porcelain/[0.07] bg-navy-2/40 px-4 py-6 lg:flex">
          <div className="flex items-center justify-between px-2">
            <Link href="/admin" className="-m-1 rounded-md p-1" aria-label="Admin overview">
              <Logo />
            </Link>
          </div>
          <p className="mt-6 px-3 text-[11px] font-bold tracking-[0.14em] text-porcelain/40 uppercase">Admin console</p>
          <nav aria-label="Admin" className="mt-2">
            <ul className="grid gap-0.5">
              {NAV.map((n) => {
                const active = isActive(path, n.href, n.exact);
                return (
                  <li key={n.href}>
                    <Link
                      href={n.href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "relative flex h-10 items-center gap-3 rounded-xl px-3 text-[0.92rem] font-semibold transition-colors",
                        active ? "text-porcelain" : "text-porcelain/60 hover:bg-porcelain/[0.04] hover:text-porcelain",
                      )}
                    >
                      {active && (
                        <motion.span
                          layoutId="admin-nav"
                          className="absolute inset-0 rounded-xl bg-porcelain/[0.07] ring-1 ring-porcelain/[0.06] ring-inset"
                          transition={{ type: "spring", stiffness: 480, damping: 38 }}
                        />
                      )}
                      <n.icon className={cn("relative size-[1.1rem]", active ? "text-mauve" : "text-porcelain/45")} aria-hidden />
                      <span className="relative">{n.label}</span>
                      {overview && n.count && (
                        <span className="relative ml-auto">
                          <CountBadge n={n.count(overview)} urgent={n.urgent?.(overview)} active={active} />
                        </span>
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>

          <div className="mt-auto grid min-w-0 gap-2">
            <div className="flex min-w-0 items-center gap-3 rounded-2xl bg-porcelain/[0.04] p-3 ring-1 ring-porcelain/[0.05] ring-inset">
              {me ? <Avatar user={me} size={36} /> : <Skeleton className="size-9 shrink-0 rounded-full" />}
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{me?.name || "Admin"}</p>
                <p className="truncate text-xs text-porcelain/50">{me?.email || (me?.phone ? `+91 ${me.phone}` : "")}</p>
              </div>
            </div>
            <div className="flex items-center gap-1">
              <Link
                href="/app"
                className="flex h-10 min-w-0 flex-1 items-center gap-2.5 rounded-xl px-3 text-sm font-semibold text-porcelain/60 transition-colors hover:bg-porcelain/[0.04] hover:text-porcelain"
              >
                <ArrowLeft className="size-4 shrink-0" aria-hidden /> <span className="truncate">Back to the app</span>
              </Link>
              <ThemeButton />
              <button
                type="button"
                onClick={() => logOut()}
                aria-label="Log out"
                title="Log out"
                className="grid size-10 shrink-0 place-items-center rounded-full text-porcelain/60 transition-colors hover:bg-porcelain/[0.07] hover:text-porcelain"
              >
                <LogOut className="size-4" aria-hidden />
              </button>
            </div>
          </div>
        </aside>

        {/* Phone and tablet header */}
        <header className="sticky top-0 z-40 border-b border-porcelain/[0.07] bg-navy/85 pt-[env(safe-area-inset-top)] backdrop-blur-xl lg:hidden">
          <div className="flex h-14 items-center gap-2 px-4 sm:px-6">
            <Link href="/admin" className="-m-1 rounded-md p-1" aria-label="Admin overview">
              <Logo />
            </Link>
            <span className="rounded-full bg-mauve/15 px-2 py-0.5 text-[11px] font-bold text-rose">Admin</span>
            <div className="ml-auto flex items-center gap-1">
              <ThemeButton />
              <Link
                href="/app"
                aria-label="Back to the app"
                className="grid size-10 place-items-center rounded-full text-porcelain/70 transition-colors hover:bg-porcelain/[0.07] hover:text-porcelain"
              >
                <ArrowLeft className="size-[1.15rem]" aria-hidden />
              </Link>
            </div>
          </div>
          <nav aria-label="Admin" className="-mb-px overflow-x-auto px-2 [scrollbar-width:none] sm:px-4">
            <ul className="flex w-max gap-1">
              {NAV.map((n) => {
                const active = isActive(path, n.href, n.exact);
                return (
                  <li key={n.href}>
                    <Link
                      href={n.href}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "relative flex h-11 items-center gap-2 px-3 text-sm font-semibold whitespace-nowrap transition-colors",
                        active ? "text-porcelain" : "text-porcelain/55",
                      )}
                    >
                      {n.label}
                      {overview && n.count && <CountBadge n={n.count(overview)} urgent={n.urgent?.(overview)} active={active} />}
                      {active && (
                        <motion.span
                          layoutId="admin-tab"
                          className="absolute inset-x-2 bottom-0 h-0.5 rounded-full bg-mauve"
                          transition={{ type: "spring", stiffness: 480, damping: 38 }}
                        />
                      )}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        </header>

        <main id="main" className="min-w-0 px-4 pt-7 pb-24 sm:px-6 sm:pt-10 lg:px-10 lg:pt-12">
          <div className="mx-auto max-w-[64rem]">
            {ready ? (
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={current?.href ?? path}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0, transition: { duration: 0.28, ease: [0.23, 1, 0.32, 1] } }}
                  exit={{ opacity: 0, transition: { duration: 0.1 } }}
                >
                  {children}
                </motion.div>
              </AnimatePresence>
            ) : (
              <div className="grid gap-4" aria-busy>
                <Skeleton className="h-10 w-64" />
                <Skeleton className="h-32" />
                <Skeleton className="h-64" />
              </div>
            )}
          </div>
        </main>
      </div>
    </CountsContext.Provider>
  );
}

/** Title row for each console page. */
export function AdminTitle({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <header className="mb-8 flex flex-wrap items-end justify-between gap-4">
      <div className="min-w-0">
        <h1 className="text-[1.9rem] sm:text-[2.3rem]">{title}</h1>
        {children && <p className="mt-2 max-w-[40rem] leading-relaxed text-porcelain/60">{children}</p>}
      </div>
      {action}
    </header>
  );
}
