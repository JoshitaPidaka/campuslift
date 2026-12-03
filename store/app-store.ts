"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { Booking, Pin, Role, Trip, User } from "@/types";

export type RidePhase = "idle" | "booked" | "live" | "at_pin" | "riding" | "arrived" | "rated";

interface DraftTrip {
  step: number;
  from?: Trip["from"];
  to?: Trip["to"];
  departureAt?: string;
  repeatDays?: Trip["repeatDays"];
  route?: Trip["route"];
  pins?: Omit<Pin, "tripId">[];
  fare?: number;
}

interface AppState {
  user: User | null;
  role: Role | null;
  draftTrip: DraftTrip;
  currentBooking: Booking | null;
  ridePhase: RidePhase;

  setUser: (user: User | null) => void;
  updateUser: (patch: Partial<User>) => void;
  setRole: (role: Role) => void;
  updateDraftTrip: (patch: Partial<DraftTrip>) => void;
  resetDraftTrip: () => void;
  setCurrentBooking: (b: Booking | null) => void;
  setRidePhase: (p: RidePhase) => void;
  signOut: () => void;
}

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      user: null,
      role: null,
      draftTrip: { step: 0 },
      currentBooking: null,
      ridePhase: "idle",

      setUser: (user) => set({ user }),
      updateUser: (patch) => set((s) => (s.user ? { user: { ...s.user, ...patch } } : s)),
      setRole: (role) => set({ role }),
      updateDraftTrip: (patch) => set((s) => ({ draftTrip: { ...s.draftTrip, ...patch } })),
      resetDraftTrip: () => set({ draftTrip: { step: 0 } }),
      setCurrentBooking: (currentBooking) => set({ currentBooking }),
      setRidePhase: (ridePhase) => set({ ridePhase }),
      signOut: () => set({ user: null, role: null, currentBooking: null, ridePhase: "idle", draftTrip: { step: 0 } }),
    }),
    {
      name: "campuslift-app",
      storage: createJSONStorage(() => localStorage),
      version: 1,
    },
  ),
);
