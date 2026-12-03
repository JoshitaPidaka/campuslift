import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { Rise } from "@/components/motion/reveal";
import { t } from "@/lib/i18n";

const s = t.safety;

/** Enamel railway notice plate: black header band, trilingual title, rules below. */
export function SafetyNotice() {
  return (
    <section
      id="safety"
      aria-labelledby="safety-title"
      className="px-4 py-16 sm:px-8 sm:py-24"
    >
      <Rise className="mx-auto max-w-6xl">
        <div className="overflow-hidden rounded-md border-[3px] border-asphalt bg-card text-card-foreground shadow-plate">
          <div className="flex flex-wrap items-baseline gap-x-5 gap-y-1 bg-asphalt px-5 py-3 text-sign sm:px-8">
            <span
              aria-hidden="true"
              className="font-telugu text-2xl font-semibold"
            >
              {s.plate.te}
            </span>
            <span
              aria-hidden="true"
              className="font-deva text-2xl font-semibold"
            >
              {s.plate.hi}
            </span>
            <span className="sign text-3xl">{s.plate.en}</span>
          </div>
          <div className="px-5 py-8 sm:px-8 sm:py-10">
            <h2 id="safety-title" className="text-[clamp(2.4rem,6vw,4.5rem)]">
              {s.heading}
            </h2>
            <ul className="mt-8 grid gap-x-10 md:grid-cols-2">
              {s.items.map((item) => (
                <li
                  key={item.title}
                  className="flex gap-4 border-t-2 border-kerb py-5"
                >
                  <span
                    aria-hidden="true"
                    className="mt-2 size-3 shrink-0 rotate-45 bg-stop"
                  />
                  <div>
                    <h3 className="text-2xl">{item.title}</h3>
                    <p className="mt-1.5 text-muted-foreground">{item.body}</p>
                  </div>
                </li>
              ))}
            </ul>
            <Link
              href="/legal/safety"
              className="sign group mt-6 inline-flex min-h-11 items-center gap-2 text-xl underline decoration-sign decoration-[3px] underline-offset-[6px] hover:decoration-asphalt"
            >
              {s.link}
              <ArrowRight
                className="size-5 transition-transform duration-150 ease-out-strong group-hover:translate-x-1"
                aria-hidden="true"
              />
            </Link>
          </div>
        </div>
      </Rise>
    </section>
  );
}
