"use client";

import { create } from "zustand";
import { api, getToken, setToken } from "./api";
import type { Me } from "./types";

interface SessionState {
  me: Me | null;
  status: "idle" | "loading" | "ready" | "signed-out";
  unread: number;
  load: () => Promise<Me | null>;
  setMe: (me: Me) => void;
  setUnread: (n: number | ((n: number) => number)) => void;
  signIn: (token: string, me: Me) => void;
  signOut: () => void;
}

export const useSession = create<SessionState>((set, get) => ({
  me: null,
  status: "idle",
  unread: 0,
  async load() {
    if (!getToken()) {
      set({ status: "signed-out", me: null });
      return null;
    }
    if (get().status === "loading") return get().me;
    set({ status: "loading" });
    try {
      const me = await api<Me>("/me");
      set({ me, status: "ready" });
      return me;
    } catch {
      set({ status: "signed-out", me: null });
      return null;
    }
  },
  setMe: (me) => set({ me }),
  setUnread: (n) => set((s) => ({ unread: typeof n === "function" ? n(s.unread) : n })),
  signIn(token, me) {
    setToken(token);
    set({ me, status: "ready" });
  },
  signOut() {
    setToken(null);
    set({ me: null, status: "signed-out", unread: 0 });
  },
}));
