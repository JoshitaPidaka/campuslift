import { SiteFooter } from "@/components/brand/site-footer";
import { SiteHeader } from "@/components/brand/site-header";
import { HeroClip } from "@/components/hero/hero-clip";
import { ChooseRole } from "@/components/sections/choose-role";

/** Landing: the opening ride to the gate, then one choice, driver or rider. */
export default function Home() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="flex-1">
        <HeroClip />
        <ChooseRole />
      </main>
      <SiteFooter />
    </>
  );
}
