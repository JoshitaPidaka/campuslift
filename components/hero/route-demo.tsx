"use client";

import { animate, stagger } from "animejs";
import { ArrowLeft, ArrowRight, BadgeCheck, HardHat, RotateCcw } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import Link from "next/link";
import type { Map as MLMap, GeoJSONSource, Marker } from "maplibre-gl";
import { useCallback, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Button } from "@/components/ui/button";
import { Milestone } from "@/components/station/milestone";
import { SplitFlap } from "@/components/station/split-flap";
import {
  bounds,
  clock,
  DEPARTURE_MIN,
  destination,
  fastestRouteId,
  origin,
  ROUTE_HEX,
  routes,
  sliceRoute,
  stopAt,
  type DemoPin,
  type DemoRoute,
} from "@/data/geo";
import { t } from "@/lib/i18n";
import { cn } from "@/lib/utils";

const d = t.demo;
const STYLE_URL = "https://tiles.openfreemap.org/styles/positron";

type Phase = "drawing" | "route" | "pins" | "ticket";

const lineGeo = (coords: [number, number][]) => ({
  type: "Feature" as const,
  properties: {},
  geometry: { type: "LineString" as const, coordinates: coords },
});

/**
 * Live route demo on the real Tadepalli to VIT-AP map.
 * Three OSRM roads draw in; the rider picks one; milestone stops drop onto it;
 * the passenger taps a stone and gets a ticket. Autoplays once, and any tap takes over.
 */
