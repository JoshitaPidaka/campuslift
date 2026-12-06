"use client";

import { ArrowRight, ExternalLink, FileCheck2, Flag, MapPin, Pencil, Plus, Search, Trash2, Users } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { DocumentQueue } from "@/components/app/admin";
import { Avatar, Badge, Card, Empty, Field, Segmented, Skeleton, Spinner, Stat, TextArea, TextInput, listMotion } from "@/components/app/kit";
import { MapView, type MapMarker } from "@/components/map/map-view";
import { Button } from "@/components/ui/button";
import { api, type ApiError } from "@/lib/client/api";
import { prettyDate, timeAgo } from "@/lib/client/format";
import type { PickupZone, PublicUser, Report, ReportStatus } from "@/lib/client/types";
import { cn } from "@/lib/utils";
import { AdminTitle, useAdminCounts } from "./shell";

/* ---------- overview ---------- */

export function OverviewPage() {
  const { overview: o } = useAdminCounts();
  const n = (v: number | undefined) => (o ? v : "–");
  const todo = [
    {
      href: "/admin/documents",
      icon: FileCheck2,
      title: "Review documents",
      body: o?.pending_documents ? `${o.pending_documents} waiting for a decision` : "Nothing waiting",
      hot: !!o?.pending_documents,
    },
    {
      href: "/admin/reports",
      icon: Flag,
      title: "Answer reports",
      body: o?.open_reports
        ? `${o.open_reports} open${o.urgent_reports ? `, ${o.urgent_reports} urgent` : ""}`
        : "No open reports",
      hot: !!o?.urgent_reports,
    },
    { href: "/admin/zones", icon: MapPin, title: "Pickup zones", body: "Approve the places drivers can stop", hot: false },
    { href: "/admin/members", icon: Users, title: "Members", body: "Look someone up by name, email or phone", hot: false },
  ];
  return (
    <>
      <AdminTitle title="Overview">Live figures from the database. Sample accounts are left out.</AdminTitle>

      <section aria-label="Figures" className="grid gap-3">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat value={n(o?.members)} label="Members" hint={o ? `${o.new_this_week} joined this week` : undefined} />
          <Stat value={n(o?.verified_drivers)} label="Verified drivers" />
          <Stat value={n(o?.verified_ids)} label="Verified riders" />
          <Stat value={n(o?.open_trips)} label="Open rides" hint={o ? `${o.open_requests} ride requests open` : undefined} />
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          <Stat value={n(o?.bookings)} label="Bookings" hint={o ? `${o.bookings_this_week} this week` : undefined} />
          <Stat value={n(o?.completed)} label="Completed rides" />
          <Stat value={n(o?.pending_documents)} label="Documents to review" />
          <Stat value={n(o?.open_reports)} label="Open reports" hint={o?.urgent_reports ? `${o.urgent_reports} urgent` : undefined} />
        </div>
      </section>

      <h2 className="mt-12 mb-4 text-lg font-bold">Jump to</h2>
      <motion.ul variants={listMotion.container} initial="hidden" animate="show" className="grid gap-3 sm:grid-cols-2">
        {todo.map((t) => (
          <motion.li key={t.href} variants={listMotion.item}>
            <Link
              href={t.href}
              className="group flex items-center gap-4 rounded-[1.25rem] border border-porcelain/[0.08] bg-navy-2/55 p-4 transition-[border-color,transform] hover:-translate-y-0.5 hover:border-porcelain/20 sm:p-5"
            >
              <span className={cn("grid size-11 shrink-0 place-items-center rounded-xl", t.hot ? "bg-mauve text-navy" : "bg-porcelain/[0.06] text-mauve")}>
                <t.icon className="size-5" aria-hidden />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block font-bold">{t.title}</span>
                <span className="block truncate text-sm text-porcelain/55">{t.body}</span>
              </span>
              <ArrowRight className="size-4 text-porcelain/40 transition-transform group-hover:translate-x-0.5" aria-hidden />
            </Link>
          </motion.li>
        ))}
      </motion.ul>

      <p className="mt-10 text-sm leading-relaxed text-porcelain/45">
        CampusLift is a platform only. Cost sharing is settled between members in cash or UPI, so there are no payments to reconcile here.
      </p>
    </>
  );
}

