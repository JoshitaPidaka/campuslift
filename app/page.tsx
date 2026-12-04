import { SiteFooter } from "@/components/brand/site-footer";
import { SiteHeader } from "@/components/brand/site-header";
import { RideFilm } from "@/components/hero/ride-film";
import { ChooseRole } from "@/components/sections/choose-role";

/** Landing: the opening film, scrubbed by scroll, then one choice, driver or rider. */
export default function Home() {
  return (
    <>
      <SiteHeader />
      <main id="main" className="flex-1">
        <RideFilm />
        <ChooseRole />
      </main>
      <SiteFooter />
    </>
  );
}
