"use client";

import type { GeoJSONSource, Map as MLMap, Marker } from "maplibre-gl";
import { useTheme } from "next-themes";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/utils";
import type { LngLat } from "@/lib/client/types";

const STYLE_URL = { dark: "https://tiles.openfreemap.org/styles/dark", light: "https://tiles.openfreemap.org/styles/positron" };
const CENTER: LngLat = [80.53, 16.47]; // between Vijayawada, Mangalagiri and the campus

export type MarkerKind = "origin" | "destination" | "pin" | "pin-active" | "pin-off" | "live" | "me" | "request";

export interface MapMarker {
  id: string;
  lat: number;
  lng: number;
  kind: MarkerKind;
  label?: string;
  index?: number;
}

export interface MapRoute {
  id: string;
  coords: LngLat[];
  active?: boolean;
}

interface Props {
  routes?: MapRoute[];
  markers?: MapMarker[];
  /** Change this string to re-frame the map around the current routes and markers */
  fitKey?: string;
  onRouteClick?: (id: string) => void;
  onMarkerClick?: (id: string) => void;
  onMapClick?: (p: { lat: number; lng: number }) => void;
  className?: string;
  padding?: number | { top: number; bottom: number; left: number; right: number };
  cursor?: "crosshair" | "default";
}

type Tone = "dark" | "light";

/** Recolour the neutral basemaps into the CampusLift palette: navy at night, warm paper by day. */
const TINT_LIGHT: Record<string, Record<string, string>> = {
  background: { "background-color": "#f3eee6" },
  water: { "fill-color": "#c9d6e4" },
  waterway: { "line-color": "#c9d6e4" },
  landuse_residential: { "fill-color": "#eee8de" },
  landcover_wood: { "fill-color": "#e2e7d6" },
  landuse_park: { "fill-color": "#e2e7d6" },
  park: { "fill-color": "#e2e7d6" },
  building: { "fill-color": "#e7e0d5", "fill-outline-color": "#dcd3c6" },
  highway_path: { "line-color": "#ffffff" },
  highway_minor: { "line-color": "#ffffff" },
  highway_major_casing: { "line-color": "#ddd2c3" },
  highway_major_inner: { "line-color": "#ffffff" },
  highway_major_subtle: { "line-color": "#fbf8f3" },
  highway_motorway_casing: { "line-color": "#d6c7b3" },
  highway_motorway_inner: { "line-color": "#fdf5e8" },
  highway_motorway_subtle: { "line-color": "#f4ede2" },
  railway: { "line-color": "#d9d0c3" },
  railway_minor: { "line-color": "#d9d0c3" },
  railway_transit: { "line-color": "#d9d0c3" },
  boundary_state: { "line-color": "#d6ccbf" },
};
const LABEL = { dark: { road: "#6f7894", place: "#8d96ad", halo: "#131a2c" }, light: { road: "#8a8490", place: "#5f5a66", halo: "#f6f2ec" } };
const ROUTE = { dark: { casing: "#0b1020", active: "#b48fa8", other: "#7389ab" }, light: { casing: "#ffffff", active: "#86577a", other: "#48618a" } };

const TINT_DARK: Record<string, Record<string, string>> = {
  background: { "background-color": "#131a2c" },
  water: { "fill-color": "#0c1221" },
  waterway: { "line-color": "#0c1221" },
  landuse_residential: { "fill-color": "#161e33" },
  landcover_wood: { "fill-color": "#16213a" },
  landuse_park: { "fill-color": "#16213a" },
  building: { "fill-color": "#1a2239", "fill-outline-color": "#222b45" },
  highway_path: { "line-color": "#1d2640" },
  highway_minor: { "line-color": "#222c47" },
  highway_major_casing: { "line-color": "#2c365a" },
  highway_major_inner: { "line-color": "#27314f" },
  highway_major_subtle: { "line-color": "#27314f" },
  highway_motorway_casing: { "line-color": "#36416a" },
  highway_motorway_inner: { "line-color": "#2f3a5e" },
  highway_motorway_subtle: { "line-color": "#2a3453" },
  railway: { "line-color": "#283150" },
  railway_minor: { "line-color": "#283150" },
  railway_transit: { "line-color": "#283150" },
  boundary_state: { "line-color": "#2a3453" },
};

function tint(map: MLMap, tone: Tone) {
  const table = tone === "light" ? TINT_LIGHT : TINT_DARK;
  for (const layer of map.getStyle().layers ?? []) {
    const paint = table[layer.id];
    if (paint) for (const [k, v] of Object.entries(paint)) map.setPaintProperty(layer.id, k as "fill-color", v);
    if (layer.type === "symbol") {
      try {
        map.setPaintProperty(layer.id, "text-color", layer.id.startsWith("highway") ? LABEL[tone].road : LABEL[tone].place);
        map.setPaintProperty(layer.id, "text-halo-color", LABEL[tone].halo);
      } catch {
        /* layer without text */
      }
    }
  }
}

