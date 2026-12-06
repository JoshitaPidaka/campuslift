"use client";

import { Check, CircleHelp, ExternalLink, RefreshCw, Sparkles, X } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api, apiUrl, getToken, type ApiError } from "@/lib/client/api";
import { useSession } from "@/lib/client/session";
import type { Doc, Screening } from "@/lib/client/types";
import { cn } from "@/lib/utils";
import { Empty, PageTitle, Panel, Skeleton, Spinner, TextInput, listMotion } from "./kit";

type Queued = Doc & {
  user: { id: string; name: string; email: string; phone: string; plate: string };
  screening: Screening | null;
};
type Stats = { people: number; open_trips: number; bookings: number; completed: number; pending_documents: number };

const LABEL: Record<string, string> = {
  driving_licence: "Driving licence",
  vehicle_rc: "Vehicle RC",
  insurance: "Bike insurance",
  college_id: "College ID",
};

const VERDICT = {
  looks_good: { label: "Looks good", tone: "text-[#9cc5a9] border-[#9cc5a9]/40" },
  needs_attention: { label: "Needs a closer look", tone: "text-[#e3c28f] border-[#e3c28f]/40" },
  reject_suggested: { label: "Likely a problem", tone: "text-[#e6a5a0] border-[#e6a5a0]/40" },
} as const;

const FIELDS: [keyof Screening["extracted"], string][] = [
  ["name", "Name"],
  ["number_last4", "Number ends"],
  ["valid_till", "Valid till"],
  ["issuer", "Issued by"],
  ["vehicle_classes", "Classes"],
  ["registration_number", "Registration"],
  ["vehicle", "Vehicle"],
];

async function openFile(id: string) {
  const res = await fetch(apiUrl(`/verify/documents/${id}/file`), { headers: { Authorization: `Bearer ${getToken()}` } });
  if (!res.ok) return toast.error("Could not open the file.");
  window.open(URL.createObjectURL(await res.blob()), "_blank", "noopener");
}

