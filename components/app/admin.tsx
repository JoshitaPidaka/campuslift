"use client";

import { Check, CircleHelp, Copy, ExternalLink, Landmark, QrCode, RefreshCw, Sparkles, X } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api, apiUrl, getToken, type ApiError } from "@/lib/client/api";
import type { Doc, Screening } from "@/lib/client/types";
import { cn } from "@/lib/utils";
import { Empty, Panel, Skeleton, Spinner, TextInput, listMotion } from "./kit";

type Queued = Doc & {
  user: { id: string; name: string; email: string; phone: string; plate: string };
  screening: Screening | null;
};

export const LABEL: Record<string, string> = {
  aadhaar: "Aadhaar",
  driving_licence: "Driving licence",
  vehicle_rc: "Vehicle RC",
  insurance: "Bike insurance",
  college_id: "College ID",
};

const VERDICT = {
  looks_good: { label: "Looks good", tone: "text-ok border-ok/40" },
  needs_attention: { label: "Needs a closer look", tone: "text-warn border-warn/40" },
  reject_suggested: { label: "Likely a problem", tone: "text-bad border-bad/40" },
} as const;

const FIELDS: [keyof Screening["extracted"], string][] = [
  ["name", "Name"],
  ["number", "Number"],
  ["date_of_birth", "Date of birth"],
  ["valid_till", "Valid till"],
  ["issuer", "Issued by"],
  ["vehicle_classes", "Classes"],
  ["registration_number", "Registration"],
  ["vehicle", "Vehicle"],
];

// Each required document has an official record the admin checks by hand before marking it verified:
// Parivahan for licences and RCs, the signed QR code on the Aadhaar itself for Aadhaar.
const PARIVAHAN: Record<string, { title?: string; href: string; link: string; steps: string; gate: boolean; confirm?: string }> = {
  aadhaar: {
    title: "Check the Aadhaar QR code",
    href: "https://uidai.gov.in/",
    link: "UIDAI",
    steps:
      "Open the file and scan its QR code with UIDAI's Aadhaar QR Scanner app (the mAadhaar app can scan it too). The QR is signed by UIDAI, so the app shows the real name, photo, date of birth and gender. Compare them with the upload and the member's profile, and check the number ends in the 4 digits below. The file is deleted once you mark it verified.",
    gate: true,
    confirm: "I scanned the QR code and the details match the upload and the profile",
  },
  driving_licence: {
    href: "https://parivahan.gov.in/rcdlstatus/?pur_cd=101",
    link: "Open licence status on Parivahan",
    steps:
      "Enter the licence number and date of birth below, then the captcha. Compare the name and the valid-till date, and check that MCWG or MCWOG (motorcycle) is listed.",
    gate: true,
  },
  vehicle_rc: {
    href: "https://parivahan.gov.in/",
    link: "Open Parivahan",
    steps:
      "Go to Informational Services, then Know Your Vehicle Details. Sign in with a mobile OTP and enter the registration number below. Compare the bike model, the registration validity and the owner's name (Parivahan hides part of it). The mParivahan app has the same lookup.",
    gate: true,
  },
  insurance: {
    href: "https://parivahan.gov.in/",
    link: "Open Parivahan",
    steps:
      "Optional: Know Your Vehicle Details (under Informational Services) also shows the insurance valid-till date for the registration number below.",
    gate: false,
  },
};

const needsParivahan = (kind: string) => PARIVAHAN[kind]?.gate ?? false;

// Parivahan wants licence numbers as "AP16 20190012345": state and RTO code, a space, then the rest
function dlForParivahan(raw: string) {
  const compact = raw.replace(/[^0-9a-z]/gi, "").toUpperCase();
  return compact.length === 15 ? `${compact.slice(0, 4)} ${compact.slice(4)}` : raw.trim();
}

// The AI writes dates as YYYY-MM-DD; Parivahan's form takes DD-MM-YYYY
function dmy(iso: string) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso.trim());
  return m ? `${m[3]}-${m[2]}-${m[1]}` : iso.trim();
}

async function copy(text: string) {
  try {
    await navigator.clipboard.writeText(text);
    toast.success("Copied");
  } catch {
    toast.error("Could not copy. Select the text instead.");
  }
}

function CopyField({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-porcelain/45">{label}</dt>
      <dd className="flex items-center gap-1">
        {value ? (
          <>
            <span className="font-mono text-sm font-medium break-all select-all">{value}</span>
            <button
              type="button"
              onClick={() => copy(value)}
              aria-label={`Copy ${label.toLowerCase()}`}
              className="grid size-8 shrink-0 place-items-center rounded-lg text-porcelain/50 transition-colors hover:bg-porcelain/10 hover:text-porcelain"
            >
              <Copy className="size-3.5" aria-hidden />
            </button>
          </>
        ) : (
          <span className="text-sm text-porcelain/50">Read it from the file</span>
        )}
      </dd>
    </div>
  );
}

