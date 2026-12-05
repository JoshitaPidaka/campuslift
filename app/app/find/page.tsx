import type { Metadata } from "next";
import { FindRide } from "@/components/app/find";

export const metadata: Metadata = { title: "Find a ride" };

export default function FindPage() {
  return <FindRide />;
}
