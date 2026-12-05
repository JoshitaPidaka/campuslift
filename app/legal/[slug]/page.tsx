import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteFooter } from "@/components/brand/site-footer";
import { SiteHeader } from "@/components/brand/site-header";
import { policies } from "@/data/legal";

export function generateStaticParams() {
  return Object.keys(policies).map((slug) => ({ slug }));
}

export async function generateMetadata({ params }: PageProps<"/legal/[slug]">): Promise<Metadata> {
  const { slug } = await params;
  return { title: policies[slug]?.title ?? "Policy" };
}

export default async function PolicyPage({ params }: PageProps<"/legal/[slug]">) {
  const { slug } = await params;
  const p = policies[slug];
  if (!p) notFound();
  return (
    <>
      <SiteHeader />
      <main id="main" className="mx-auto w-full max-w-[44rem] flex-1 px-5 pt-14 pb-24 sm:pt-20">
        <p className="text-sm font-semibold text-mauve">CampusLift pilot · draft</p>
        <h1 className="mt-3 text-[2.4rem] sm:text-[3rem]">{p.title}</h1>
        <p className="mt-4 text-lg leading-relaxed text-porcelain/75">{p.intro}</p>
        <div className="mt-12 grid gap-10">
          {p.sections.map((s) => (
            <section key={s.h}>
              <h2 className="text-xl">{s.h}</h2>
              <ul className="mt-3 grid gap-2.5">
                {s.p.map((line) => (
                  <li key={line} className="flex gap-3 leading-relaxed text-porcelain/75">
                    <span className="mt-2.5 size-1.5 shrink-0 rounded-full bg-mauve" aria-hidden />
                    {line}
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
        <p className="mt-14 rounded-2xl border border-porcelain/10 px-5 py-4 text-sm leading-relaxed text-porcelain/55">
          This is a plain-language draft for the pilot. It will be reviewed by the university before public launch.{" "}
          <Link href="/legal/grievance" className="underline underline-offset-2 hover:text-porcelain">
            Questions?
          </Link>
        </p>
      </main>
      <SiteFooter />
    </>
  );
}