/* ---------- documents ---------- */

export function DocumentsPage() {
  const { refresh } = useAdminCounts();
  return (
    <>
      <AdminTitle title="Documents">
        Aadhaar, driving licence and RC are required to offer rides. An AI check reads each upload first; you check the official record and
        decide.
      </AdminTitle>
      <DocumentQueue onChange={refresh} />
    </>
  );
}

/* ---------- reports ---------- */

const STATUS: Record<ReportStatus, { label: string; tone: "warn" | "info" | "ok" }> = {
  open: { label: "Open", tone: "warn" },
  in_progress: { label: "In progress", tone: "info" },
  resolved: { label: "Resolved", tone: "ok" },
};

type Filter = "active" | "resolved" | "all";

export function ReportsPage() {
  const { refresh } = useAdminCounts();
  const [filter, setFilter] = useState<Filter>("active");
  const [list, setList] = useState<Report[] | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    api<Report[]>(`/admin/reports?status=${filter}`)
      .then((r) => live && setList(r))
      .catch(() => live && setList([]));
    return () => {
      live = false;
    };
  }, [filter]);

  const saved = (r: Report) => {
    setList((l) => {
      const next = l?.map((x) => (x.id === r.id ? r : x)) ?? null;
      return filter === "active" && r.status === "resolved" ? (next?.filter((x) => x.id !== r.id) ?? null) : next;
    });
    refresh();
  };

  return (
    <>
      <AdminTitle
        title="Reports"
        action={
          <Segmented<Filter>
            id="report-filter"
            className="w-full sm:w-80"
            value={filter}
            onChange={(v) => {
              setList(null);
              setFilter(v);
            }}
            options={[
              { value: "active", label: "Open" },
              { value: "resolved", label: "Resolved" },
              { value: "all", label: "All" },
            ]}
          />
        }
      >
        What members send from the Safety centre. Urgent ones come first. Every status change and note you save is sent to the member.
      </AdminTitle>
      {!list ? (
        <div className="grid gap-3">
          <Skeleton className="h-24" />
          <Skeleton className="h-24" />
        </div>
      ) : !list.length ? (
        <Empty title={filter === "active" ? "No open reports" : "Nothing here"} body="Reports from members appear here, with a notification for each." />
      ) : (
        <motion.ul variants={listMotion.container} initial="hidden" animate="show" className="grid gap-3">
          {list.map((r) => (
            <motion.li key={r.id} variants={listMotion.item}>
              <ReportRow r={r} open={open === r.id} onToggle={() => setOpen(open === r.id ? null : r.id)} onSaved={saved} />
            </motion.li>
          ))}
        </motion.ul>
      )}
    </>
  );
}

