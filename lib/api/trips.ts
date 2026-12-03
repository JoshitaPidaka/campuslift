import { pins } from "@/data/pins";
import { stops } from "@/data/stops";
import { trips } from "@/data/trips";
import { delay } from "./_mock";

export const listTrips = () => delay(trips);
export const getTrip = (id: string) => delay(trips.find((t) => t.id === id) ?? null);
export const listPinsForTrip = (tripId: string) =>
  delay(pins.filter((p) => p.tripId === tripId).sort((a, b) => a.order - b.order));
export const listPopularStops = () => delay(stops.filter((s) => s.popular));
