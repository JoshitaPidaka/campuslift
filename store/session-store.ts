"use client";

import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";

/** Per-browser-session flags (cleared when the tab session ends). */
interface SessionState {
  introPlayed: boolean;
  markIntroPlayed: () => void;
}

export const useSessionStore = create<SessionState>()(
  persist(
    (set) => ({
      introPlayed: false,
      markIntroPlayed: () => set({ introPlayed: true }),
    }),
    { name: "campuslift-session", storage: createJSONStorage(() => sessionStorage) },
  ),
);
