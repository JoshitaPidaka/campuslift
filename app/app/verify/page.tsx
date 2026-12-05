import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/app/kit";
import { VerifyScreen } from "@/components/app/verify";

export const metadata: Metadata = { title: "Verification" };

export default function VerifyPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <VerifyScreen />
    </Suspense>
  );
}
