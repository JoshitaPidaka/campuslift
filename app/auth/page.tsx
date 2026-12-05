import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthFlow } from "@/components/app/auth-flow";

export const metadata: Metadata = { title: "Log in" };

export default function AuthPage() {
  return (
    <Suspense fallback={<div className="min-h-svh bg-navy" />}>
      <AuthFlow />
    </Suspense>
  );
}