function AiCheck({ s, busy, onRerun }: { s: Screening | null; busy: boolean; onRerun: () => void }) {
  const rerun = (
    <Button size="sm" variant="ghost" disabled={busy} onClick={onRerun} className="text-porcelain/60">
      {busy ? <Spinner /> : <RefreshCw className="size-3.5" aria-hidden />} {s ? "Run again" : "Run AI check"}
    </Button>
  );
  if (!s)
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-navy/60 px-4 py-3 text-sm text-porcelain/50">
        <span>No AI check for this upload.</span>
        {rerun}
      </div>
    );
  if (s.status !== "done")
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-navy/60 px-4 py-3 text-sm">
        <span className="text-porcelain/60">
          <span className="font-semibold text-porcelain/80">AI check didn’t run.</span> {s.error}
        </span>
        {rerun}
      </div>
    );
  const v = s.verdict ? VERDICT[s.verdict] : null;
  const fields = FIELDS.map(([k, label]) => {
    const raw = s.extracted[k];
    const value = Array.isArray(raw) ? raw.join(", ") : raw;
    return value ? ([label, value] as const) : null;
  }).filter(Boolean) as (readonly [string, string])[];
  return (
    <div className="grid gap-3 rounded-xl bg-navy/60 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 text-sm font-semibold text-porcelain/80">
          <Sparkles className="size-4 text-mauve" aria-hidden /> AI check
          {v && <span className={cn("rounded-full border px-2.5 py-0.5 text-xs font-bold", v.tone)}>{v.label}</span>}
        </span>
        {rerun}
      </div>
      {s.summary && <p className="text-sm leading-relaxed text-porcelain/75">{s.summary}</p>}
      {fields.length > 0 && (
        <dl className="grid grid-cols-2 gap-x-4 gap-y-2 text-sm sm:grid-cols-3">
          {fields.map(([label, value]) => (
            <div key={label} className="min-w-0">
              <dt className="text-xs text-porcelain/45">{label}</dt>
              <dd className="font-medium break-words">
                {value}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {s.checks.length > 0 && (
        <ul className="grid gap-1.5 text-sm">
          {s.checks.map((c, i) => (
            <li key={i} className="flex gap-2">
              {c.result === "pass" ? (
                <Check className="mt-0.5 size-4 shrink-0 text-[#9cc5a9]" aria-label="Pass" />
              ) : c.result === "fail" ? (
                <X className="mt-0.5 size-4 shrink-0 text-[#e6a5a0]" aria-label="Fail" />
              ) : (
                <CircleHelp className="mt-0.5 size-4 shrink-0 text-[#e3c28f]" aria-label="Unclear" />
              )}
              <span className="min-w-0">
                <span className={c.result === "pass" ? "text-porcelain/70" : "text-porcelain"}>{c.check}</span>
                {c.note && <span className="text-porcelain/50"> · {c.note}</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function AdminScreen() {
  const { me } = useSession();
  const [queue, setQueue] = useState<Queued[] | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);

  const load = () => {
    api<Queued[]>("/admin/documents").then(setQueue).catch(() => setQueue([]));
    api<Stats>("/admin/stats").then(setStats).catch(() => {});
  };
  useEffect(() => {
    if (me?.is_admin) load();
  }, [me?.is_admin]);

  if (!me?.is_admin) return <Empty title="Admins only" body="Ask a CampusLift admin to add your email to the admin list." />;

  // The AI's suggested message fills the note until the admin types their own
  const noteFor = (d: Queued) => notes[d.id] ?? (d.screening?.verdict !== "looks_good" ? (d.screening?.suggested_note ?? "") : "");

  async function review(d: Queued, status: "verified" | "rejected") {
    const note = status === "rejected" ? noteFor(d).trim() : (notes[d.id] ?? "").trim();
    if (status === "rejected" && !note) return toast.error("Add a short note so the student knows what to fix.");
    setBusy(d.id);
    try {
      await api(`/admin/documents/${d.id}/review`, { body: { status, note } });
      setQueue((q) => q?.filter((x) => x.id !== d.id) ?? null);
      toast.success(status === "verified" ? "Marked verified" : "Sent back");
    } catch (e) {
      toast.error((e as ApiError).message);
    } finally {
      setBusy(null);
    }
  }

  async function rerun(d: Queued) {
    setBusy(`ai:${d.id}`);
    try {
      const next = await api<Queued>(`/admin/documents/${d.id}/screen`, { method: "POST" });
      setQueue((q) => q?.map((x) => (x.id === d.id ? next : x)) ?? null);
      setNotes((n) => {
        const rest = { ...n };
        delete rest[d.id];
        return rest;
      });
    } catch (e) {
      toast.error((e as ApiError).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mx-auto max-w-4xl">
      <PageTitle eyebrow="Admin" title="Review documents">
        An AI check reads each upload first and leaves notes. It only advises: you decide.
      </PageTitle>
      <dl className="mb-10 grid grid-cols-2 gap-3 sm:grid-cols-5">
        {(
          [
            ["People", stats?.people],
            ["Open rides", stats?.open_trips],
            ["Bookings", stats?.bookings],
            ["Completed", stats?.completed],
            ["To review", stats?.pending_documents],
          ] as const
        ).map(([k, v]) => (
          <div key={k} className="rounded-2xl bg-navy-2/70 p-4">
            <dt className="text-xs font-semibold text-porcelain/50">{k}</dt>
            <dd className="mt-1 text-2xl font-extrabold tabular-nums">{v ?? "–"}</dd>
          </div>
        ))}
      </dl>
      {!queue ? (
        <Skeleton className="h-40" />
      ) : !queue.length ? (
        <Empty title="All caught up" body="New uploads appear here, and you get a notification for each." />
      ) : (
        <motion.ul variants={listMotion.container} initial="hidden" animate="show" className="grid gap-4">
          {queue.map((d) => (
            <motion.li key={d.id} variants={listMotion.item}>
              <Panel className="grid gap-4">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-bold">{LABEL[d.kind] ?? d.kind}</p>
                    <p className="text-sm break-words text-porcelain/60">
                      {d.user.name || "No name yet"} · {d.user.email}
                      {d.number_masked ? ` · typed ${d.number_masked}` : ""}
                      {(d.kind === "vehicle_rc" || d.kind === "insurance") && ` · plate on profile ${d.user.plate || "not added"}`}
                    </p>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => openFile(d.id)}>
                    <ExternalLink className="size-4" aria-hidden /> Open file
                  </Button>
                </div>
                <AiCheck s={d.screening} busy={busy === `ai:${d.id}`} onRerun={() => rerun(d)} />
                <TextInput
                  placeholder="Note to the student (needed when sending back)"
                  value={noteFor(d)}
                  onChange={(e) => setNotes({ ...notes, [d.id]: e.target.value })}
                />
                <div className="flex gap-2">
                  <Button variant="outline" disabled={busy === d.id} onClick={() => review(d, "rejected")}>
                    Send back
                  </Button>
                  <Button disabled={busy === d.id} onClick={() => review(d, "verified")}>
                    {busy === d.id && <Spinner />} Mark verified
                  </Button>
                </div>
              </Panel>
            </motion.li>
          ))}
        </motion.ul>
      )}
    </div>
  );
}
