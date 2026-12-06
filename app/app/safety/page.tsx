import type { Metadata } from "next";
import { SafetyScreen } from "@/components/app/safety";

export const metadata: Metadata = { title: "Safety centre" };

export default function SafetyPage() {
  return <SafetyScreen />;
}
