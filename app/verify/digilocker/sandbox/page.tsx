import type { Metadata } from "next";
import { Suspense } from "react";
import { DigilockerSandbox } from "@/components/app/digilocker";

export const metadata: Metadata = { title: "DigiLocker sandbox" };

export default function SandboxPage() {
  return (
    <Suspense fallback={<div className="min-h-svh" />}>
      <DigilockerSandbox />
    </Suspense>
  );
}
