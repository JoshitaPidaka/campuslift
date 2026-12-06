"use client";

import {
  ArrowRight,
  BadgeCheck,
  Clock,
  FileUp,
  KeyRound,
  ShieldCheck,
  TriangleAlert,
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
import { Field, PageTitle, Panel, Skeleton, Spinner, TextInput } from "./kit";

type Status = {
  digilocker_mode: "off" | "sandbox" | "live";
  ai_check: boolean;
  documents: Doc[];
  kinds: Record<string, string>;
  user: Me;
};

const ORDER = ["driving_licence", "vehicle_rc", "insurance", "college_id"];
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
const WHO: Record<string, string> = {
  driving_licence: "Needed to offer rides",
  vehicle_rc: "Needed to offer rides",
  insurance: "Recommended for drivers",
  college_id: "Gives riders the student badge",
};

function DocState({ d }: { d?: Doc }) {
  if (!d) return <span className="text-sm text-porcelain/45">Not added</span>;
  if (d.status === "verified")
    return (
      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#9cc5a9]">
        <BadgeCheck className="size-4" aria-hidden /> Verified
        {d.source === "digilocker" ? " via DigiLocker" : ""}
      </span>
    );
  if (d.status === "pending")
    return (
      <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#b9c6dc]">
        <Clock className="size-4" aria-hidden /> In review
      </span>
    );
  return (
    <span className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#e6a5a0]">
      <TriangleAlert className="size-4" aria-hidden /> Needs another look
    </span>
  );
}

export function VerifyScreen() {
  const { setMe } = useSession();
  const router = useRouter();
  const params = useSearchParams();
  const next = params.get("next");
  const [st, setSt] = useState<Status | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [upKind, setUpKind] = useState("college_id");
  const [upNumber, setUpNumber] = useState("");
  const [bike, setBike] = useState({ make_model: "", colour: "", plate: "" });
  const fileRef = useRef<HTMLInputElement>(null);

  const load = () =>
    api<Status>("/verify").then((s) => {
      setSt(s);
      setMe(s.user);
      if (s.digilocker_mode === "off") {
        // Without DigiLocker, start the upload form on the first driver document still missing
        const have = new Set(s.documents.map((d) => d.kind));
        setUpKind((k) =>
          k !== "college_id"
            ? k
            : !have.has("driving_licence")
              ? "driving_licence"
              : !have.has("vehicle_rc")
                ? "vehicle_rc"
                : k,
        );
      }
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

  async function upload(picked: File) {
    setBusy("upload");
    const file = await shrinkPhoto(picked);
    if (file.size > MAX_BYTES) {
      toast.error("Keep the file under 4 MB. A photo of the document works too.");
      setBusy(null);
      if (fileRef.current) fileRef.current.value = "";
      return;
    }
    const form = new FormData();
    form.set("kind", upKind);
    form.set("number", upNumber);
    form.set("file", file);
    try {
      const { document: d } = await api<{ document: Doc }>("/verify/upload", { form });
      if (d.check && d.check.verdict !== "looks_good" && d.check.message)
        toast.warning("Uploaded, but take a look", { description: d.check.message, duration: 10000 });
      else
        toast.success("Uploaded", {
          description: d.check?.verdict === "looks_good"
            ? "The first check passed. Our team confirms it next, usually within a day."
            : "Our team checks it, usually within a day.",
        });
      setUpNumber("");
      await load();
    } catch (e) {
      toast.error((e as ApiError).message);
    } finally {
      setBusy(null);
      if (fileRef.current) fileRef.current.value = "";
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

  return (
    <div className="mx-auto max-w-3xl">
      <PageTitle eyebrow="Verification" title="Your documents">
        {digilocker
          ? "Drivers verify their licence and RC before offering a ride. DigiLocker shares government-issued copies, so there is nothing to scan."
          : "Drivers verify their licence and RC before offering a ride. Upload a clear photo or PDF of each and our team checks them, usually within a day."}
      </PageTitle>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6">
        {digilocker && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
          >
            <Panel className="relative overflow-hidden p-6 sm:p-8">
              <div
                aria-hidden
                className="pointer-events-none absolute -right-20 -bottom-24 size-72 rounded-full bg-smoky/[0.12] blur-3xl"
              />
              <div className="relative flex flex-wrap items-start gap-5">
                <span className="grid size-14 shrink-0 place-items-center rounded-2xl bg-navy-2 text-mauve">
                  <KeyRound className="size-7" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-[1.5rem]">Verify with DigiLocker</h2>
                    {st.digilocker_mode === "sandbox" && (
                      <span className="rounded-full border border-smoky/50 px-2.5 py-0.5 text-[11px] font-bold tracking-wide text-[#b9c6dc] uppercase">
                        Sandbox
                      </span>
                    )}
                  </div>
                  <p className="mt-2 max-w-lg text-sm leading-relaxed text-porcelain/70">
                    Sign in to DigiLocker, choose the driving licence and
                    vehicle RC to share, and come straight back. We store only
                    the document type, issuer, masked number and validity.
                  </p>
                  {st.digilocker_mode === "sandbox" && (
                    <p className="mt-2 max-w-lg text-xs leading-relaxed text-porcelain/50">
                      Test mode: the live connection switches on once the API
                      Setu partner account is approved. Until then a practice
                      consent screen issues sample documents.
                    </p>
                  )}
                </div>
                <Button
                  size="lg"
                  disabled={busy === "digilocker"}
                  onClick={connect}
                  className="w-full sm:w-auto"
                >
                  {busy === "digilocker" && <Spinner />}{" "}
                  {driverReady ? "Connect again" : "Connect DigiLocker"}{" "}
                  <ArrowRight className="size-4" aria-hidden />
                </Button>
              </div>
            </Panel>
          </motion.div>
        )}

        <Panel className="p-0">
          <ul className="divide-y divide-porcelain/[0.07]">
            {ORDER.map((k) => {
              const d = docs[k];
              return (
                <li
                  key={k}
                  className="flex flex-wrap items-center gap-x-4 gap-y-1 px-5 py-4 sm:px-6"
                >
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold">{st.kinds[k]}</p>
                    <p className="text-sm text-porcelain/50">
                      {d?.number_masked ? `${d.number_masked} · ` : ""}
                      {d?.issuer || WHO[k]}
                      {d?.valid_till
                        ? ` · valid till ${new Date(d.valid_till).toLocaleDateString("en-IN", { month: "short", year: "numeric" })}`
                        : ""}
                    </p>
                    {d?.status === "rejected" && d.review_note && (
                      <p className="mt-1 text-sm text-[#e6a5a0]">
                        {d.review_note}
                      </p>
                    )}
                    {d?.status === "pending" &&
                      d.check?.verdict === "looks_good" && (
                        <p className="mt-1 text-sm text-porcelain/50">
                          First check passed. Our team confirms it next.
                        </p>
                      )}
                    {d?.status === "pending" &&
                      d.check &&
                      d.check.verdict !== "looks_good" &&
                      d.check.message && (
                        <p className="mt-1 text-sm text-[#e3c28f]">
                          {d.check.message} You can upload a new one below.
                        </p>
                      )}
                  </div>
                  <DocState d={d} />
                </li>
              );
            })}
          </ul>
        </Panel>

        <div className="grid grid-cols-[minmax(0,1fr)] gap-6 md:grid-cols-2">
          <Panel>
            <h2 className="flex items-center gap-2 text-lg">
              <FileUp className="size-5 text-mauve" aria-hidden />{" "}
              {digilocker ? "Upload instead" : "Upload a document"}
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-porcelain/60">
              {digilocker
                ? "For a college ID, or if DigiLocker doesn't have your document. Our team checks it."
                : "Licence and RC to offer rides; a college ID for the student badge. Our team checks each one."}
              {st.ai_check &&
                " An automatic check reads it first, so you hear about a blurry photo or the wrong document straight away."}
            </p>
            <div className="mt-5 grid gap-4">
              <Field label="Document" htmlFor="kind">
                <select
                  id="kind"
                  value={upKind}
                  onChange={(e) => setUpKind(e.target.value)}
                  className="h-12 w-full rounded-xl border border-porcelain/10 bg-navy-2 px-4 text-[16px] text-porcelain outline-none [color-scheme:dark] focus:border-smoky"
                >
                  {ORDER.map((k) => (
                    <option key={k} value={k}>
                      {st.kinds[k]}
                    </option>
                  ))}
                </select>
              </Field>
              <Field
                label="Document number"
                htmlFor="docno"
                hint="We keep only the last four characters."
              >
                <TextInput
                  id="docno"
                  value={upNumber}
                  onChange={(e) => setUpNumber(e.target.value)}
                  placeholder="e.g. 21BCE7123"
                />
              </Field>
              <input
                ref={fileRef}
                type="file"
                accept="application/pdf,image/jpeg,image/png,image/webp"
                className="sr-only"
                id="docfile"
                onChange={(e) =>
                  e.target.files?.[0] && upload(e.target.files[0])
                }
              />
              <Button
                asChild
                variant="outline"
                size="lg"
                className={cn(
                  "h-auto min-h-12 py-3 text-center whitespace-normal",
                  busy === "upload" && "pointer-events-none opacity-60",
                )}
              >
                <label htmlFor="docfile" className="cursor-pointer">
                  {busy === "upload" ? (
                    <Spinner />
                  ) : (
                    <FileUp className="size-4" aria-hidden />
                  )}{" "}
                  {busy === "upload"
                    ? st.ai_check
                      ? "Uploading and checking…"
                      : "Uploading…"
                    : "Choose file (PDF or photo, up to 4 MB)"}
                </label>
              </Button>
            </div>
          </Panel>

          <Panel>
            <h2 className="flex items-center gap-2 text-lg">
              <ShieldCheck className="size-5 text-mauve" aria-hidden /> Your
              bike
            </h2>
            <p className="mt-1 text-sm leading-relaxed text-porcelain/60">
              Riders see the model and plate so they can spot you at the pin.
            </p>
            <form onSubmit={saveBike} className="mt-5 grid gap-4">
              <Field label="Make and model" htmlFor="bm">
                <TextInput
                  id="bm"
                  required
                  placeholder="Honda Shine"
                  value={bike.make_model}
                  onChange={(e) =>
                    setBike({ ...bike, make_model: e.target.value })
                  }
                />
              </Field>
              <div className="grid grid-cols-2 gap-4">
                <Field label="Colour" htmlFor="bc">
                  <TextInput
                    id="bc"
                    placeholder="Black"
                    value={bike.colour}
                    onChange={(e) =>
                      setBike({ ...bike, colour: e.target.value })
                    }
                  />
                </Field>
                <Field label="Number plate" htmlFor="bp">
                  <TextInput
                    id="bp"
                    required
                    placeholder="AP39 AB 1234"
                    value={bike.plate}
                    onChange={(e) =>
                      setBike({ ...bike, plate: e.target.value.toUpperCase() })
                    }
                  />
                </Field>
              </div>
              <Button type="submit" size="lg" disabled={busy === "bike"}>
                {busy === "bike" && <Spinner />} Save bike
              </Button>
            </form>
          </Panel>
        </div>

        {next && driverReady && st.user.vehicle && (
          <Button
            size="lg"
            onClick={() => router.push(next)}
            className="justify-self-start"
          >
            All set. Continue <ArrowRight className="size-4" aria-hidden />
          </Button>
        )}
      </div>
    </div>
  );
}
