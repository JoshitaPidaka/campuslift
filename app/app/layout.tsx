import type { Metadata } from "next";
import { Suspense } from "react";
import { AppShell, ShellFallback } from "@/components/app/shell";

export const metadata: Metadata = { title: { default: "Home", template: "%s · CampusLift" } };

export default function AppLayout({ children }: LayoutProps<"/app">) {
  return (
    <Suspense fallback={<ShellFallback />}>
      <AppShell>{children}</AppShell>
    </Suspense>
  );
}
