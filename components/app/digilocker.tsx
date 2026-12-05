"use client";

import { Check, FlaskConical, Lock } from "lucide-react";
import { motion } from "motion/react";
import { useRouter, useSearchParams } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Logo } from "@/components/brand/logo";
import { Button } from "@/components/ui/button";
import { api, type ApiError } from "@/lib/client/api";
import { cn } from "@/lib/utils";
import { Spinner } from "./kit";

const DOCS = [
  { kind: "driving_licence", label: "Driving licence", by: "Transport department" },
  { kind: "vehicle_rc", label: "Vehicle registration (RC)", by: "Transport department" },
  { kind: "insurance", label: "Two-wheeler insurance policy", by: "Insurer" },
];

function backTo() {
  try {
    return sessionStorage.getItem("cl.verify.next") || "/app/verify";
  } catch {
    return "/app/verify";
  }
}

/**
 * Practice consent screen used while the DigiLocker partner account is pending.
 * It is clearly labelled and uses CampusLift's own look, not DigiLocker's.
 */
export function DigilockerSandbox() {
  const params = useSearchParams();
  const router = useRouter();
  const state = params.get("state") ?? "";
  const [share, setShare] = useState<string[]>(["driving_licence", "vehicle_rc"]);
  const [busy, setBusy] = useState(false);

  async function allow() {
    setBusy(true);
    try {
      await api("/verify/digilocker/callback", { body: { state, share } });
      toast.success("Documents verified", { description: "Shared from the DigiLocker sandbox." });
      router.replace(backTo());
    } catch (e) {
      toast.error((e as ApiError).message);
      setBusy(false);
    }
  }

  return (
    <div className="grid min-h-svh place-items-center px-4 py-10">
      <motion.div initial={{ opacity: 0, y: 16, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.4, ease: [0.23, 1, 0.32, 1] }} className="w-full max-w-md">
        <div className="mb-6 flex items-center justify-between">
          <Logo />
          <span className="inline-flex items-center gap-1.5 rounded-full border border-smoky/50 px-3 py-1 text-xs font-bold text-[#b9c6dc]">
            <FlaskConical className="size-3.5" aria-hidden /> Sandbox
          </span>
        </div>
        <div className="overflow-hidden rounded-[1.75rem] border border-porcelain/10 bg-espresso shadow-plate">
          <div className="border-b border-porcelain/[0.08] p-6 sm:p-7">
            <p className="text-sm font-semibold text-mauve">DigiLocker practice consent</p>
            <h1 className="mt-2 text-[1.7rem]">Share documents with CampusLift</h1>
            <p className="mt-2 text-sm leading-relaxed text-porcelain/65">
              This stands in for the DigiLocker sign-in until CampusLift&apos;s partner account is approved. No real DigiLocker account or data is used; sample records are issued instead.
            </p>
          </div>
          <fieldset className="grid gap-2 p-6 sm:p-7">
            <legend className="mb-1 text-sm font-semibold text-porcelain/80">Choose what to share</legend>
            {DOCS.map((d) => {
              const on = share.includes(d.kind);
              return (
                <label key={d.kind} className={cn("flex cursor-pointer items-center gap-3.5 rounded-2xl border px-4 py-3.5 transition-colors", on ? "border-mauve/60 bg-mauve/[0.07]" : "border-porcelain/10")}>
                  <input
                    type="checkbox"
                    className="sr-only"
                    checked={on}
                    onChange={() => setShare((s) => (on ? s.filter((x) => x !== d.kind) : [...s, d.kind]))}
                  />
                  <span className={cn("grid size-5 shrink-0 place-items-center rounded-md border transition-colors", on ? "border-mauve bg-mauve text-navy" : "border-porcelain/30")}>
                    {on && <Check className="size-3.5" strokeWidth={3} aria-hidden />}
                  </span>
                  <span className="flex-1">
                    <span className="block font-semibold">{d.label}</span>
                    <span className="text-xs text-porcelain/50">Issued by {d.by}</span>
                  </span>
                </label>
              );
            })}
            <p className="mt-3 flex items-start gap-2 text-xs leading-relaxed text-porcelain/50">
              <Lock className="mt-0.5 size-3.5 shrink-0" aria-hidden /> CampusLift receives the document type, issuer, a masked number and validity. You can remove them from your profile at any time.
            </p>
          </fieldset>
          <div className="flex gap-3 border-t border-porcelain/[0.08] p-6 sm:p-7">
            <Button variant="outline" size="lg" className="flex-1" onClick={() => router.replace(backTo())}>
              Deny
            </Button>
            <Button size="lg" className="flex-1" disabled={busy || !share.length || !state} onClick={allow}>
              {busy && <Spinner />} Allow
            </Button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}

/** Where DigiLocker sends people back in live mode. */
export function DigilockerCallback() {
  const params = useSearchParams();
  const router = useRouter();
  const [failed, setFailed] = useState<string | null>(null);
  const done = useRef(false);
  const state = params.get("state");
  const code = params.get("code");
  const cancelled = Boolean(params.get("error")) || !state || !code;
  const error = cancelled ? "DigiLocker sign-in was cancelled." : failed;

  useEffect(() => {
    if (done.current || cancelled) return;
    done.current = true;
    api("/verify/digilocker/callback", { body: { state, code } })
      .then(() => {
        toast.success("Documents verified with DigiLocker");
        router.replace(backTo());
      })
      .catch((e) => setFailed((e as ApiError).message));
  }, [cancelled, state, code, router]);

  return (
    <div className="grid min-h-svh place-items-center px-4 text-center">
      {error ? (
        <div>
          <h1 className="text-[1.8rem]">Couldn&apos;t verify</h1>
          <p className="mt-2 text-porcelain/65">{error}</p>
          <Button className="mt-6" onClick={() => router.replace(backTo())}>
            Back to documents
          </Button>
        </div>
      ) : (
        <div className="flex items-center gap-3 text-porcelain/70">
          <Spinner /> Reading your documents from DigiLocker…
        </div>
      )}
    </div>
  );
}
