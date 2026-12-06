"use client";

/**
 * Places for the website: search, naming a spot, and which map to draw.
 *
 * Search and naming normally go through the API, which asks Ola Maps when it has an Ola key and
 * the free OpenStreetMap search otherwise; the maps are free OpenFreeMap maps.
 * When the API chooses Google instead (it then serves a Google Maps browser key at /geo/config),
 * search and naming run on Google in the browser and the maps are Google maps; Google's terms don't
 * allow its places on another company's map, so the two always switch together. If Google refuses
 * the key, everything falls back to the API.
 */
import { create } from "zustand";
import { api } from "./api";
import type { Place } from "./types";

export type MapProvider = "pending" | "google" | "osm";

export const useMapProvider = create<{ provider: MapProvider }>(() => ({ provider: "pending" }));

// The area CampusLift serves: Amaravati, Vijayawada, Guntur, Mangalagiri.
export const HOME = { lat: 16.47, lng: 80.53 };
const BIAS_RADIUS_M = 50_000; // the most Google accepts for a search bias circle

type Kind = "map" | "autocomplete" | "place" | "geocode";
type Config = { key: string; usedUp: Kind[] };

let configP: Promise<Config> | null = null;
let googleP: Promise<typeof google> | null = null;

// When Google refuses a service (say Places is not switched on for the key), or this month's free
// allowance for it is used up, stop asking Google for the rest of the visit.
const refused = { places: false, geocoder: false };
const isRefusal = (e: unknown) => /denied|not authori[sz]ed|permission|api key|billing/i.test(String((e as Error)?.message ?? e));

/** Drop to the free maps for the rest of this page load. */
export function fallBack(reason: string) {
  if (process.env.NODE_ENV !== "production") console.warn("[maps] using OpenStreetMap:", reason);
  useMapProvider.setState({ provider: "osm" });
}

function config() {
  configP ??= api<{ google_maps_key: string; used_up?: Kind[] }>("/geo/config")
    .then((c) => {
      const usedUp = c.used_up ?? [];
      if (usedUp.includes("autocomplete") || usedUp.includes("place")) refused.places = true;
      if (usedUp.includes("geocode")) refused.geocoder = true;
      return { key: c.google_maps_key || "", usedUp };
    })
    .catch(() => ({ key: "", usedUp: [] }));
  return configP;
}
const googleKey = () => config().then((c) => c.key);

/**
 * Count one Google call with the API, which keeps a monthly tally. Once a kind reaches the cap
 * (set below Google's free allowance) the website stops using Google for it, so there is no bill.
 * The count runs alongside the call rather than delaying it.
 */
function meter(kind: Kind) {
  api<{ ok: boolean }>("/geo/use", { body: { kind } })
    .then((r) => {
      if (r.ok) return;
      if (kind === "map") fallBack("this month's free Google map loads are used up");
      else if (kind === "geocode") refused.geocoder = true;
      else refused.places = true;
    })
    .catch(() => {});
}

/** Each Google map drawn is one map load on Google's bill. */
export const countMapLoad = () => meter("map");

/** Decide once per page load which provider to use. */
export function initMaps() {
  if (typeof window === "undefined" || useMapProvider.getState().provider !== "pending") return;
  googleKey().then((key) => {
    if (useMapProvider.getState().provider !== "pending") return;
    if (key) useMapProvider.setState({ provider: "google" });
    else fallBack("no Google Maps key set");
  });
}

/**
 * Google reports a map it won't serve (billing off, an API not enabled, the site not on the key's
 * list) only as a console error, and gm_authFailure doesn't fire for all of them. Watch for those
 * errors so the free map takes over instead of a greyed-out Google one.
 */
function watchMapErrors() {
  const original = console.error;
  console.error = (...args: unknown[]) => {
    const text = String(args[0] ?? "");
    if (text.includes("Google Maps JavaScript API error")) fallBack(text.split("\n")[0]);
    original.apply(console, args);
  };
}

