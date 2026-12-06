import type { LngLat } from "@/lib/client/types";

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

export interface MapProps {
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

export type MapTone = "dark" | "light";

/** Draw a marker's look into its element; both map providers share it. */
export function paintMarker(el: HTMLElement, m: MapMarker) {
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
