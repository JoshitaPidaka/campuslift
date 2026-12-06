"use client";

import { create } from "zustand";

/** Display preferences kept on this device only. */
const KEY = "cl.reduceMotion";

function read(): boolean {
  try {
    return localStorage.getItem(KEY) === "1";
  } catch {
    return false;
  }
}

interface UiPrefs {
  reduceMotion: boolean;
  hydrate: () => void;
  setReduceMotion: (v: boolean) => void;
}

export const useUiPrefs = create<UiPrefs>((set) => ({
  reduceMotion: false,
  hydrate() {
    const v = read();
    document.documentElement.classList.toggle("reduce-motion", v);
    set({ reduceMotion: v });
  },
  setReduceMotion(v) {
    try {
      if (v) localStorage.setItem(KEY, "1");
      else localStorage.removeItem(KEY);
    } catch {
      /* private mode: lasts for this tab */
    }
    document.documentElement.classList.toggle("reduce-motion", v);
    set({ reduceMotion: v });
  },
}));