/** Load the Maps JavaScript API once. Rejects when there is no key or the script can't load. */
export function loadGoogle(): Promise<typeof google> {
  googleP ??= googleKey().then(
    (key) =>
      new Promise<typeof google>((resolve, reject) => {
        if (!key) return reject(new Error("no key"));
        if (typeof window.google?.maps?.importLibrary === "function") return resolve(window.google);
        const w = window as unknown as Record<string, unknown>;
        // Google calls this when the key is wrong, restricted elsewhere, or billing is off
        w.gm_authFailure = () => fallBack("Google refused the key");
        watchMapErrors();
        w.__clMapsReady = () => resolve(window.google);
        const s = document.createElement("script");
        s.src =
          "https://maps.googleapis.com/maps/api/js?" +
          new URLSearchParams({ key, v: "weekly", loading: "async", language: "en", region: "IN", callback: "__clMapsReady" });
        s.async = true;
        s.onerror = () => {
          googleP = null;
          reject(new Error("Google Maps did not load"));
        };
        document.head.appendChild(s);
      }),
  );
  return googleP;
}

// ---------- search ----------

/** A search result. Google results get their coordinates only when picked. */
export type PlaceHit = Place & { id: string; source: PlaceSource; resolve?: () => Promise<Place> };
export type PlaceSource = "google" | "ola" | "osm";

let session: google.maps.places.AutocompleteSessionToken | null = null;

async function googleSearch(q: string): Promise<PlaceHit[]> {
  const g = await loadGoogle();
  const { AutocompleteSuggestion, AutocompleteSessionToken } = (await g.maps.importLibrary("places")) as google.maps.PlacesLibrary;
  // One session covers the typing and the pick, which Google bills as a single lookup
  session ??= new AutocompleteSessionToken();
  meter("autocomplete");
  const { suggestions } = await AutocompleteSuggestion.fetchAutocompleteSuggestions({
    input: q,
    sessionToken: session,
    locationBias: { center: HOME, radius: BIAS_RADIUS_M },
    origin: HOME,
    includedRegionCodes: ["in"],
    language: "en",
    region: "in",
  });
  return suggestions.flatMap((s) => {
    const p = s.placePrediction;
    if (!p) return [];
    const label = p.mainText?.text || p.text.text;
    const detail = p.secondaryText?.text || "";
    return [
      {
        id: p.placeId,
        source: "google" as const,
        label,
        detail,
        lat: NaN,
        lng: NaN,
        resolve: async () => {
          const place = p.toPlace();
          meter("place");
          // location and address only: Google's cheapest tier of place details
          await place.fetchFields({ fields: ["location", "formattedAddress"] });
          session = null;
          if (!place.location) throw new Error("This place has no location");
          return {
            label,
            detail: detail || (place.formattedAddress ?? "").replace(/, India$/, ""),
            lat: place.location.lat(),
            lng: place.location.lng(),
          };
        },
      },
    ];
  });
}

/** The API's search: Ola Maps when it is set up, OpenStreetMap otherwise. */
async function serverSearch(q: string, signal?: AbortSignal): Promise<PlaceHit[]> {
  const r = await api<(Place & { source?: PlaceSource })[]>(`/geo/search?q=${encodeURIComponent(q)}`, { signal });
  return r.map((p) => ({ ...p, id: `${p.lat},${p.lng}`, source: p.source ?? "osm" }));
}

/** Search places near the campus area. Google first when it is on, the API's search otherwise. */
export async function searchPlaces(q: string, signal?: AbortSignal): Promise<PlaceHit[]> {
  if ((await mapsReady()) === "google" && !refused.places) {
    try {
      return await googleSearch(q);
    } catch (e) {
      if (isRefusal(e)) refused.places = true;
      if (process.env.NODE_ENV !== "production") console.warn("[maps] Google search failed", e);
    }
  }
  return serverSearch(q, signal);
}

// ---------- naming a spot ----------

