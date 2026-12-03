import type { Stop } from "@/types";

/** Popular pickup stops around a sample campus (placeholder coordinates). */
export const stops: Stop[] = [
  { id: "stop_main_gate", name: "Main gate", location: { lat: 16.4963, lng: 80.4995 }, popular: true },
  { id: "stop_sbi_atm", name: "SBI ATM", location: { lat: 16.5012, lng: 80.5071 }, popular: true },
  { id: "stop_library", name: "Central library", location: { lat: 16.4948, lng: 80.5009 }, popular: true },
  { id: "stop_pg_lane", name: "PG lane junction", location: { lat: 16.5061, lng: 80.5134 }, popular: true },
  { id: "stop_bus_stand", name: "Bus stand", location: { lat: 16.5153, lng: 80.5208 }, popular: false },
];
