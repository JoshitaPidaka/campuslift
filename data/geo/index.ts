import raw from "./routes.json";

/**
 * Real road geometry, Tadepalli to campus, precomputed from OSRM (OpenStreetMap data).
 * Pin places were reverse-geocoded with Nominatim. The rider, times and fares are samples.
 */
export type LngLat = [number, number];

export type DemoPin = {
  id: string;
  lng: number;
  lat: number;
  place: string;
  road: string;
  offsetMin: number;
  /** Position along the route, 0 to 1 */
  frac: number;
  /** Clock time for the sample 8:00 departure */
  eta: string;
  fare: number;
};

export type DemoRoute = {
  id: string;
  label: string;
  distanceKm: number;
  durationMin: number;
  color: string;
  coordinates: LngLat[];
  cum: number[];
  pins: DemoPin[];
  arrive: string;
};

const ROUTE_COLORS = ["var(--color-route-1)", "var(--color-route-2)", "var(--color-route-3)"];
/** Hex mirrors of the route tokens for MapLibre paint, which cannot read CSS variables. */
export const ROUTE_HEX = ["#f7c600", "#1b5fd1", "#138a4b"];

export const DEPARTURE_MIN = 8 * 60;

export function clock(totalMin: number) {
  const h = Math.floor(totalMin / 60);
  const m = totalMin % 60;
  return `${((h + 11) % 12) + 1}:${m.toString().padStart(2, "0")}`;
}

/** Cost-share fare: about ₹3 per remaining km, rounded to ₹5, clamped to the ₹10 to ₹50 range. */
export function fareFor(remainingKm: number) {
  return Math.min(50, Math.max(10, Math.round((remainingKm * 3) / 5) * 5));
}

export const origin = raw.from;
export const destination = raw.to;

export const routes: DemoRoute[] = raw.routes.map((r, i) => ({
  id: r.id,
  label: r.label,
  distanceKm: r.distanceKm,
  durationMin: r.durationMin,
  color: ROUTE_COLORS[i],
  coordinates: r.coordinates as LngLat[],
  cum: r.cum,
  arrive: clock(DEPARTURE_MIN + r.durationMin),
  pins: r.pins.map((p, j) => ({
    id: `${r.id}-${j}`,
    lng: p.lng,
    lat: p.lat,
    place: p.place,
    road: p.road,
    offsetMin: p.offsetMin,
    frac: p.frac,
    eta: clock(DEPARTURE_MIN + p.offsetMin),
    fare: fareFor(r.distanceKm * (1 - p.frac)),
  })),
}));

export const fastestRouteId = routes.reduce((a, b) => (b.durationMin < a.durationMin ? b : a)).id;

/** Build a stop the rider placed at coordinate index i of route r. Names it after the closest known place. */
export function stopAt(r: DemoRoute, i: number): DemoPin {
  const [lng, lat] = r.coordinates[i];
  const total = r.cum[r.cum.length - 1];
  const frac = r.cum[i] / total;
  let best = r.pins[0];
  let bestD = Infinity;
  for (const p of r.pins) {
    const d = Math.hypot((p.lng - lng) * 106, (p.lat - lat) * 111); // km, good enough at 16°N
    if (d < bestD) { bestD = d; best = p; }
  }
  const offsetMin = Math.round(r.durationMin * frac);
  return {
    id: `${r.id}-u${i}`,
    lng, lat, frac, offsetMin,
    place: bestD < 0.7 ? best.place : `Near ${best.place}`,
    road: best.road,
    eta: clock(DEPARTURE_MIN + offsetMin),
    fare: fareFor(r.distanceKm * (1 - frac)),
  };
}

/** Bounding box of all routes, for fitting the map. */
export const bounds: [LngLat, LngLat] = (() => {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const r of routes) for (const [x, y] of r.coordinates) {
    minX = Math.min(minX, x); minY = Math.min(minY, y);
    maxX = Math.max(maxX, x); maxY = Math.max(maxY, y);
  }
  return [[minX, minY], [maxX, maxY]];
})();

/** Slice a route to a fraction of its length, interpolating the last point. */
export function sliceRoute(r: DemoRoute, f: number): LngLat[] {
  if (f >= 1) return r.coordinates;
  const target = r.cum[r.cum.length - 1] * Math.max(0, f);
  const out: LngLat[] = [r.coordinates[0]];
  for (let i = 1; i < r.coordinates.length; i++) {
    if (r.cum[i] <= target) { out.push(r.coordinates[i]); continue; }
    const a = r.coordinates[i - 1], b = r.coordinates[i];
    const s = (target - r.cum[i - 1]) / Math.max(1e-6, r.cum[i] - r.cum[i - 1]);
    out.push([a[0] + (b[0] - a[0]) * s, a[1] + (b[1] - a[1]) * s]);
    break;
  }
  if (out.length === 1) out.push(r.coordinates[0]);
  return out;
}
