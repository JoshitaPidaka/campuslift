import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { Nameboard } from "@/components/station/nameboard";
import { Button } from "@/components/ui/button";
import { Rise } from "@/components/motion/reveal";
import { t } from "@/lib/i18n";

export function ClosingBoard() {
  return (
    <section
      aria-labelledby="close-title"
      className="px-4 py-20 sm:px-8 sm:py-28"
    >
      <Rise className="mx-auto flex max-w-6xl flex-col items-center text-center">
        <Nameboard lines={t.nameboard} size="lg" posts />
        <h2 id="close-title" className="mt-10 text-[clamp(2.2rem,5vw,3.75rem)]">
          {t.close.heading}
        </h2>
        <div className="mt-8 flex w-full max-w-md flex-col gap-3 sm:flex-row">
          <Button asChild size="lg" className="flex-1">
            <Link href="/auth?role=passenger">
              {t.close.find}
              <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
          <Button asChild size="lg" variant="outline" className="flex-1">
            <Link href="/auth?role=driver">{t.close.offer}</Link>
          </Button>
        </div>
      </Rise>
    </section>
  );
}