function ReportRow({ r, open, onToggle, onSaved }: { r: Report; open: boolean; onToggle: () => void; onSaved: (r: Report) => void }) {
  const [status, setStatus] = useState<ReportStatus>(r.status);
  const [note, setNote] = useState(r.admin_note);
  const [busy, setBusy] = useState(false);
  const s = STATUS[r.status];

  async function save() {
    setBusy(true);
    try {
      const next = await api<Report>(`/admin/reports/${r.id}`, { body: { status, admin_note: note } });
      toast.success(`${r.case} saved. The member has been notified.`);
      onSaved(next);
    } catch (e) {
      toast.error((e as ApiError).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className={cn(
        "rounded-[1.25rem] border bg-navy-2/55 transition-colors",
        r.priority === "urgent" && r.status !== "resolved" ? "border-stop/40" : "border-porcelain/[0.08]",
      )}
    >
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-start gap-4 p-4 text-left sm:p-5">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="figures text-sm font-bold text-porcelain/50">{r.case}</span>
            <span className="font-bold">{r.category_label}</span>
            {r.priority === "urgent" && <Badge tone="bad">Urgent</Badge>}
            <Badge tone={s.tone}>{s.label}</Badge>
          </div>
          <p className={cn("mt-1.5 text-sm leading-relaxed text-porcelain/65", !open && "line-clamp-2")}>{r.body}</p>
          <p className="mt-2 text-xs text-porcelain/45">
            {r.user?.name || "Member"} · {timeAgo(r.created_at)}
            {r.booking_id ? " · ride record attached" : ""}
          </p>
        </div>
        <ArrowRight className={cn("mt-1 size-4 shrink-0 text-porcelain/40 transition-transform", open && "rotate-90")} aria-hidden />
      </button>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: [0.23, 1, 0.32, 1] }}
            className="overflow-hidden"
          >
            <div className="grid gap-5 border-t border-porcelain/[0.07] p-4 sm:p-5">
              {r.user && (
                <dl className="grid gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
                  <div>
                    <dt className="text-xs text-porcelain/45">Member</dt>
                    <dd className="font-semibold">{r.user.name || "No name yet"}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-xs text-porcelain/45">Email</dt>
                    <dd className="font-semibold break-all">{r.user.email || "None"}</dd>
                  </div>
                  <div>
                    <dt className="text-xs text-porcelain/45">Mobile</dt>
                    <dd className="font-semibold">
                      {r.user.phone ? (
                        <a className="underline-offset-2 hover:underline" href={`tel:+91${r.user.phone}`}>
                          +91 {r.user.phone}
                        </a>
                      ) : (
                        "None"
                      )}
                    </dd>
                  </div>
                </dl>
              )}
              {r.booking_id && (
                <p className="text-sm text-porcelain/60">
                  Ride record: <span className="font-mono text-porcelain/80">{r.booking_id}</span>
                </p>
              )}
              <Field label="Status">
                <Segmented<ReportStatus>
                  id={`report-${r.id}`}
                  value={status}
                  onChange={setStatus}
                  options={[
                    { value: "open", label: "Open" },
                    { value: "in_progress", label: "In progress" },
                    { value: "resolved", label: "Resolved" },
                  ]}
                />
              </Field>
              <Field label="Reply to the member" hint="They see this on their ticket in the Safety centre.">
                <TextArea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What you did, or what happens next" />
              </Field>
              <div className="flex flex-wrap gap-2">
                <Button onClick={save} disabled={busy || (status === r.status && note.trim() === r.admin_note)}>
                  {busy && <Spinner />} Save and notify
                </Button>
                <Button variant="ghost" onClick={onToggle}>
                  Close
                </Button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ---------- pickup zones ---------- */

type Draft = { id?: string; name: string; note: string; lat: number | null; lng: number | null; approved: boolean };
const blank: Draft = { name: "", note: "", lat: null, lng: null, approved: true };

export function ZonesPage() {
  const [zones, setZones] = useState<PickupZone[] | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api<PickupZone[]>("/admin/zones").then(setZones).catch(() => setZones([]));
  }, []);
  useEffect(load, [load]);

  const markers = useMemo<MapMarker[]>(() => {
    const list: MapMarker[] = (zones ?? [])
      .filter((z) => z.id !== draft?.id)
      .map((z) => ({ id: z.id, lat: z.lat, lng: z.lng, kind: z.approved ? "pin" : "pin-off", label: z.name }));
    if (draft?.lat != null && draft.lng != null) list.push({ id: "draft", lat: draft.lat, lng: draft.lng, kind: "pin-active", label: draft.name || "New zone" });
    return list;
  }, [zones, draft]);

  async function save() {
    if (!draft) return;
    if (draft.name.trim().length < 2) return toast.error("Give the zone a name.");
    if (draft.lat == null || draft.lng == null) return toast.error("Tap the map to place the zone.");
    setBusy(true);
    try {
      const body = { name: draft.name, note: draft.note, lat: draft.lat, lng: draft.lng, approved: draft.approved };
      if (draft.id) await api(`/admin/zones/${draft.id}`, { method: "PUT", body });
      else await api("/admin/zones", { body });
      toast.success(draft.id ? "Zone updated" : "Zone added");
      setDraft(null);
      load();
    } catch (e) {
      toast.error((e as ApiError).message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(z: PickupZone) {
    if (!window.confirm(`Delete “${z.name}”? Drivers will no longer see it as a zone.`)) return;
    try {
      await api(`/admin/zones/${z.id}`, { method: "DELETE" });
      setZones((l) => l?.filter((x) => x.id !== z.id) ?? null);
      if (draft?.id === z.id) setDraft(null);
      toast.success("Zone deleted");
    } catch (e) {
      toast.error((e as ApiError).message);
    }
  }

  return (
    <>
      <AdminTitle
        title="Pickup zones"
        action={
          !draft && (
            <Button onClick={() => setDraft({ ...blank })}>
              <Plus className="size-4" aria-hidden /> Add a zone
            </Button>
          )
        }
      >
        Approved zones are tagged on pickup points nearby and listed in the Safety centre. Mark a place “avoid” to warn members off it.
      </AdminTitle>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="relative h-[22rem] overflow-hidden rounded-[1.5rem] border border-porcelain/[0.08] lg:h-[34rem]">
          <MapView
            markers={markers}
            fitKey={`${zones?.length ?? 0}`}
            onMapClick={draft ? (p) => setDraft((d) => (d ? { ...d, lat: +p.lat.toFixed(6), lng: +p.lng.toFixed(6) } : d)) : undefined}
            onMarkerClick={(id) => {
              const z = zones?.find((x) => x.id === id);
              if (z) setDraft({ id: z.id, name: z.name, note: z.note, lat: z.lat, lng: z.lng, approved: z.approved });
            }}
            cursor={draft ? "crosshair" : "default"}
            className="absolute inset-0"
          />
          {draft && (
            <p className="pointer-events-none absolute top-3 left-1/2 -translate-x-1/2 rounded-full bg-navy/90 px-3.5 py-1.5 text-xs font-semibold shadow-plate">
              Tap the map to place the zone
            </p>
          )}
        </div>

        <div className="grid content-start gap-4">
          <AnimatePresence mode="wait" initial={false}>
            {draft ? (
              <motion.div key="form" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                <Card title={draft.id ? "Edit zone" : "New zone"} className="sm:p-6">
                  <div className="grid gap-4">
                    <Field label="Name">
                      <TextInput value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="Main gate bus bay" />
                    </Field>
                    <Field label="Note" hint="Optional. Shown to members.">
                      <TextInput value={draft.note} onChange={(e) => setDraft({ ...draft, note: e.target.value })} placeholder="Lit at night, guard post" />
                    </Field>
                    <Field label="Type">
                      <Segmented<"yes" | "no">
                        id="zone-type"
                        value={draft.approved ? "yes" : "no"}
                        onChange={(v) => setDraft({ ...draft, approved: v === "yes" })}
                        options={[
                          { value: "yes", label: "Approved" },
                          { value: "no", label: "Avoid" },
                        ]}
                      />
                    </Field>
                    <p className="figures text-sm text-porcelain/55">
                      {draft.lat != null && draft.lng != null ? `${draft.lat.toFixed(5)}, ${draft.lng.toFixed(5)}` : "No place picked yet"}
                    </p>
                    <div className="flex gap-2">
                      <Button onClick={save} disabled={busy}>
                        {busy && <Spinner />} {draft.id ? "Save" : "Add zone"}
                      </Button>
                      <Button variant="ghost" onClick={() => setDraft(null)}>
                        Cancel
                      </Button>
                    </div>
                  </div>
                </Card>
              </motion.div>
            ) : (
              <motion.div key="list" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                {!zones ? (
                  <Skeleton className="h-48" />
                ) : !zones.length ? (
                  <Empty title="No zones yet" body="Add the gates and stops drivers should use: press Add a zone, then tap the map." />
                ) : (
                  <ul className="grid gap-2">
                    {zones.map((z) => (
                      <li key={z.id} className="flex items-center gap-3 rounded-2xl border border-porcelain/[0.08] bg-navy-2/55 p-3.5">
                        <MapPin className={cn("size-4 shrink-0", z.approved ? "text-ok" : "text-bad")} aria-hidden />
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold">{z.name}</p>
                          <p className="truncate text-xs text-porcelain/50">{z.approved ? z.note || "Approved" : `Avoid${z.note ? ` · ${z.note}` : ""}`}</p>
                        </div>
                        <a
                          href={`https://www.google.com/maps?q=${z.lat},${z.lng}`}
                          target="_blank"
                          rel="noopener noreferrer"
                          aria-label={`Open ${z.name} in Google Maps`}
                          className="grid size-8 place-items-center rounded-lg text-porcelain/50 hover:bg-porcelain/[0.07] hover:text-porcelain"
                        >
                          <ExternalLink className="size-3.5" aria-hidden />
                        </a>
                        <button
                          type="button"
                          aria-label={`Edit ${z.name}`}
                          onClick={() => setDraft({ id: z.id, name: z.name, note: z.note, lat: z.lat, lng: z.lng, approved: z.approved })}
                          className="grid size-8 place-items-center rounded-lg text-porcelain/50 hover:bg-porcelain/[0.07] hover:text-porcelain"
                        >
                          <Pencil className="size-3.5" aria-hidden />
                        </button>
                        <button
                          type="button"
                          aria-label={`Delete ${z.name}`}
                          onClick={() => remove(z)}
                          className="grid size-8 place-items-center rounded-lg text-porcelain/50 hover:bg-stop/10 hover:text-bad"
                        >
                          <Trash2 className="size-3.5" aria-hidden />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    </>
  );
}

/* ---------- members ---------- */

type DocState = "verified" | "in_review" | "action_needed" | "not_started";
type Member = PublicUser & {
  email: string;
  phone: string;
  is_admin: boolean;
  created_at: string;
  id_status: DocState;
  driver_status: DocState;
  pending: number;
};

function docBadge(s: DocState, what: string) {
  if (s === "verified") return <Badge tone="ok">{what} verified</Badge>;
  if (s === "in_review") return <Badge tone="info">{what} in review</Badge>;
  if (s === "action_needed") return <Badge tone="bad">{what} sent back</Badge>;
  return null;
}

export function MembersPage() {
  const [q, setQ] = useState("");
  const [list, setList] = useState<Member[] | null>(null);

  useEffect(() => {
    let live = true;
    const t = setTimeout(
      () => {
        api<Member[]>(`/admin/members?q=${encodeURIComponent(q.trim())}`)
          .then((m) => live && setList(m))
          .catch(() => live && setList([]));
      },
      q ? 250 : 0,
    );
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [q]);

  return (
    <>
      <AdminTitle title="Members">The 100 newest members, or search by name, email or mobile number.</AdminTitle>
      <div className="relative mb-5">
        <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-porcelain/40" aria-hidden />
        <TextInput value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search members" aria-label="Search members" className="pl-11" />
      </div>
      {!list ? (
        <Skeleton className="h-64" />
      ) : !list.length ? (
        <Empty title="No members found" body={q ? "Try part of a name, an email or the last digits of a phone number." : undefined} />
      ) : (
        <ul className="divide-y divide-porcelain/[0.07] overflow-hidden rounded-[1.25rem] border border-porcelain/[0.08] bg-navy-2/55">
          {list.map((m) => (
            <li key={m.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3.5 sm:px-5">
              <Avatar user={m} size={40} />
              <div className="min-w-0 flex-1 basis-48">
                <p className="flex items-center gap-2 truncate font-bold">
                  {m.name || "No name yet"}
                  {m.is_admin && <Badge tone="accent">Admin</Badge>}
                </p>
                <p className="truncate text-sm text-porcelain/55">
                  {[m.email, m.phone && `+91 ${m.phone}`].filter(Boolean).join(" · ") || "No contact"}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {docBadge(m.driver_status, "Driver")}
                {m.driver_status !== "verified" && docBadge(m.id_status, "Aadhaar")}
                {m.pending > 0 && (
                  <Link href="/admin/documents">
                    <Badge tone="warn">{m.pending} to review</Badge>
                  </Link>
                )}
                <span className="text-xs text-porcelain/40">Joined {prettyDate(m.created_at)}</span>
              </div>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
