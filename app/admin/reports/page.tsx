import type { Metadata } from "next";
import { ReportsPage } from "@/components/admin/pages";

export const metadata: Metadata = { title: "Reports" };

export default function Page() {
  return <ReportsPage />;
}
