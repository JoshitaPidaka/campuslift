import type { Metadata } from "next";
import { MyRides } from "@/components/app/my-rides";

export const metadata: Metadata = { title: "My rides" };

export default function RidesPage() {
  return <MyRides />;
}
