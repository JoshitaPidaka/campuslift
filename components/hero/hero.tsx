import { Reveal, RevealItem, Rise } from "@/components/motion/reveal";
import { Nameboard } from "@/components/station/nameboard";
import { HeroClip } from "@/components/hero/hero-clip";
import { RouteDemo } from "@/components/hero/route-demo";
import { SeatSearch } from "@/components/hero/seat-search";
import { t } from "@/lib/i18n";

export function Hero() {
  return (
    <>
      <HeroClip />
      <section aria-labelledby="hero-title" className="relative -mt-[50svh] border-b-[3px] border-asphalt">
        <div className="grid lg:min-h-[calc(100svh-4.5rem)] lg:grid-cols-[minmax(0,30rem)_minmax(0,1fr)] xl:grid-cols-[minmax(0,34rem)_minmax(0,1fr)]">
          <Reveal amount={0.3} className="flex flex-col justify-center gap-6 px-4 pt-8 pb-10 sm:px-8 lg:py-12 lg:pr-10 lg:pl-[max(2rem,calc((100vw-80rem)/2))]">
            <RevealItem className="self-start">
              <Nameboard lines={t.nameboard} size="sm" posts />
            </RevealItem>
            <RevealItem>
              <h1 id="hero-title" className="text-[clamp(2.75rem,5.4vw,4.4rem)]">
                {t.hero.headline}
              </h1>
              <p className="mt-4 max-w-[34ch] text-lg text-muted-foreground">{t.hero.sub}</p>
            </RevealItem>
            <RevealItem>
              <SeatSearch />
            </RevealItem>
          </Reveal>
          <Rise delay={0.15} className="flex flex-col">
            <RouteDemo className="flex-1 border-asphalt lg:border-l-[3px]" />
          </Rise>
        </div>
      </section>
    </>
  );
}