type Comp = google.maps.GeocoderAddressComponent;
const comp = (r: google.maps.GeocoderResult, type: string) => r.address_components.find((c: Comp) => c.types.includes(type))?.long_name;
const isNumber = (s: string) => /^[\d\s\-/,.#]+$/.test(s);

const RELATION: Record<string, string> = {
  WITHIN: "Inside",
  BESIDE: "Beside",
  ACROSS_THE_ROAD: "Across the road from",
  DOWN_THE_ROAD: "Down the road from",
  AROUND_THE_CORNER: "Around the corner from",
  BEHIND: "Behind",
  NEAR: "Near",
};

function metres(a: google.maps.LatLngLiteral, b: google.maps.LatLng) {
  const r = 6371000;
  const dLat = ((b.lat() - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng() - a.lng) * Math.PI) / 180;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos((a.lat * Math.PI) / 180) * Math.cos((b.lat() * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * r * Math.asin(Math.sqrt(h));
}

/**
 * Turn Google's reverse lookup into the way people give directions here: the building or
 * landmark you are at, else the road, else "Near <landmark>", then the neighbourhood.
 */
export function describeSpot(
  at: google.maps.LatLngLiteral,
  results: google.maps.GeocoderResult[],
  descriptor?: google.maps.AddressDescriptor | null,
): Place {
  const usable = results.filter((r) => !r.types.includes("plus_code"));
  const first = usable[0];
  const area =
    usable.map((r) => comp(r, "sublocality_level_1") || comp(r, "neighborhood") || comp(r, "sublocality")).find(Boolean) ||
    usable.map((r) => comp(r, "locality")).find(Boolean) ||
    "";
  const town = usable.map((r) => comp(r, "locality")).find(Boolean) || "";

  // A named building or business at the spot (Google lists the most specific results first)
  let named = "";
  for (const r of usable.slice(0, 4)) {
    if (!r.types.some((t) => t === "establishment" || t === "point_of_interest" || t === "premise")) continue;
    const n = r.address_components[0]?.long_name ?? "";
    if (n && !isNumber(n) && metres(at, r.geometry.location) < 120) {
      named = n;
      break;
    }
  }
  const road = usable.map((r) => comp(r, "route")).find((n) => n && !/unnamed road/i.test(n)) || "";

  const lm = descriptor?.landmarks?.[0];
  const lmName = lm?.display_name ?? "";
  const atLandmark = !!lm && (lm.spatial_relationship === "WITHIN" || lm.straight_line_distance_meters <= 40);
  const near = lm && !atLandmark ? `${RELATION[lm.spatial_relationship] ?? "Near"} ${lmName}` : "";

  const head = (atLandmark && lmName) || named || road || near || area || town || "Dropped pin";
  const tail = [area, town].find((x) => x && x !== head && !head.endsWith(x)) ?? "";
  const label = tail ? `${head}, ${tail}` : head;
  const address = (first?.formatted_address ?? "").replace(/^Unnamed Road, /i, "").replace(/, India$/, "");
  const detail = near && head !== near ? near : address;
  return { label, detail, lat: at.lat, lng: at.lng };
}

const spotCache = new Map<string, Place>();

async function googleReverse(lat: number, lng: number): Promise<Place> {
  const g = await loadGoogle();
  const { Geocoder } = (await g.maps.importLibrary("geocoding")) as google.maps.GeocodingLibrary;
  const geocoder = new Geocoder();
  const location = { lat, lng };
  meter("geocode");
  // Landmark hints ("Near Benz Circle") need Google's beta channel, so they are not asked for;
  // describeSpot uses them if the stable version ever includes them.
  const res = await geocoder.geocode({ location, language: "en", region: "in" });
  return describeSpot(location, res.results, res.address_descriptor);
}

/** Name the spot at these coordinates. The coordinates themselves are kept exactly as given. */
export async function reversePlace(lat: number, lng: number): Promise<Place> {
  const key = `${lat.toFixed(5)},${lng.toFixed(5)}`;
  const hit = spotCache.get(key);
  if (hit) return hit;
  let place: Place | null = null;
  if ((await mapsReady()) === "google" && !refused.geocoder) {
    try {
      place = await googleReverse(lat, lng);
    } catch (e) {
      if (isRefusal(e)) refused.geocoder = true;
      if (process.env.NODE_ENV !== "production") console.warn("[maps] Google lookup failed", e);
    }
  }
  place ??= await api<Place>(`/geo/reverse?lat=${lat}&lng=${lng}`);
  place = { ...place, lat, lng };
  spotCache.set(key, place);
  return place;
}

/** Wait until the provider is known, so search and naming don't start on the wrong service. */
export function mapsReady(): Promise<MapProvider> {
  initMaps();
  const now = useMapProvider.getState().provider;
  if (now !== "pending") return Promise.resolve(now);
  return new Promise((resolve) => {
    const off = useMapProvider.subscribe((s) => {
      if (s.provider !== "pending") {
        off();
        resolve(s.provider);
      }
    });
  });
}