function ParivahanCheck({
  d,
  confirmed,
  onConfirm,
}: {
  d: Queued;
  confirmed: boolean;
  onConfirm: (v: boolean) => void;
}) {
  const p = PARIVAHAN[d.kind];
  if (!p) return null;
  const x = d.screening?.status === "done" ? d.screening.extracted : {};
  return (
    <div className="grid gap-3 rounded-xl border border-porcelain/10 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 text-sm font-semibold text-porcelain/80">
          {d.kind === "aadhaar" ? <QrCode className="size-4 text-mauve" aria-hidden /> : <Landmark className="size-4 text-mauve" aria-hidden />}{" "}
          {p.title ?? "Check on Parivahan"}
        </span>
        <Button size="sm" variant="outline" asChild>
          <a href={p.href} target="_blank" rel="noopener noreferrer">
            <ExternalLink className="size-3.5" aria-hidden /> {p.link}
          </a>
        </Button>
      </div>
      <p className="text-sm leading-relaxed text-porcelain/60">{p.steps}</p>
      <dl className="grid grid-cols-[minmax(0,1fr)] gap-x-4 gap-y-2 sm:grid-cols-2">
        {d.kind === "aadhaar" ? (
          <>
            <CopyField label="Number ends" value={d.number_masked || x.number_last4 || ""} />
            <CopyField label="Name on file" value={x.name || ""} />
          </>
        ) : d.kind === "driving_licence" ? (
          <>
            <CopyField label="Licence number" value={x.number ? dlForParivahan(x.number) : ""} />
            <CopyField label="Date of birth" value={x.date_of_birth ? dmy(x.date_of_birth) : ""} />
          </>
        ) : (
          <CopyField label="Registration number" value={(x.registration_number || d.user.plate || "").toUpperCase()} />
        )}
      </dl>
      {p.gate && (
        <label className="flex cursor-pointer items-start gap-2.5 text-sm">
          <input
            type="checkbox"
            checked={confirmed}
            onChange={(e) => onConfirm(e.target.checked)}
            className="mt-0.5 size-4 shrink-0 accent-mauve"
          />
          <span className={confirmed ? "text-porcelain" : "text-porcelain/70"}>
            {p.confirm ?? "I looked this up on Parivahan and it matches the upload"}
          </span>
        </label>
      )}
    </div>
  );
}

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
  const shown: [keyof Screening["extracted"], string][] =
    s.extracted.number || !s.extracted.number_last4 ? FIELDS : [FIELDS[0], ["number_last4", "Number ends"], ...FIELDS.slice(1)];
  const fields = shown.map(([k, label]) => {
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
                <Check className="mt-0.5 size-4 shrink-0 text-ok" aria-label="Pass" />
              ) : c.result === "fail" ? (
                <X className="mt-0.5 size-4 shrink-0 text-bad" aria-label="Fail" />
              ) : (
                <CircleHelp className="mt-0.5 size-4 shrink-0 text-warn" aria-label="Unclear" />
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

/** The review queue. Lives inside the admin console, which already checks the visitor is an admin. */
export function DocumentQueue({ onChange }: { onChange?: (left: number) => void }) {
  const [queue, setQueue] = useState<Queued[] | null>(null);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [checked, setChecked] = useState<Record<string, boolean>>({});

  useEffect(() => {
    api<Queued[]>("/admin/documents").then(setQueue).catch(() => setQueue([]));
  }, []);

  useEffect(() => {
    if (queue) onChange?.(queue.length);
  }, [queue, onChange]);

  // The AI's suggested message fills the note until the admin types their own
  const noteFor = (d: Queued) => notes[d.id] ?? (d.screening?.verdict !== "looks_good" ? (d.screening?.suggested_note ?? "") : "");

  async function review(d: Queued, status: "verified" | "rejected") {
    const note = status === "rejected" ? noteFor(d).trim() : (notes[d.id] ?? "").trim();
    if (status === "rejected" && !note) return toast.error("Add a short note so the member knows what to fix.");
    if (status === "verified" && needsParivahan(d.kind) && !checked[d.id])
      return toast.error(d.kind === "aadhaar" ? "Scan the QR code first, then tick the box." : "Look it up on Parivahan first, then tick the box.");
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
    <div>
      {!queue ? (
        <Skeleton className="h-40" />
      ) : !queue.length ? (
        <Empty title="All caught up" body="New uploads appear here, and you get a notification for each." />
      ) : (
        <motion.ul variants={listMotion.container} initial="hidden" animate="show" className="grid gap-4">
          {queue.map((d) => (
            <motion.li key={d.id} variants={listMotion.item}>
              <Panel className="grid gap-4 border-porcelain/[0.08] bg-navy-2/55">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="font-bold">{LABEL[d.kind] ?? d.kind}</p>
                    <p className="text-sm break-words text-porcelain/60">
                      {d.user.name || "No name yet"} · {d.user.email || (d.user.phone ? `+91 ${d.user.phone}` : "")}
                      {d.number_masked ? ` · typed ${d.number_masked}` : ""}
                      {(d.kind === "vehicle_rc" || d.kind === "insurance") && ` · plate on profile ${d.user.plate || "not added"}`}
                    </p>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => openFile(d.id)}>
                    <ExternalLink className="size-4" aria-hidden /> Open file
                  </Button>
                </div>
                <AiCheck s={d.screening} busy={busy === `ai:${d.id}`} onRerun={() => rerun(d)} />
                <ParivahanCheck
                  d={d}
                  confirmed={!!checked[d.id]}
                  onConfirm={(v) => setChecked((c) => ({ ...c, [d.id]: v }))}
                />
                <TextInput
                  placeholder="Note to the member (needed when sending back)"
                  value={noteFor(d)}
                  onChange={(e) => setNotes({ ...notes, [d.id]: e.target.value })}
                />
                <div className="flex gap-2">
                  <Button variant="outline" disabled={busy === d.id} onClick={() => review(d, "rejected")}>
                    Send back
                  </Button>
                  <Button
                    disabled={busy === d.id || (needsParivahan(d.kind) && !checked[d.id])}
                    onClick={() => review(d, "verified")}
                  >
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
