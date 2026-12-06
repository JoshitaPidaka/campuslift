import type { Metadata } from "next";
import { ZonesPage } from "@/components/admin/pages";

export const metadata: Metadata = { title: "Pickup zones" };

export default function Page() {
  return <ZonesPage />;
}
