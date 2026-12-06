import type { Metadata } from "next";
import { DocumentsPage } from "@/components/admin/pages";

export const metadata: Metadata = { title: "Documents" };

export default function Page() {
  return <DocumentsPage />;
}
