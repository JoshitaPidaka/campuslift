import type { Metadata } from "next";
import { Suspense } from "react";
import { DigilockerCallback } from "@/components/app/digilocker";

export const metadata: Metadata = { title: "DigiLocker" };

export default function CallbackPage() {
  return (
    <Suspense fallback={<div className="min-h-svh" />}>
      <DigilockerCallback />
    </Suspense>
  );
}
