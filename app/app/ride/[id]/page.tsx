import type { Metadata } from "next";
import { Suspense } from "react";
import { Skeleton } from "@/components/app/kit";
import { RideDetail } from "@/components/app/ride-detail";

export const metadata: Metadata = { title: "Ride" };

export default function RidePage() {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <RideDetail />
    </Suspense>
  );
}