function markerEl(m: MapMarker) {
  const el = document.createElement("button");
  el.type = "button";
  el.className = "cl-marker";
  el.setAttribute("aria-label", m.label ?? m.kind);
  return el;
}

function paintMarker(el: HTMLElement, m: MapMarker) {
  el.dataset.kind = m.kind;
  el.setAttribute("aria-label", m.label ?? m.kind);
  el.innerHTML =
    m.kind === "pin" || m.kind === "pin-active"
      ? `<span>${(m.index ?? 0) + 1}</span>`
      : m.kind === "live"
        ? `<span class="cl-live-dot"></span>`
        : m.kind === "origin"
          ? `<span class="cl-ring"></span>`
          : m.kind === "destination"
            ? `<span class="cl-flag"></span>`
            : `<span></span>`;
}

const fc = (routes: MapRoute[]) => ({
  type: "FeatureCollection" as const,
  features: routes.map((r) => ({
    type: "Feature" as const,
    properties: { id: r.id, active: r.active ? 1 : 0 },
    geometry: { type: "LineString" as const, coordinates: r.coords },
  })),
});

/** The map follows the theme; switching theme draws a fresh map in the other palette. */
export function MapView(props: Props) {
  const { resolvedTheme } = useTheme();
  const tone: Tone = resolvedTheme === "light" ? "light" : "dark";
  return <MapCanvas key={tone} tone={tone} {...props} />;
}

