"use client";

import { create } from "zustand";
import { api, apiUrl, getToken, setToken } from "./api";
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

// One request for /me at a time: every caller that asks while it is in flight gets the same answer,
// so a second caller never mistakes "still loading" for "signed out".
let inflight: Promise<Me | null> | null = null;

export const useSession = create<SessionState>((set) => ({
  me: null,
  status: "idle",
  unread: 0,
  load() {
    if (!getToken()) {
      set({ status: "signed-out", me: null });
      return Promise.resolve(null);
    }
    if (inflight) return inflight;
    set({ status: "loading" });
    inflight = api<Me>("/me")
      .then((me) => {
        set({ me, status: "ready" });
        return me;
      })
      .catch(() => {
        set({ status: "signed-out", me: null });
        return null;
      })
      .finally(() => {
        inflight = null;
      });
    return inflight;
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

/**
 * Log out everywhere this browser is concerned: end the session on the server, forget the token and
 * load the login page fresh, so no screen of the app keeps polling with a token that is gone.
 */
export async function logOut(to = "/auth?mode=login") {
  const token = getToken();
  if (token) {
    await fetch(apiUrl("/auth/logout"), { method: "POST", headers: { Authorization: `Bearer ${token}` } }).catch(() => {});
  }
  setToken(null);
  window.location.replace(to);
}
