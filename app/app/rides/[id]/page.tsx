import type { Metadata } from "next";
import { Suspense } from "react";
import { BookingLive } from "@/components/app/booking-live";
import { Skeleton } from "@/components/app/kit";

export const metadata: Metadata = { title: "Ride" };

export default function BookingPage() {
  return (
    <Suspense fallback={<Skeleton className="h-96" />}>
      <BookingLive />
    </Suspense>
  );
}