function MapCanvas({
  tone,
  routes = [],
  markers = [],
  fitKey,
  onRouteClick,
  onMarkerClick,
  onMapClick,
  className,
  padding = 56,
  cursor = "default",
}: Props & { tone: Tone }) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<MLMap | null>(null);
  const markerRefs = useRef(new Map<string, { marker: Marker; el: HTMLElement; anim?: number }>());
  const handlers = useRef({ onRouteClick, onMarkerClick, onMapClick });
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const drawAnim = useRef<number | undefined>(undefined);
  const lastActive = useRef<string | null>(null);

  useEffect(() => {
    handlers.current = { onRouteClick, onMarkerClick, onMapClick };
  });

  // Create the map once
  useEffect(() => {
    let cancelled = false;
    let map: MLMap | null = null;
    import("maplibre-gl").then((ml) => {
      if (cancelled || !el.current) return;
      ml.setWorkerUrl(new URL("/vendor/maplibre-gl-worker.mjs", window.location.origin).href);
      map = new ml.Map({
        container: el.current,
        style: STYLE_URL[tone],
        center: CENTER,
        zoom: 10.6,
        attributionControl: { compact: true },
        dragRotate: false,
        pitchWithRotate: false,
        fadeDuration: 150,
      });
      map.touchZoomRotate.disableRotation();
      map.addControl(new ml.NavigationControl({ showCompass: false }), "top-right");
      map.on("error", (e) => {
        const msg = String(e.error?.message ?? "");
        if (process.env.NODE_ENV !== "production") console.warn("[map]", msg);
        if (!map?.isStyleLoaded() && msg.includes("style")) setFailed(true);
      });
      map.on("load", () => {
        if (!map) return;
        tint(map, tone);
        map.addSource("routes", { type: "geojson", data: fc([]), lineMetrics: true });
        map.addLayer({
          id: "route-casing",
          type: "line",
          source: "routes",
          layout: { "line-cap": "round", "line-join": "round", "line-sort-key": ["get", "active"] },
          paint: {
            "line-color": ROUTE[tone].casing,
            "line-width": ["case", ["==", ["get", "active"], 1], 10, 7],
            "line-opacity": ["case", ["==", ["get", "active"], 1], 0.9, 0.6],
          },
        });
        map.addLayer({
          id: "route-line",
          type: "line",
          source: "routes",
          layout: { "line-cap": "round", "line-join": "round", "line-sort-key": ["get", "active"] },
          paint: {
            "line-color": ["case", ["==", ["get", "active"], 1], ROUTE[tone].active, ROUTE[tone].other],
            "line-width": ["case", ["==", ["get", "active"], 1], 5.5, 4],
            "line-opacity": ["case", ["==", ["get", "active"], 1], 1, 0.55],
          },
        });
        map.on("click", "route-line", (e) => {
          const id = e.features?.[0]?.properties?.id;
          if (id && handlers.current.onRouteClick) {
            e.preventDefault();
            handlers.current.onRouteClick(String(id));
          }
        });
        map.on("mouseenter", "route-line", () => {
          if (handlers.current.onRouteClick && map) map.getCanvas().style.cursor = "pointer";
        });
        map.on("mouseleave", "route-line", () => {
          if (map) map.getCanvas().style.cursor = "";
        });
        map.on("click", (e) => {
          if (e.defaultPrevented) return;
          handlers.current.onMapClick?.({ lat: e.lngLat.lat, lng: e.lngLat.lng });
        });
        mapRef.current = map;
        setReady(true);
      });
    });
    const refs = markerRefs.current;
    return () => {
      cancelled = true;
      refs.forEach((r) => {
        if (r.anim) cancelAnimationFrame(r.anim);
        r.marker.remove();
      });
      refs.clear();
      map?.remove();
      mapRef.current = null;
    };
  }, [tone]);

  useEffect(() => {
    const map = mapRef.current;
    if (map) map.getCanvas().style.cursor = cursor === "crosshair" ? "crosshair" : "";
  }, [cursor, ready]);

  // Routes: draw the newly active route in along its length
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    const src = map.getSource("routes") as GeoJSONSource | undefined;
    if (!src) return;
    const active = routes.find((r) => r.active);
    if (drawAnim.current) cancelAnimationFrame(drawAnim.current);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!active || active.id === lastActive.current || reduce) {
      lastActive.current = active?.id ?? null;
      src.setData(fc(routes));
      return;
    }
    lastActive.current = active.id;
    const t0 = performance.now();
    const dur = 900;
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / dur);
      const e = 1 - Math.pow(1 - p, 3);
      const n = Math.max(2, Math.ceil(active.coords.length * e));
      src.setData(fc(routes.map((r) => (r.id === active.id ? { ...r, coords: r.coords.slice(0, n) } : r))));
      if (p < 1) drawAnim.current = requestAnimationFrame(step);
    };
    drawAnim.current = requestAnimationFrame(step);
  }, [routes, ready]);

  // Markers: keyed diff; the live marker glides to each new position
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map) return;
    let cancelled = false;
    import("maplibre-gl").then((ml) => {
      if (cancelled) return;
      const refs = markerRefs.current;
      const seen = new Set<string>();
      for (const m of markers) {
        seen.add(m.id);
        const existing = refs.get(m.id);
        if (existing) {
          paintMarker(existing.el, m);
          const from = existing.marker.getLngLat();
          if (m.kind === "live" && (from.lng !== m.lng || from.lat !== m.lat)) {
            if (existing.anim) cancelAnimationFrame(existing.anim);
            const t0 = performance.now();
            const glide = (now: number) => {
              const p = Math.min(1, (now - t0) / 1200);
              existing.marker.setLngLat([from.lng + (m.lng - from.lng) * p, from.lat + (m.lat - from.lat) * p]);
              if (p < 1) existing.anim = requestAnimationFrame(glide);
            };
            existing.anim = requestAnimationFrame(glide);
          } else {
            existing.marker.setLngLat([m.lng, m.lat]);
          }
          continue;
        }
        const node = markerEl(m);
        paintMarker(node, m);
        node.addEventListener("click", (e) => {
          e.stopPropagation();
          handlers.current.onMarkerClick?.(m.id);
        });
        const marker = new ml.Marker({ element: node, anchor: "center" }).setLngLat([m.lng, m.lat]).addTo(map);
        refs.set(m.id, { marker, el: node });
      }
      for (const [id, r] of refs) {
        if (!seen.has(id)) {
          if (r.anim) cancelAnimationFrame(r.anim);
          r.marker.remove();
          refs.delete(id);
        }
      }
    });
    return () => {
      cancelled = true;
    };
  }, [markers, ready]);

  // Frame the content when asked
  useEffect(() => {
    const map = mapRef.current;
    if (!ready || !map || fitKey === undefined) return;
    const pts: LngLat[] = [...routes.flatMap((r) => r.coords), ...markers.map((m) => [m.lng, m.lat] as LngLat)];
    if (!pts.length) return;
    if (pts.length === 1) {
      map.easeTo({ center: pts[0], zoom: 14, duration: 700 });
      return;
    }
    let [w, s, e, n] = [Infinity, Infinity, -Infinity, -Infinity];
    for (const [x, y] of pts) {
      w = Math.min(w, x);
      e = Math.max(e, x);
      s = Math.min(s, y);
      n = Math.max(n, y);
    }
    map.fitBounds(
      [
        [w, s],
        [e, n],
      ],
      { padding, duration: 800, maxZoom: 15 },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey, ready]);

  return (
    <div className={cn("relative overflow-hidden bg-navy-2", className)}>
      <div ref={el} className="absolute inset-0 h-full w-full" data-map-ready={ready ? "1" : "0"} data-lenis-prevent />
      {!ready && !failed && <div className="absolute inset-0 animate-pulse bg-navy-2" aria-hidden />}
      {failed && (
        <div className="absolute inset-0 grid place-items-center p-6 text-center text-sm text-porcelain/60">
          The map could not load. Routes and times below still work.
        </div>
      )}
    </div>
  );
}
