import { SiteFooter } from "@/components/brand/site-footer";
import { SiteHeader } from "@/components/brand/site-header";
import { Hero } from "@/components/hero/hero";
import { ClosingBoard } from "@/components/sections/closing-board";
import { DeparturesBoard } from "@/components/sections/departures-board";
import { DriverEarnings } from "@/components/sections/driver-earnings";
import { RoadSwap } from "@/components/sections/road-swap";
import { SafetyNotice } from "@/components/sections/safety-notice";

export default function Home() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="flex-1">
        <Hero />
        <RoadSwap />
        <DeparturesBoard />
        <SafetyNotice />
        <DriverEarnings />
        <ClosingBoard />
      </main>
      <SiteFooter />
    </>
  );
}
