"use client";

import { ExternalLink } from "lucide-react";
import { motion } from "motion/react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api, apiUrl, getToken, type ApiError } from "@/lib/client/api";
import { useSession } from "@/lib/client/session";
import type { Doc } from "@/lib/client/types";
import { Empty, PageTitle, Panel, Skeleton, Spinner, TextInput, listMotion } from "./kit";

type Queued = Doc & { user: { id: string; name: string; email: string; phone: string } };
type Stats = { people: number; open_trips: number; bookings: number; completed: number; pending_documents: number };

const LABEL: Record<string, string> = {
  driving_licence: "Driving licence",
  vehicle_rc: "Vehicle RC",
  insurance: "Bike insurance",
  college_id: "College ID",
};

async function openFile(id: string) {
  const res = await fetch(apiUrl(`/verify/documents/${id}/file`), { headers: { Authorization: `Bearer ${getToken()}` } });
  if (!res.ok) return toast.error("Could not open the file.");
  window.open(URL.createObjectURL(await res.blob()), "_blank", "noopener");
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

  async function review(d: Queued, status: "verified" | "rejected") {
    if (status === "rejected" && !notes[d.id]?.trim()) return toast.error("Add a short note so the student knows what to fix.");
    setBusy(d.id);
    try {
      await api(`/admin/documents/${d.id}/review`, { body: { status, note: notes[d.id] ?? "" } });
      setQueue((q) => q?.filter((x) => x.id !== d.id) ?? null);
      toast.success(status === "verified" ? "Marked verified" : "Sent back");
    } catch (e) {
      toast.error((e as ApiError).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="mx-auto max-w-4xl">
      <PageTitle eyebrow="Admin" title="Review documents" />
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
                  <div>
                    <p className="font-bold">{LABEL[d.kind] ?? d.kind}</p>
                    <p className="text-sm text-porcelain/60">
                      {d.user.name || d.user.email} · {d.user.email}
                      {d.number_masked ? ` · ${d.number_masked}` : ""}
                    </p>
                  </div>
                  <Button size="sm" variant="outline" onClick={() => openFile(d.id)}>
                    <ExternalLink className="size-4" aria-hidden /> Open file
                  </Button>
                </div>
                <TextInput placeholder="Note to the student (needed when sending back)" value={notes[d.id] ?? ""} onChange={(e) => setNotes({ ...notes, [d.id]: e.target.value })} />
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
