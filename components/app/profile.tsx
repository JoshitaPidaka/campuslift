"use client";

import { ArrowRight, LogOut, ShieldCheck, UserCog } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { api, type ApiError } from "@/lib/client/api";
import { useSession } from "@/lib/client/session";
import type { Me } from "@/lib/client/types";
import { Avatar, Field, Panel, Segmented, Spinner, TextInput, Verified } from "./kit";

export function ProfileScreen() {
  const { me, setMe, signOut } = useSession();
  const router = useRouter();
  const [f, setF] = useState(() => ({
    name: me?.name ?? "",
    phone: me?.phone ?? "",
    gender: me?.gender ?? "",
    programme: me?.programme ?? "",
    women_only: me?.women_only ?? false,
    emergency_name: me?.emergency_name ?? "",
    emergency_phone: me?.emergency_phone ?? "",
  }));
  const [busy, setBusy] = useState(false);
  if (!me) return null;

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const u = await api<Me>("/me", { method: "PUT", body: f });
      setMe(u);
      toast.success("Profile saved");
    } catch (err) {
      toast.error((err as ApiError).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto grid max-w-3xl gap-8">
      <header className="flex items-center gap-5">
        <Avatar user={me} size={72} />
        <div className="min-w-0">
          <h1 className="truncate text-[2rem]">{me.name}</h1>
          <p className="truncate text-porcelain/60">{me.email}</p>
          <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1">
            <Verified ok={me.driver_status === "verified"} label="Driver" />
            <Verified ok={me.rider_status === "verified"} label="Student ID" />
          </div>
        </div>
      </header>

      <div className="grid gap-3 sm:grid-cols-2">
        <Link href="/app/verify" className="group flex items-center gap-4 rounded-[1.5rem] border border-porcelain/[0.07] bg-navy-2/60 p-5 transition-colors hover:bg-navy-2">
          <ShieldCheck className="size-5 text-mauve" aria-hidden />
          <span className="flex-1 font-semibold">Documents and bike</span>
          <ArrowRight className="size-4 text-porcelain/40 transition-transform group-hover:translate-x-1" aria-hidden />
        </Link>
        {me.is_admin && (
          <Link href="/app/admin" className="group flex items-center gap-4 rounded-[1.5rem] border border-porcelain/[0.07] bg-navy-2/60 p-5 transition-colors hover:bg-navy-2">
            <UserCog className="size-5 text-mauve" aria-hidden />
            <span className="flex-1 font-semibold">Admin review</span>
            <ArrowRight className="size-4 text-porcelain/40 transition-transform group-hover:translate-x-1" aria-hidden />
          </Link>
        )}
      </div>

      <Panel>
        <h2 className="text-xl">Your details</h2>
        <form onSubmit={save} className="mt-6 grid gap-5">
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Full name" htmlFor="pn">
              <TextInput id="pn" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
            </Field>
            <Field label="Mobile number" htmlFor="pp" hint="Shared with your driver or rider once a ride is confirmed.">
              <TextInput id="pp" type="tel" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} />
            </Field>
          </div>
          <Field label="Programme and year" htmlFor="pg">
            <TextInput id="pg" value={f.programme} onChange={(e) => setF({ ...f, programme: e.target.value })} />
          </Field>
          <Field label="Gender">
            <Segmented
              id="pgender"
              value={f.gender}
              onChange={(g) => setF({ ...f, gender: g, women_only: g === "woman" ? f.women_only : false })}
              options={[
                { value: "woman", label: "Woman" },
                { value: "man", label: "Man" },
                { value: "other", label: "Other" },
              ]}
            />
          </Field>
          {f.gender === "woman" && (
            <label className="flex cursor-pointer items-center justify-between gap-4 rounded-2xl bg-navy-2/60 p-4">
              <span>
                <span className="block font-semibold">Prefer women drivers</span>
                <span className="text-sm text-porcelain/55">Women-only rides are marked in your results.</span>
              </span>
              <input type="checkbox" className="cl-switch" checked={f.women_only} onChange={(e) => setF({ ...f, women_only: e.target.checked })} />
            </label>
          )}
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Emergency contact" htmlFor="pen">
              <TextInput id="pen" value={f.emergency_name} onChange={(e) => setF({ ...f, emergency_name: e.target.value })} />
            </Field>
            <Field label="Their number" htmlFor="pep">
              <TextInput id="pep" type="tel" value={f.emergency_phone} onChange={(e) => setF({ ...f, emergency_phone: e.target.value })} />
            </Field>
          </div>
          <Button type="submit" size="lg" disabled={busy} className="justify-self-start">
            {busy && <Spinner />} Save changes
          </Button>
        </form>
      </Panel>

      <Button
        variant="ghost"
        className="justify-self-start text-porcelain/60"
        onClick={() => {
          signOut();
          router.replace("/");
        }}
      >
        <LogOut className="size-4" aria-hidden /> Log out
      </Button>
    </div>
  );
}
