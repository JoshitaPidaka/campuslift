"use client";

import { useEffect, useRef, useState } from "react";
import { countMapLoad, fallBack, HOME, loadGoogle } from "@/lib/client/geo";
import { cn } from "@/lib/utils";
import { paintMarker, type MapMarker, type MapProps, type MapTone } from "./map-shared";

type Styles = google.maps.MapTypeStyle[];

// The same palette as the free map: warm paper by day, navy at night.
const STYLES: Record<MapTone, Styles> = {
  light: [
    { elementType: "geometry", stylers: [{ color: "#f3eee6" }] },
    { elementType: "labels.text.fill", stylers: [{ color: "#5f5a66" }] },
    { elementType: "labels.text.stroke", stylers: [{ color: "#f6f2ec" }] },
    { featureType: "landscape.man_made", elementType: "geometry", stylers: [{ color: "#eee8de" }] },
    { featureType: "poi", elementType: "geometry", stylers: [{ color: "#ebe4d8" }] },
    { featureType: "poi.park", elementType: "geometry", stylers: [{ color: "#e2e7d6" }] },
    { featureType: "poi.business", elementType: "labels.icon", stylers: [{ saturation: -70 }] },
    { featureType: "road", elementType: "geometry", stylers: [{ color: "#ffffff" }] },
    { featureType: "road", elementType: "labels.text.fill", stylers: [{ color: "#8a8490" }] },
    { featureType: "road.arterial", elementType: "geometry", stylers: [{ color: "#fbf8f3" }] },
    { featureType: "road.highway", elementType: "geometry.fill", stylers: [{ color: "#fdf5e8" }] },
    { featureType: "road.highway", elementType: "geometry.stroke", stylers: [{ color: "#d6c7b3" }] },
    { featureType: "transit", elementType: "geometry", stylers: [{ color: "#d9d0c3" }] },
    { featureType: "water", elementType: "geometry", stylers: [{ color: "#c9d6e4" }] },
    { featureType: "administrative", elementType: "geometry.stroke", stylers: [{ color: "#d6ccbf" }] },
  ],
  dark: [
    { elementType: "geometry", stylers: [{ color: "#131a2c" }] },
    { elementType: "labels.text.fill", stylers: [{ color: "#8d96ad" }] },
    { elementType: "labels.text.stroke", stylers: [{ color: "#131a2c" }] },
    { elementType: "labels.icon", stylers: [{ saturation: -60 }, { lightness: -35 }] },
    { featureType: "landscape.man_made", elementType: "geometry", stylers: [{ color: "#161e33" }] },
    { featureType: "poi", elementType: "geometry", stylers: [{ color: "#172036" }] },
    { featureType: "poi.park", elementType: "geometry", stylers: [{ color: "#16213a" }] },
    { featureType: "road", elementType: "geometry", stylers: [{ color: "#222c47" }] },
    { featureType: "road", elementType: "geometry.stroke", stylers: [{ color: "#1a2239" }] },
    { featureType: "road", elementType: "labels.text.fill", stylers: [{ color: "#6f7894" }] },
    { featureType: "road.arterial", elementType: "geometry", stylers: [{ color: "#27314f" }] },
    { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#2f3a5e" }] },
    { featureType: "road.highway", elementType: "geometry.stroke", stylers: [{ color: "#36416a" }] },
    { featureType: "transit", elementType: "geometry", stylers: [{ color: "#283150" }] },
    { featureType: "water", elementType: "geometry", stylers: [{ color: "#0c1221" }] },
    { featureType: "water", elementType: "labels.text.fill", stylers: [{ color: "#4b5878" }] },
    { featureType: "administrative", elementType: "geometry.stroke", stylers: [{ color: "#2a3453" }] },
  ],
};
const ROUTE = { dark: { casing: "#0b1020", active: "#b48fa8", other: "#7389ab" }, light: { casing: "#ffffff", active: "#86577a", other: "#48618a" } };
const BG = { dark: "#131a2c", light: "#f3eee6" };

interface HtmlMarker extends google.maps.OverlayView {
  el: HTMLElement;
  pos: google.maps.LatLngLiteral;
  move(p: google.maps.LatLngLiteral): void;
}

/** A marker drawn with our own HTML, so the pins look the same as on the free map. */
function htmlMarkerClass(g: typeof google) {
  return class extends g.maps.OverlayView implements HtmlMarker {
    constructor(
      public el: HTMLElement,
      public pos: google.maps.LatLngLiteral,
    ) {
      super();
      el.classList.add("cl-gm-marker");
      g.maps.OverlayView.preventMapHitsAndGesturesFrom(el);
    }
    onAdd() {
      this.getPanes()?.overlayMouseTarget.appendChild(this.el);
    }
    draw() {
      const p = this.getProjection()?.fromLatLngToDivPixel(this.pos);
      if (p) {
        this.el.style.left = `${p.x}px`;
        this.el.style.top = `${p.y}px`;
      }
    }
    onRemove() {
      this.el.remove();
    }
    move(p: google.maps.LatLngLiteral) {
      this.pos = p;
      this.draw();
    }
  };
}

type Line = { casing: google.maps.Polyline; line: google.maps.Polyline };

export function GoogleCanvas({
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
}: MapProps & { tone: MapTone }) {
  const el = useRef<HTMLDivElement>(null);
  const mapRef = useRef<google.maps.Map | null>(null);
  const gRef = useRef<typeof google | null>(null);
  const Marker = useRef<ReturnType<typeof htmlMarkerClass> | null>(null);
  const markerRefs = useRef(new Map<string, { m: HtmlMarker; anim?: number }>());
  const lines = useRef(new Map<string, Line>());
  const handlers = useRef({ onRouteClick, onMarkerClick, onMapClick });
  const [ready, setReady] = useState(false);
  const drawAnim = useRef<number | undefined>(undefined);
  const lastActive = useRef<string | null>(null);

  useEffect(() => {
    handlers.current = { onRouteClick, onMarkerClick, onMapClick };
  });

  // Create the map once
  useEffect(() => {
    let cancelled = false;
    const markersNow = markerRefs.current;
    const linesNow = lines.current;
    loadGoogle()
      .then(async (g) => {
        const { Map } = (await g.maps.importLibrary("maps")) as google.maps.MapsLibrary;
        if (cancelled || !el.current) return;
        gRef.current = g;
        Marker.current = htmlMarkerClass(g);
        countMapLoad();
        const map = new Map(el.current, {
          center: HOME,
          zoom: 11,
          styles: STYLES[tone],
          backgroundColor: BG[tone],
          disableDefaultUI: true,
          zoomControl: true,
          zoomControlOptions: { position: g.maps.ControlPosition.RIGHT_TOP },
          clickableIcons: false,
          gestureHandling: "greedy",
          keyboardShortcuts: true,
          isFractionalZoomEnabled: false,
        });
        map.addListener("click", (e: google.maps.MapMouseEvent) => {
          if (e.latLng) handlers.current.onMapClick?.({ lat: e.latLng.lat(), lng: e.latLng.lng() });
        });
        mapRef.current = map;
        g.maps.event.addListenerOnce(map, "tilesloaded", () => !cancelled && setReady(true));
        // Some browsers never report tiles as loaded when the map starts hidden
        setTimeout(() => !cancelled && setReady(true), 2500);
        // Google draws its own error panel into a map it won't serve; use the free map instead
        const check = setInterval(() => {
          if (cancelled) return clearInterval(check);
          if (el.current?.querySelector(".gm-err-container")) {
            clearInterval(check);
            fallBack("Google could not show the map");
          }
        }, 1000);
        setTimeout(() => clearInterval(check), 15000);
      })
      .catch((e) => {
        if (!cancelled) fallBack(String(e?.message ?? e));
      });
    return () => {
      cancelled = true;
      markersNow.forEach((r) => {
        if (r.anim) cancelAnimationFrame(r.anim);
        r.m.setMap(null);
      });
      markersNow.clear();
      linesNow.forEach((l) => {
        l.casing.setMap(null);
        l.line.setMap(null);
      });
      linesNow.clear();
      if (mapRef.current && gRef.current) gRef.current.maps.event.clearInstanceListeners(mapRef.current);
      mapRef.current = null;
    };
  }, [tone]);

  useEffect(() => {
    mapRef.current?.setOptions({ draggableCursor: cursor === "crosshair" ? "crosshair" : null });
  }, [cursor, ready]);

  // Routes: the active one on top, drawn in along its length when it changes
  useEffect(() => {
    const map = mapRef.current;
    const g = gRef.current;
    if (!ready || !map || !g) return;
    const path = (coords: [number, number][]) => coords.map(([lng, lat]) => ({ lat, lng }));
    const seen = new Set<string>();
    for (const r of routes) {
      seen.add(r.id);
      const on = !!r.active;
      let l = lines.current.get(r.id);
      if (!l) {
        const make = () => new g.maps.Polyline({ map, clickable: true, geodesic: false });
        l = { casing: make(), line: make() };
        for (const p of [l.casing, l.line]) {
          p.addListener("click", (e: google.maps.PolyMouseEvent) => {
            if (handlers.current.onRouteClick) handlers.current.onRouteClick(r.id);
            else if (e.latLng) handlers.current.onMapClick?.({ lat: e.latLng.lat(), lng: e.latLng.lng() });
          });
        }
        lines.current.set(r.id, l);
      }
      l.casing.setOptions({
        path: path(r.coords),
        strokeColor: ROUTE[tone].casing,
        strokeOpacity: on ? 0.9 : 0.6,
        strokeWeight: on ? 10 : 7,
        zIndex: on ? 3 : 1,
      });
      l.line.setOptions({
        path: path(r.coords),
        strokeColor: on ? ROUTE[tone].active : ROUTE[tone].other,
        strokeOpacity: on ? 1 : 0.55,
        strokeWeight: on ? 5.5 : 4,
        zIndex: on ? 4 : 2,
      });
    }
    for (const [id, l] of lines.current) {
      if (!seen.has(id)) {
        l.casing.setMap(null);
        l.line.setMap(null);
        lines.current.delete(id);
      }
    }
    const active = routes.find((r) => r.active);
    if (drawAnim.current) cancelAnimationFrame(drawAnim.current);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!active || active.id === lastActive.current || reduce) {
      lastActive.current = active?.id ?? null;
      return;
    }
    lastActive.current = active.id;
    const full = path(active.coords);
    const l = lines.current.get(active.id)!;
    const t0 = performance.now();
    const step = (now: number) => {
      const p = Math.min(1, (now - t0) / 900);
      const e = 1 - Math.pow(1 - p, 3);
      const part = full.slice(0, Math.max(2, Math.ceil(full.length * e)));
      l.casing.setPath(part);
      l.line.setPath(part);
      if (p < 1) drawAnim.current = requestAnimationFrame(step);
    };
    drawAnim.current = requestAnimationFrame(step);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [routes, ready]);

  // Markers: keyed diff; the live marker glides to each new position
  useEffect(() => {
    const map = mapRef.current;
    const M = Marker.current;
    if (!ready || !map || !M) return;
    const refs = markerRefs.current;
    const seen = new Set<string>();
    for (const m of markers) {
      seen.add(m.id);
      const existing = refs.get(m.id);
      if (existing) {
        paintMarker(existing.m.el, m);
        const from = existing.m.pos;
        if (m.kind === "live" && (from.lng !== m.lng || from.lat !== m.lat)) {
          if (existing.anim) cancelAnimationFrame(existing.anim);
          const t0 = performance.now();
          const glide = (now: number) => {
            const p = Math.min(1, (now - t0) / 1200);
            existing.m.move({ lat: from.lat + (m.lat - from.lat) * p, lng: from.lng + (m.lng - from.lng) * p });
            if (p < 1) existing.anim = requestAnimationFrame(glide);
          };
          existing.anim = requestAnimationFrame(glide);
        } else {
          existing.m.move({ lat: m.lat, lng: m.lng });
        }
        continue;
      }
      const node = markerButton(m);
      node.addEventListener("click", (e) => {
        e.stopPropagation();
        handlers.current.onMarkerClick?.(m.id);
      });
      const marker = new M(node, { lat: m.lat, lng: m.lng });
      marker.setMap(map);
      refs.set(m.id, { m: marker });
    }
    for (const [id, r] of refs) {
      if (!seen.has(id)) {
        if (r.anim) cancelAnimationFrame(r.anim);
        r.m.setMap(null);
        refs.delete(id);
      }
    }
  }, [markers, ready]);

  // Frame the content when asked
  useEffect(() => {
    const map = mapRef.current;
    const g = gRef.current;
    if (!ready || !map || !g || fitKey === undefined) return;
    const pts = [...routes.flatMap((r) => r.coords.map(([lng, lat]) => ({ lat, lng }))), ...markers.map((m) => ({ lat: m.lat, lng: m.lng }))];
    if (!pts.length) return;
    if (pts.length === 1) {
      map.panTo(pts[0]);
      map.setZoom(15);
      return;
    }
    const b = new g.maps.LatLngBounds();
    pts.forEach((p) => b.extend(p));
    map.fitBounds(b, padding);
    g.maps.event.addListenerOnce(map, "idle", () => {
      if ((map.getZoom() ?? 0) > 15) map.setZoom(15);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [fitKey, ready]);

  return (
    <div className={cn("relative overflow-hidden bg-navy-2", className)}>
      <div ref={el} className="cl-gmap absolute inset-0 h-full w-full" data-map-ready={ready ? "1" : "0"} data-map="google" data-lenis-prevent />
      {!ready && <div className="pointer-events-none absolute inset-0 animate-pulse bg-navy-2" aria-hidden />}
    </div>
  );
}

function markerButton(m: MapMarker) {
  const el = document.createElement("button");
  el.type = "button";
  el.className = "cl-marker";
  paintMarker(el, m);
  return el;
}
