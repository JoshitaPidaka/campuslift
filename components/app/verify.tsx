"use client";

import {
  ArrowRight,
  ArrowUpRight,
  BadgeCheck,
  Bike,
  Car,
  Clock,
  FileUp,
  Fingerprint,
  GraduationCap,
  IdCard,
  KeyRound,
  ShieldCheck,
  TriangleAlert,
  Umbrella,
  type LucideIcon,
} from "lucide-react";
import { motion } from "motion/react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api, type ApiError } from "@/lib/client/api";
import { useSession } from "@/lib/client/session";
import type { Doc, Me } from "@/lib/client/types";
import { cn } from "@/lib/utils";
import { Badge, Card, Field, PageTitle, Panel, Skeleton, Spinner, TextInput } from "./kit";

type Status = {
  digilocker_mode: "off" | "sandbox" | "live";
  ai_check: boolean;
  documents: Doc[];
  kinds: Record<string, string>;
  user: Me;
};

const REQUIRED = ["aadhaar", "driving_licence", "vehicle_rc"] as const;
const OPTIONAL = ["college_id", "insurance"] as const;
const MAX_BYTES = 4 * 1024 * 1024;

/** Phone photos are often 5-10 MB. Scale them to a sharp, readable 2000 px JPEG before upload. */
async function shrinkPhoto(file: File): Promise<File> {
  if (!file.type.startsWith("image/") || file.size < 1.5 * 1024 * 1024) return file;
  try {
    const img = await createImageBitmap(file);
    const scale = Math.min(1, 2000 / Math.max(img.width, img.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext("2d")?.drawImage(img, 0, 0, canvas.width, canvas.height);
    img.close();
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
    return blob && blob.size < file.size ? new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" }) : file;
  } catch {
    return file;
  }
}
type DocInfo = { icon: LucideIcon; who: string; why: string; numberLabel: string; placeholder: string; hint: string; digitsOnly?: boolean };

const INFO: Record<string, DocInfo> = {
  aadhaar: {
    icon: Fingerprint,
    who: "Everyone",
    why: "Confirms you are a real person. Needed to request a seat.",
    numberLabel: "Last 4 digits of your Aadhaar",
    placeholder: "1234",
    hint: "Only the last four digits. Never type the full number.",
    digitsOnly: true,
  },
  driving_licence: {
    icon: IdCard,
    who: "Drivers",
    why: "Must cover motorcycles (MCWG or MCWOG).",
    numberLabel: "Licence number",
    placeholder: "AP16 20210012345",
    hint: "We keep only the last four characters.",
  },
  vehicle_rc: {
    icon: Car,
    who: "Drivers",
    why: "For the bike you ride. A parent's name on it is fine.",
    numberLabel: "Registration number",
    placeholder: "AP39 AB 1234",
    hint: "We keep only the last four characters.",
  },
  college_id: {
    icon: GraduationCap,
    who: "Optional",
    why: "Adds a College ID badge to your profile.",
    numberLabel: "ID number",
    placeholder: "21BCE7123",
    hint: "We keep only the last four characters.",
  },
  insurance: {
    icon: Umbrella,
    who: "Optional",
    why: "Recommended for drivers. Check it covers a pillion rider.",
    numberLabel: "Policy number",
    placeholder: "POL 1234 5678",
    hint: "We keep only the last four characters.",
  },
};

function StatusBadge({ d }: { d?: Doc }) {
  if (!d) return <Badge>Not added</Badge>;
  if (d.status === "verified")
    return (
      <Badge tone="ok">
        <BadgeCheck aria-hidden /> Verified{d.source === "digilocker" ? " · DigiLocker" : ""}
      </Badge>
    );
  if (d.status === "pending")
    return (
      <Badge tone="info">
        <Clock aria-hidden /> In review
      </Badge>
    );
  return (
    <Badge tone="bad">
      <TriangleAlert aria-hidden /> Needs another look
    </Badge>
  );
}

function DocCard({
  kind,
  name,
  d,
  busy,
  aiCheck,
  compact,
  onUpload,
}: {
  kind: string;
  name: string;
  d?: Doc;
  busy: boolean;
  aiCheck: boolean;
  compact?: boolean;
  onUpload: (kind: string, number: string, file: File) => Promise<boolean>;
}) {
  const info = INFO[kind];
  const [number, setNumber] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [open, setOpen] = useState(!d || d.status === "rejected");
  const fileRef = useRef<HTMLInputElement>(null);
  const Icon = info.icon;
  const verified = d?.status === "verified";

  async function pick(f: File) {
    setErr(null);
    if (info.digitsOnly && !/^\d{4}$/.test(number)) {
      setErr("Type the last 4 digits first.");
      if (fileRef.current) fileRef.current.value = "";
      return;
    }
    const ok = await onUpload(kind, number, f);
    if (fileRef.current) fileRef.current.value = "";
    if (ok) {
      setNumber("");
      setOpen(false);
    }
  }

  return (
    <motion.li layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="list-none">
      <article
        className={cn(
          "h-full rounded-[1.5rem] border p-5 shadow-plate transition-colors sm:p-6",
          verified ? "border-ok/25 bg-sage/[0.06]" : d?.status === "rejected" ? "border-bad/30 bg-navy-2/60" : "border-porcelain/[0.08] bg-navy-2/55",
        )}
      >
        <header className="flex items-start gap-3.5">
          <span className={cn("grid size-11 shrink-0 place-items-center rounded-xl", verified ? "bg-sage/15 text-ok" : "bg-porcelain/[0.06] text-mauve")}>
            <Icon className="size-5" aria-hidden />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1.5">
              <h3 className="text-[1.08rem] font-bold">{name}</h3>
              <StatusBadge d={d} />
            </div>
            <p className="mt-1 text-sm leading-relaxed text-porcelain/55">
              <span className="font-semibold text-porcelain/70">{info.who}.</span> {info.why}
            </p>
          </div>
        </header>

        {d && (d.number_masked || d.issuer || d.valid_till) && (
          <p className="mt-4 flex flex-wrap gap-x-4 gap-y-1 text-sm text-porcelain/60">
            {d.number_masked && (
              <span className="figures font-semibold">{/^\d{4}$/.test(d.number_masked) ? `XXXX XXXX ${d.number_masked}` : d.number_masked}</span>
            )}
            {d.issuer && <span>{d.issuer}</span>}
            {d.valid_till && <span>Valid till {new Date(d.valid_till).toLocaleDateString("en-IN", { month: "short", year: "numeric" })}</span>}
          </p>
        )}
        {d?.status === "rejected" && d.review_note && <p className="mt-3 rounded-xl bg-stop/10 px-3.5 py-2.5 text-sm text-bad">{d.review_note}</p>}
        {d?.status === "pending" && d.check?.verdict === "looks_good" && <p className="mt-3 text-sm text-porcelain/55">First check passed. Our team confirms it next, usually within a day.</p>}
        {d?.status === "pending" && d.check && d.check.verdict !== "looks_good" && d.check.message && (
          <p className="mt-3 rounded-xl bg-wait/10 px-3.5 py-2.5 text-sm text-warn">{d.check.message}</p>
        )}
        {d?.status === "pending" && !d.check && <p className="mt-3 text-sm text-porcelain/55">Our team checks it, usually within a day.</p>}

        {kind === "aadhaar" && !verified && (
          <p className="mt-4 rounded-xl bg-smoky/10 px-3.5 py-3 text-sm leading-relaxed text-info">
            Upload the <strong>masked Aadhaar</strong>: it shows only the last 4 digits. Download it free from{" "}
            <a href="https://myaadhaar.uidai.gov.in/" target="_blank" rel="noreferrer" className="inline-flex items-center gap-0.5 font-semibold underline underline-offset-2">
              myaadhaar.uidai.gov.in <ArrowUpRight className="size-3.5" aria-hidden />
            </a>
            . We delete the image once it&apos;s verified.
          </p>
        )}

        {!verified && (open || !d) ? (
          <div className={cn("mt-5 grid gap-3", !compact && "sm:grid-cols-[1fr_auto] sm:items-end")}>
            <Field label={info.numberLabel} htmlFor={`no-${kind}`} hint={err ? undefined : info.hint} error={err}>
              <TextInput
                id={`no-${kind}`}
                value={number}
                inputMode={info.digitsOnly ? "numeric" : "text"}
                maxLength={info.digitsOnly ? 4 : 40}
                placeholder={info.placeholder}
                onChange={(e) => setNumber(info.digitsOnly ? e.target.value.replace(/\D/g, "").slice(0, 4) : e.target.value)}
              />
            </Field>
            <input
              ref={fileRef}
              type="file"
              accept="application/pdf,image/jpeg,image/png,image/webp"
              className="sr-only"
              id={`file-${kind}`}
              onChange={(e) => e.target.files?.[0] && pick(e.target.files[0])}
            />
            <Button asChild size="lg" className={cn("sm:mb-[1.6rem]", busy && "pointer-events-none opacity-60")}>
              <label htmlFor={`file-${kind}`} className="cursor-pointer">
                {busy ? <Spinner /> : <FileUp className="size-4" aria-hidden />}
                {busy ? (aiCheck ? "Checking…" : "Uploading…") : d ? "Upload new file" : "Upload"}
              </label>
            </Button>
          </div>
        ) : !verified ? (
          <button type="button" onClick={() => setOpen(true)} className="mt-4 text-sm font-semibold text-mauve underline-offset-4 hover:underline">
            Upload a new file
          </button>
        ) : null}
      </article>
    </motion.li>
  );
}

export function VerifyScreen() {
  const { setMe } = useSession();
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next");
  const [st, setSt] = useState<Status | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [bike, setBike] = useState({ make_model: "", colour: "", plate: "" });

  const load = () =>
    api<Status>("/verify").then((s) => {
      setSt(s);
      setMe(s.user);
      if (s.user.vehicle)
        setBike({
          make_model: s.user.vehicle.make_model,
          colour: s.user.vehicle.colour,
          plate: s.user.vehicle.plate,
        });
    });
  useEffect(() => {
    load().catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function connect() {
    setBusy("digilocker");
    try {
      // Come back here (keeping `next`) so a new driver can add their bike before moving on
      const back = `/app/verify${next ? `?next=${encodeURIComponent(next)}` : ""}`;
      const r = await api<{ url: string }>("/verify/digilocker/start", {
        body: { return_to: back },
      });
      try {
        sessionStorage.setItem("cl.verify.next", back);
      } catch {}
      if (r.url.startsWith("http")) location.href = r.url;
      else router.push(r.url);
    } catch (e) {
      toast.error((e as ApiError).message);
      setBusy(null);
    }
  }

  async function upload(kind: string, number: string, picked: File): Promise<boolean> {
    setBusy(kind);
    const file = await shrinkPhoto(picked);
    if (file.size > MAX_BYTES) {
      toast.error("Keep the file under 4 MB. A photo of the document works too.");
      setBusy(null);
      return false;
    }
    const form = new FormData();
    form.set("kind", kind);
    form.set("number", number);
    form.set("file", file);
    try {
      const { document: d } = await api<{ document: Doc }>("/verify/upload", { form });
      if (d.check && d.check.verdict !== "looks_good" && d.check.message)
        toast.warning("Uploaded, but take a look", { description: d.check.message, duration: 10000 });
      else
        toast.success(`${st?.kinds[kind] ?? "Document"} uploaded`, {
          description:
            d.check?.verdict === "looks_good" ? "The first check passed. Our team confirms it next, usually within a day." : "Our team checks it, usually within a day.",
        });
      await load();
      return true;
    } catch (e) {
      toast.error((e as ApiError).message);
      return false;
    } finally {
      setBusy(null);
    }
  }

  async function saveBike(e: React.FormEvent) {
    e.preventDefault();
    setBusy("bike");
    try {
      const me = await api<Me>("/me/vehicle", { method: "PUT", body: bike });
      setMe(me);
      toast.success("Bike saved");
      await load();
      if (next && me.driver_status === "verified") router.push(next);
    } catch (err) {
      toast.error((err as ApiError).message);
    } finally {
      setBusy(null);
    }
  }

  if (!st)
    return (
      <div className="mx-auto grid max-w-3xl gap-4">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-56" />
        <Skeleton className="h-40" />
      </div>
    );

  const docs = Object.fromEntries(st.documents.map((d) => [d.kind, d]));
  const driverReady = st.user.driver_status === "verified";
  const digilocker = st.digilocker_mode !== "off";
  const done = REQUIRED.filter((k) => docs[k]?.status === "verified").length;

  return (
    <div className="mx-auto grid max-w-[60rem] gap-8">
      <PageTitle eyebrow="Verification" title="Documents and bike">
        Three documents, checked once by a person on our team: your Aadhaar for everyone, plus a driving licence and vehicle RC to
        offer rides.
        {st.ai_check && " An automatic first look tells you straight away about a blurry photo or the wrong document."}
      </PageTitle>

      {/* Progress */}
      <div className="-mt-2 flex flex-wrap items-center gap-x-6 gap-y-3 rounded-[1.5rem] border border-porcelain/[0.08] bg-navy-2/55 px-5 py-4 shadow-plate sm:px-6">
        <div className="min-w-[12rem] flex-1">
          <p className="text-sm font-semibold">
            {done === 3 ? "All verified. You can ride and offer rides." : `${done} of 3 verified`}
          </p>
          <div className="mt-2.5 flex gap-1.5" aria-hidden>
            {REQUIRED.map((k) => {
              const st2 = docs[k]?.status;
              return (
                <span key={k} className="h-1.5 flex-1 overflow-hidden rounded-full bg-porcelain/10">
                  <motion.span
                    className={cn("block h-full", st2 === "verified" ? "bg-ok" : st2 === "pending" ? "bg-smoky" : st2 === "rejected" ? "bg-bad" : "")}
                    initial={{ width: 0 }}
                    animate={{ width: st2 ? "100%" : "0%" }}
                    transition={{ duration: 0.6, ease: [0.23, 1, 0.32, 1] }}
                  />
                </span>
              );
            })}
          </div>
        </div>
        <ul className="flex flex-wrap gap-2 text-xs font-semibold">
          <li>
            <Badge tone={st.user.id_verified ? "ok" : "neutral"}>Rider: {st.user.id_verified ? "ready" : "Aadhaar needed"}</Badge>
          </li>
          <li>
            <Badge tone={driverReady ? "ok" : "neutral"}>Driver: {driverReady ? (st.user.vehicle ? "ready" : "add your bike") : "all 3 needed"}</Badge>
          </li>
        </ul>
      </div>

      {digilocker && (
        <Panel className="relative overflow-hidden p-6 sm:p-7">
          <div aria-hidden className="pointer-events-none absolute -right-20 -bottom-24 size-72 rounded-full bg-smoky/[0.12] blur-3xl" />
          <div className="relative flex flex-wrap items-center gap-5">
            <span className="grid size-12 shrink-0 place-items-center rounded-2xl bg-navy-2 text-mauve">
              <KeyRound className="size-6" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-[1.3rem]">Faster with DigiLocker</h2>
                {st.digilocker_mode === "sandbox" && <Badge tone="info">Sandbox</Badge>}
              </div>
              <p className="mt-1.5 max-w-lg text-sm leading-relaxed text-porcelain/65">
                Share government-issued copies of your Aadhaar, licence and RC in one go. We store only the document type, issuer, masked
                number and validity.
              </p>
            </div>
            <Button size="lg" disabled={busy === "digilocker"} onClick={connect} className="w-full sm:w-auto">
              {busy === "digilocker" && <Spinner />} {driverReady ? "Connect again" : "Connect DigiLocker"} <ArrowRight className="size-4" aria-hidden />
            </Button>
          </div>
        </Panel>
      )}

      <section aria-labelledby="req-h">
        <div className="mb-4 flex items-baseline justify-between gap-4">
          <h2 id="req-h" className="text-xl">
            Required
          </h2>
          <p className="text-sm text-porcelain/50">PDF or photo, up to 4 MB each</p>
        </div>
        <ul className="grid gap-4">
          {REQUIRED.map((k) => (
            <DocCard key={k} kind={k} name={st.kinds[k]} d={docs[k]} busy={busy === k} aiCheck={st.ai_check} onUpload={upload} />
          ))}
        </ul>
      </section>

      <section aria-labelledby="opt-h">
        <div className="mb-4">
          <h2 id="opt-h" className="text-xl">
            Optional add-ons
          </h2>
          <p className="mt-1 text-sm text-porcelain/50">Not needed to ride. They add badges riders and drivers can see.</p>
        </div>
        <ul className="grid gap-4 md:grid-cols-2">
          {OPTIONAL.map((k) => (
            <DocCard key={k} kind={k} name={st.kinds[k]} d={docs[k]} busy={busy === k} aiCheck={st.ai_check} compact onUpload={upload} />
          ))}
        </ul>
      </section>

      <Card id="bike" icon={<Bike />} title="Your bike" description="Riders see the model, colour and number plate so they can spot you at the pin.">
        <form onSubmit={saveBike} className="grid gap-4 sm:grid-cols-[1.4fr_1fr_1fr_auto] sm:items-end">
          <Field label="Make and model" htmlFor="bm">
            <TextInput id="bm" required placeholder="Honda Shine" value={bike.make_model} onChange={(e) => setBike({ ...bike, make_model: e.target.value })} />
          </Field>
          <Field label="Colour" htmlFor="bc">
            <TextInput id="bc" placeholder="Black" value={bike.colour} onChange={(e) => setBike({ ...bike, colour: e.target.value })} />
          </Field>
          <Field label="Number plate" htmlFor="bp">
            <TextInput id="bp" required placeholder="AP39 AB 1234" value={bike.plate} onChange={(e) => setBike({ ...bike, plate: e.target.value.toUpperCase() })} />
          </Field>
          <Button type="submit" size="lg" disabled={busy === "bike"}>
            {busy === "bike" && <Spinner />} Save bike
          </Button>
        </form>
      </Card>

      {next && driverReady && st.user.vehicle && (
        <Button size="lg" onClick={() => router.push(next)} className="justify-self-start">
          All set. Continue <ArrowRight className="size-4" aria-hidden />
        </Button>
      )}

      <p className="flex items-start gap-2 text-xs leading-relaxed text-porcelain/45">
        <ShieldCheck className="mt-0.5 size-4 shrink-0" aria-hidden />
        Only our review team can open your files. We keep only the last four characters of each number. See the privacy notice for
        how long we keep things.
      </p>
    </div>
  );
}