export function RouteDemo({ className }: { className?: string }) {
  const reduce = useReducedMotion();
  const mapEl = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const markersRef = useRef<Marker[]>([]);
  const touched = useRef(false);
  const timers = useRef<number[]>([]);
  const dropTimers = useRef<number[]>([]);
  const routeIdRef = useRef<string | null>(null);
  // Map event handlers are bound once; they call the latest handlers through this ref.
  const actions = useRef<{
    pickRoute: (id: string, byUser: boolean) => void;
    mapClick: (x: number, y: number) => void;
  }>({ pickRoute: () => {}, mapClick: () => {} });

  const [phase, setPhase] = useState<Phase>("drawing");
  const [routeId, setRouteId] = useState<string | null>(null);
  const [pinId, setPinId] = useState<string | null>(null);
  const [pinHosts, setPinHosts] = useState<{ pin: DemoPin; el: HTMLElement }[]>([]);
  const [ready, setReady] = useState(false);
  const [desktop, setDesktop] = useState(false);

  const route = routes.find((r) => r.id === routeId) ?? null;
  const stops = pinHosts.map((h) => h.pin);
  const pin = stops.find((p) => p.id === pinId) ?? null;
  const [limitHit, setLimitHit] = useState(false);

  const later = (fn: () => void, ms: number) => {
    timers.current.push(window.setTimeout(fn, ms));
  };
  const clearTimers = () => {
    timers.current.forEach(clearTimeout);
    timers.current = [];
  };

  useEffect(() => {
    const mq = window.matchMedia("(min-width: 1024px)");
    const on = () => setDesktop(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  const padding = useCallback(
    () => (desktop ? { top: 120, bottom: 72, left: 72, right: 450 } : { top: 80, bottom: 48, left: 56, right: 56 }),
    [desktop],
  );

  /* Map boot */
  useEffect(() => {
    let cancelled = false;
    let map: MLMap | null = null;
    (async () => {
      const ml = await import("maplibre-gl");
      // Bundlers cannot resolve MapLibre's worker; serve the copy in /public/vendor (same maplibre-gl version).
      ml.setWorkerUrl(new URL("/vendor/maplibre-gl-worker.mjs", window.location.origin).href);
      if (cancelled || !mapEl.current) return;
      const m = new ml.Map({
        container: mapEl.current,
        style: STYLE_URL,
        bounds: bounds,
        fitBoundsOptions: { padding: 40 },
        attributionControl: { compact: true },
        cooperativeGestures: true,
        dragRotate: false,
        pitchWithRotate: false,
      });
      map = m;
      mapRef.current = m;
      m.touchZoomRotate.disableRotation();

      map.on("load", () => {
        if (!map) return;
        routes.forEach((r, i) => {
          map!.addSource(`route-${r.id}`, { type: "geojson", data: lineGeo(sliceRoute(r, 0)) });
          map!.addLayer({
            id: `casing-${r.id}`,
            type: "line",
            source: `route-${r.id}`,
            layout: { "line-cap": "round", "line-join": "round" },
            paint: { "line-color": "#141413", "line-width": 9, "line-opacity": 1 },
          });
          map!.addLayer({
            id: `line-${r.id}`,
            type: "line",
            source: `route-${r.id}`,
            layout: { "line-cap": "round", "line-join": "round" },
            paint: { "line-color": ROUTE_HEX[i], "line-width": 5, "line-opacity": 1 },
          });
          map!.on("mouseenter", `casing-${r.id}`, () => (map!.getCanvas().style.cursor = "pointer"));
          map!.on("mouseleave", `casing-${r.id}`, () => (map!.getCanvas().style.cursor = ""));
        });

        // One tap handler: picks a road, or while placing stops, plants one on the chosen road
        map!.on("click", (e) => actions.current.mapClick(e.point.x, e.point.y));

        // Termini: small nameboards
        const end = (label: string, lngLat: [number, number], anchor: "left" | "right") => {
          const el = document.createElement("div");
          el.className =
            "sign rounded-[4px] border-2 border-[#141413] bg-[#f7c600] px-2 py-0.5 text-[0.95rem] leading-tight text-[#141413] shadow-[0_3px_0_#141413]";
          el.textContent = label;
          new ml.Marker({ element: el, anchor, offset: [anchor === "left" ? 10 : -10, 0] }).setLngLat(lngLat).addTo(map!);
        };
        end(origin.label, [origin.lng, origin.lat], "left");
        end("VIT-AP", [destination.lng, destination.lat], "right");

        map!.fitBounds(bounds, { padding: padding(), duration: 0 });
        setReady(true);
      });
    })();
    return () => {
      cancelled = true;
      clearTimers();
      map?.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* Refit when the layout breakpoint changes */
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    const r = routes.find((x) => x.id === routeIdRef.current);
    map.resize();
    map.fitBounds(r ? routeBounds(r) : bounds, { padding: padding(), duration: 0 });
  }, [desktop, ready, padding]);

  /* Draw-in, then autoplay */
  const drawIn = useCallback(() => {
    const map = mapRef.current;
    if (!map) return;
    const finish = () => {
      setPhase("route");
      later(() => !touched.current && actions.current.pickRoute(fastestRouteId, false), 1100);
    };
    if (reduce) {
      routes.forEach((r) => (map.getSource(`route-${r.id}`) as GeoJSONSource).setData(lineGeo(r.coordinates)));
      finish();
      return;
    }
    const progress = routes.map(() => ({ p: 0 }));
    animate(progress, {
      p: 1,
      duration: 1500,
      delay: stagger(220),
      ease: "inOutQuad",
      onUpdate: () => {
        routes.forEach((r, i) =>
          (map.getSource(`route-${r.id}`) as GeoJSONSource | undefined)?.setData(lineGeo(sliceRoute(r, progress[i].p))),
        );
      },
      onComplete: finish,
    });
     
  }, [reduce]);

  useEffect(() => {
    if (!ready) return;
    const el = mapEl.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          io.disconnect();
          drawIn();
        }
      },
      { threshold: 0.35 },
    );
    io.observe(el);
    return () => io.disconnect();
  }, [ready, drawIn]);

  /* Route selection: dim the others, fit, drop milestones */
  function pickRoute(id: string, byUser: boolean) {
    if (id === routeId && phase !== "route" && phase !== "drawing") return;
    if (byUser) {
      touched.current = true;
      clearTimers();
    }
    const map = mapRef.current;
    const r = routes.find((x) => x.id === id);
    if (!map || !r) return;
    routeIdRef.current = id;
    setRouteId(id);
    setPinId(null);
    setPhase("pins");

    routes.forEach((x) => {
      const on = x.id === id;
      map.setPaintProperty(`line-${x.id}`, "line-opacity", on ? 1 : 0.28);
      map.setPaintProperty(`casing-${x.id}`, "line-opacity", on ? 1 : 0.18);
      map.setPaintProperty(`line-${x.id}`, "line-width", on ? 6 : 4);
      map.setPaintProperty(`casing-${x.id}`, "line-width", on ? 11 : 7);
    });
    map.moveLayer(`casing-${id}`);
    map.moveLayer(`line-${id}`);
    map.fitBounds(routeBounds(r), { padding: padding(), duration: reduce ? 0 : 900, essential: false });

    clearStops();
    // The rider "taps" each preset stop onto the road, one after another
    r.pins.forEach((pp, k) =>
      dropTimers.current.push(window.setTimeout(() => addStop(pp), (reduce ? 0 : 700) + k * (reduce ? 0 : 520))),
    );
    if (!byUser) {
      later(() => !touched.current && pickPin(r.pins[1]?.id ?? r.pins[0].id, false), 700 + r.pins.length * 520 + 1400);
    }
  }

  useEffect(() => {
    actions.current.pickRoute = pickRoute;
    actions.current.mapClick = mapClick;
  });

  function clearStops() {
    dropTimers.current.forEach(clearTimeout);
    dropTimers.current = [];
    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];
    setPinHosts([]);
    setLimitHit(false);
  }

  function addStop(p: DemoPin) {
    const map = mapRef.current;
    if (!map) return;
    import("maplibre-gl").then((ml) => {
      if (!reduce) {
        const ring = document.createElement("div");
        ring.className = "cl-tap";
        const tap = new ml.Marker({ element: ring, anchor: "center" }).setLngLat([p.lng, p.lat]).addTo(map);
        window.setTimeout(() => tap.remove(), 700);
      }
      const el = document.createElement("div");
      const marker = new ml.Marker({ element: el, anchor: "bottom", offset: [0, -4] }).setLngLat([p.lng, p.lat]).addTo(map);
      markersRef.current.push(marker);
      setPinHosts((hs) => (hs.some((h) => h.pin.id === p.id) ? hs : [...hs, { pin: p, el }].sort((x, y) => x.pin.frac - y.pin.frac)));
    });
  }

  /** Snap a tap to the nearest point of the chosen road (within 32px) and plant a stop there. */
  function mapClick(x: number, y: number) {
    const map = mapRef.current;
    if (!map) return;
    // Which roads are under the tap? Roads overlap near campus, so the chosen one wins.
    const hits = map
      .queryRenderedFeatures([[x - 8, y - 8], [x + 8, y + 8]], { layers: routes.map((r) => `casing-${r.id}`) })
      .map((f) => f.layer.id.replace("casing-", ""));
    const placing = route && phase === "pins";
    if (!placing || !hits.includes(route.id)) {
      if (hits.length && phase !== "drawing") pickRoute(hits[0], true);
      return;
    }
    let best = -1;
    let bestD = 32;
    route.coordinates.forEach((c, i) => {
      const pt = map.project(c);
      const d = Math.hypot(pt.x - x, pt.y - y);
      if (d < bestD) { bestD = d; best = i; }
    });
    if (best < 0) return;
    touched.current = true;
    clearTimers();
    if (stops.length >= 6) { setLimitHit(true); return; }
    const total = route.cum[route.cum.length - 1];
    if (stops.some((s) => Math.abs(s.frac * total - route.cum[best]) < 900)) return; // too close to another stop
    addStop(stopAt(route, best));
  }

  /* Drop the stones once their portals have rendered */
  useEffect(() => {
    if (!pinHosts.length) return;
    const fresh = pinHosts
      .map((h) => h.el.querySelector<HTMLElement>("[data-stone]:not([data-landed])"))
      .filter(Boolean) as HTMLElement[];
    fresh.forEach((el) => el.setAttribute("data-landed", ""));
    if (reduce || !fresh.length) return;
    animate(fresh, {
      translateY: [-40, 0],
      opacity: [0, 1],
      scale: [0.9, 1],
      duration: 560,
      ease: "outBack(1.4)",
    });
  }, [pinHosts, reduce]);

  function pickPin(id: string, byUser: boolean) {
    if (byUser) {
      touched.current = true;
      clearTimers();
    }
    setPinId(id);
    setPhase("ticket");
  }

  function replay() {
    touched.current = false;
    clearTimers();
    clearStops();
    routeIdRef.current = null;
    setRouteId(null);
    setPinId(null);
    const map = mapRef.current;
    if (!map) return;
    routes.forEach((x) => {
      map.setPaintProperty(`line-${x.id}`, "line-opacity", 1);
      map.setPaintProperty(`casing-${x.id}`, "line-opacity", 1);
      map.setPaintProperty(`line-${x.id}`, "line-width", 5);
      map.setPaintProperty(`casing-${x.id}`, "line-width", 9);
      (map.getSource(`route-${x.id}`) as GeoJSONSource).setData(lineGeo(sliceRoute(x, 0)));
    });
    map.fitBounds(bounds, { padding: padding(), duration: reduce ? 0 : 700 });
    setPhase("drawing");
    later(drawIn, reduce ? 0 : 700);
  }

  return (
    <div className={cn("relative flex flex-col lg:block lg:min-h-[36rem]", className)}>
      {/* MapLibre forces position: relative on its container, so the sizing lives on a wrapper */}
      <div className="h-[58svh] min-h-[22rem] w-full bg-kerb lg:absolute lg:inset-0 lg:h-auto">
        <div
          ref={mapEl}
          role="region"
          aria-label="Map of three roads from Tadepalli to VIT-AP University"
          className="size-full"
        />
      </div>

      {pinHosts.map(({ pin: p, el }) =>
        createPortal(
          <button
            type="button"
            data-stone
            onClick={() => pickPin(p.id, true)}
            aria-label={`Pickup at ${p.place}, ${p.eta}, ₹${p.fare}`}
            aria-pressed={p.id === pinId}
            className="block rounded-t-[2.4rem] outline-offset-2 transition-transform duration-150 ease-out-strong hover:-translate-y-0.5 active:scale-[0.97]"
          >
            <Milestone place={p.place} eta={p.eta} dome={route?.color} active={p.id === pinId} className="max-lg:origin-bottom max-lg:scale-[0.78]" />
          </button>,
          el,
          p.id,
        ),
      )}

      {/* Panel: a plate under the map on phones, floating on the map on desktop */}
      <div
        className={cn(
          "relative z-10 -mt-5 rounded-t-xl border-t-[3px] border-asphalt bg-card text-card-foreground px-4 pt-5 pb-6 shadow-sheet",
          "lg:absolute lg:top-6 lg:right-6 lg:mt-0 lg:w-[23rem] lg:rounded-md lg:border-[3px] lg:p-5 lg:shadow-plate",
        )}
      >
        <div className="flex items-start justify-between gap-3">
          <p className="text-sm leading-snug text-muted-foreground">{d.label}</p>
          <button
            type="button"
            onClick={replay}
            className="sign -m-2 inline-flex min-h-11 shrink-0 items-center gap-1 rounded-md px-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
          >
            <RotateCcw className="size-4" aria-hidden="true" />
            {d.replay}
          </button>
        </div>

        <div aria-live="polite" className="mt-3">
          <AnimatePresence mode="wait" initial={false}>
            {(phase === "drawing" || phase === "route") && (
              <Step key="route" title={d.stepRoute} hint={d.stepRouteHint}>
                <ul className="mt-3 flex flex-col gap-2">
                  {routes.map((r) => (
                    <li key={r.id}>
                      <RouteRow r={r} disabled={phase === "drawing"} onPick={() => pickRoute(r.id, true)} />
                    </li>
                  ))}
                </ul>
              </Step>
            )}

            {phase === "pins" && route && (
              <Step key="pins" title={d.stepPins} hint={d.stepPinsHint}>
                <ChosenRoad r={route} onChange={replay} />
                {limitHit && <p className="mt-2 text-sm font-semibold text-stop">{d.maxStops}</p>}
                <ul className="mt-3 flex flex-col divide-y-2 divide-kerb border-y-2 border-kerb">
                  {stops.map((p) => (
                    <li key={p.id}>
                      <button
                        type="button"
                        onClick={() => pickPin(p.id, true)}
                        className="group flex min-h-12 w-full items-center gap-3 py-2 text-left transition-colors hover:bg-accent"
                      >
                        <span aria-hidden="true" className="h-6 w-4 shrink-0 rounded-t-full border-2 border-asphalt" style={{ background: route.color }} />
                        <span className="min-w-0 flex-1">
                          <span className="sign block truncate text-lg leading-tight">{p.place}</span>
                          {p.road && <span className="block truncate text-sm text-muted-foreground">{p.road}</span>}
                        </span>
                        <span className="sign figures text-lg">{p.eta}</span>
                        <span className="sign figures w-12 text-right text-lg">₹{p.fare}</span>
                        <ArrowRight className="size-4 transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />
                      </button>
                    </li>
                  ))}
                </ul>
              </Step>
            )}

            {phase === "ticket" && route && pin && (
              <Step key={`ticket-${pin.id}`} title={d.stepTicket}>
                <Ticket r={route} p={pin} />
                <div className="mt-4 flex items-center gap-2">
                  <Button asChild className="flex-1">
                    <Link href="/auth?role=passenger">
                      {d.book}
                      <ArrowRight aria-hidden="true" />
                    </Link>
                  </Button>
                  <Button variant="outline" onClick={() => setPhase("pins")} aria-label={d.back}>
                    <ArrowLeft aria-hidden="true" />
                    <span className="hidden sm:inline">{d.back}</span>
                  </Button>
                </div>
              </Step>
            )}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

function routeBounds(r: DemoRoute): [[number, number], [number, number]] {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const [x, y] of r.coordinates) {
    minX = Math.min(minX, x); minY = Math.min(minY, y);
    maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
  }
  return [[minX, minY], [maxX, maxY]];
}

function Step({ title, hint, children }: { title: string; hint?: string; children: React.ReactNode }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -4 }}
      transition={{ duration: 0.2, ease: [0.23, 1, 0.32, 1] }}
    >
      <h2 className="text-[1.75rem]">{title}</h2>
      {hint && <p className="mt-1 text-[0.95rem] text-muted-foreground">{hint}</p>}
      {children}
    </motion.div>
  );
}

