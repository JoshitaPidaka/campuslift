import type { Metadata } from "next";
import { OfferWizard } from "@/components/app/offer-wizard";

export const metadata: Metadata = { title: "Offer a ride" };

export default function OfferPage() {
  return <OfferWizard />;
}
