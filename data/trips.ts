import type { Trip } from "@/types";

export const trips: Trip[] = [
  {
    id: "t_morning_1",
    driverId: "u_aarav",
    from: { label: "PG lane", location: { lat: 16.5061, lng: 80.5134 } },
    to: { label: "Campus main gate", location: { lat: 16.4963, lng: 80.4995 } },
    route: {
      id: "r_fastest",
      label: "Fastest",
      distanceKm: 3.4,
      durationMin: 11,
      polyline: [
        { lat: 16.5061, lng: 80.5134 },
        { lat: 16.5012, lng: 80.5071 },
        { lat: 16.4985, lng: 80.5032 },
        { lat: 16.4963, lng: 80.4995 },
      ],
    },
    departureAt: "2026-12-04T08:15:00.000+05:30",
    repeatDays: ["mon", "tue", "wed", "thu", "fri"],
    fare: 25,
    seats: 1,
    seatsBooked: 0,
    status: "open",
  },
];