function RouteRow({ r, onPick, disabled }: { r: DemoRoute; onPick: () => void; disabled: boolean }) {
  return (
    <button
      type="button"
      onClick={onPick}
      disabled={disabled}
      className="group flex min-h-14 w-full items-center gap-3 rounded-md border-2 border-asphalt bg-card text-card-foreground px-3 py-2 text-left transition-[transform,background-color] duration-150 ease-out-strong hover:-translate-y-0.5 hover:bg-accent active:scale-[0.99] disabled:opacity-60"
    >
      <span aria-hidden="true" className="h-8 w-2.5 shrink-0 rounded-sm border-2 border-asphalt" style={{ background: r.color }} />
      <span className="min-w-0 flex-1">
        <span className="sign block truncate text-lg leading-tight">{r.label}</span>
        <span className="figures block text-sm text-muted-foreground">
          {r.distanceKm} {d.km} · {r.durationMin} {d.min}
        </span>
      </span>
      {r.id === fastestRouteId && (
        <span className="sign rounded-[3px] bg-asphalt px-1.5 py-0.5 text-xs text-stone">{d.fastest}</span>
      )}
    </button>
  );
}

function ChosenRoad({ r, onChange }: { r: DemoRoute; onChange: () => void }) {
  return (
    <div className="mt-3 flex items-center gap-3 rounded-md bg-accent px-3 py-2">
      <span aria-hidden="true" className="h-6 w-2.5 rounded-sm border-2 border-asphalt" style={{ background: r.color }} />
      <span className="sign flex-1 truncate text-base">
        {r.label} · <span className="figures">{r.durationMin} {d.min}</span>
      </span>
      <button type="button" onClick={onChange} className="text-sm underline decoration-2 underline-offset-4 hover:decoration-sign">
        {d.changeRoad}
      </button>
    </div>
  );
}

