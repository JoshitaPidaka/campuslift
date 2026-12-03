"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import {
  Bar,
  BarChart,
  BarXAxis,
  ChartTooltip,
  Grid,
} from "@/components/charts";
import { Button } from "@/components/ui/button";
import { BikeShot } from "@/components/sections/bike-shot";
import { Rise } from "@/components/motion/reveal";
import { t } from "@/lib/i18n";

const dr = t.drivers;
/** Illustrative week. Fuel assumes a 28 km round trip at about ₹2.7 per km. */
const week = [
  { day: "Mon", fares: 60, fuel: 76 },
  { day: "Tue", fares: 75, fuel: 76 },
  { day: "Wed", fares: 45, fuel: 76 },
  { day: "Thu", fares: 80, fuel: 76 },
  { day: "Fri", fares: 70, fuel: 76 },
  { day: "Sat", fares: 30, fuel: 40 },
];

export function DriverEarnings() {
  return (
    <section
      id="drivers"
      aria-labelledby="drivers-title"
      className="border-y-[3px] border-asphalt bg-sign px-4 py-16 text-asphalt sm:px-8 sm:py-24"
    >
      <Rise className="mx-auto grid max-w-6xl gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] lg:gap-14">
        <div>
          <h2 id="drivers-title" className="text-[clamp(2.4rem,6vw,4.5rem)]">
            {dr.heading}
          </h2>
          <p className="mt-4 max-w-[38ch] text-lg">{dr.sub}</p>

          <div className="mt-8 rounded-md border-[3px] border-asphalt bg-card text-card-foreground">
            <h3 className="border-b-[3px] border-asphalt px-4 py-2 text-xl">
              {dr.tableTitle}
            </h3>
            <table className="w-full text-left">
              <tbody>
                {dr.bands.map((band) => (
                  <tr
                    key={band.dist}
                    className="border-b-2 border-kerb last:border-0"
                  >
                    <th scope="row" className="px-4 py-2.5 font-normal">
                      {band.dist}
                    </th>
                    <td className="sign figures px-4 py-2.5 text-right text-xl">
                      {band.fare}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-sm">{dr.tableNote}</p>

          <Button asChild variant="secondary" size="lg" className="mt-8">
            <Link href="/auth?role=driver">
              {dr.cta}
              <ArrowRight aria-hidden="true" />
            </Link>
          </Button>
        </div>

        <div className="flex flex-col gap-6 self-start">
          <BikeShot />
          <figure className="rounded-md border-[3px] border-asphalt bg-card text-card-foreground p-4 sm:p-6">
            <figcaption className="flex flex-wrap items-baseline justify-between gap-2">
              <span className="sign text-xl">{dr.chartTitle}</span>
              <span className="flex items-center gap-4 text-sm">
                <span className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="size-3 rounded-sm bg-asphalt"
                  />{" "}
                  {dr.recovered}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span
                    aria-hidden="true"
                    className="size-3 rounded-sm border-2 border-asphalt bg-kerb"
                  />{" "}
                  {dr.fuel}
                </span>
              </span>
            </figcaption>
            <BarChart
              data={week}
              xDataKey="day"
              aspectRatio="16 / 10"
              barGap={0.3}
              className="mt-4"
            >
              <Grid horizontal />
              <Bar dataKey="fares" fill="var(--color-asphalt)" lineCap={3} />
              <Bar dataKey="fuel" fill="var(--color-kerb)" lineCap={3} />
              <BarXAxis />
              <ChartTooltip />
            </BarChart>
            <p className="mt-3 text-sm text-muted-foreground">{dr.chartNote}</p>
          </figure>
        </div>
      </Rise>
    </section>
  );
}
