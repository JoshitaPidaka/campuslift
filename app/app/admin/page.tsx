import { redirect } from "next/navigation";

// The review queue moved into the admin console.
export default function OldAdminPage() {
  redirect("/admin/documents");
}