function Ticket({ r, p }: { r: DemoRoute; p: DemoPin }) {
  const rows = [
    { k: d.leaves, v: clock(DEPARTURE_MIN) },
    { k: `${d.pickup}: ${p.place}`, v: p.eta, strong: true },
    { k: d.arrive, v: r.arrive },
  ];
  return (
    <div className="mt-3">
      <div className="relative rounded-md border-2 border-asphalt bg-sign p-4 text-asphalt">
        {/* ticket notches */}
        <span aria-hidden="true" className="absolute top-[58%] -left-2.5 size-4 rounded-full border-2 border-asphalt bg-card text-card-foreground [clip-path:inset(0_0_0_50%)]" />
        <span aria-hidden="true" className="absolute top-[58%] -right-2.5 size-4 rounded-full border-2 border-asphalt bg-card text-card-foreground [clip-path:inset(0_50%_0_0)]" />
        <dl className="flex flex-col gap-1.5">
          {rows.map((row) => (
            <div key={row.k} className="flex items-baseline justify-between gap-3">
              <dt className={cn("truncate", row.strong ? "sign text-lg" : "text-[0.95rem]")}>{row.k}</dt>
              <dd className={cn("sign figures", row.strong ? "text-2xl" : "text-lg")}>{row.v}</dd>
            </div>
          ))}
        </dl>
        <div className="mt-3 flex items-end justify-between border-t-2 border-dashed border-asphalt/60 pt-3">
          <div className="text-sm leading-snug">
            <span className="sign block text-base">{d.rider}</span>
            <span className="inline-flex items-center gap-1">
              <BadgeCheck className="size-4" aria-hidden="true" /> {d.verified}
            </span>
            <span className="ml-3 inline-flex items-center gap-1">
              <HardHat className="size-4" aria-hidden="true" /> {d.helmet}
            </span>
          </div>
          <div className="text-right">
            <span className="block text-sm">{d.fare}</span>
            <span className="sign figures text-4xl leading-none">₹{p.fare}</span>
          </div>
        </div>
      </div>
      <Lifecycle />
    </div>
  );
}

/** After booking, the trip moves through these states. Shown on an amber flap board. */
function Lifecycle() {
  const [i, setI] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setI((x) => (x + 1) % t.lifecycle.length), 1800);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="mt-3 flex items-center gap-2 rounded-md bg-board p-2">
      <span className="sign shrink-0 pl-1 text-xs text-led/70">Then</span>
      <SplitFlap value={t.lifecycle[i]} className="flex-1 text-lg" />
      <span className="sr-only">Trip states: {t.lifecycle.join(", ")}</span>
    </div>
  );
}
