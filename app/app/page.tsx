import { Suspense } from "react";
import { Skeleton } from "@/components/app/kit";
import { HomeScreen } from "@/components/app/home";

export default function AppHome() {
  return (
    <Suspense fallback={<Skeleton className="h-64" />}>
      <HomeScreen />
    </Suspense>
  );
}
