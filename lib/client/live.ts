"use client";

import { useEffect } from "react";
import { api, getToken, wsUrl } from "./api";
import type { AppNotification, BookingStatus, LiveLocation } from "./types";

export type LiveMessage =
  | { type: "notification"; notification: AppNotification }
  | { type: "booking"; booking_id: string; status: BookingStatus }
  | LiveLocation
  | { type: "pong" };

type Listener = (m: LiveMessage) => void;
const listeners = new Set<Listener>();
let wanted = false;
const emit = (m: LiveMessage) => listeners.forEach((l) => l(m));

/**
 * Two transports with the same messages. "ws": one WebSocket (a long-running API server).
 * "poll": ask /api/live/updates every few seconds (Vercel functions can't hold sockets).
 */
const MODE: "ws" | "poll" = process.env.NEXT_PUBLIC_LIVE === "poll" ? "poll" : "ws";

// ---------- WebSocket ----------

let socket: WebSocket | null = null;
let retry = 0;
let timer: number | undefined;

function openSocket() {
  const token = getToken();
  if (!wanted || !token || socket) return;
  const ws = new WebSocket(wsUrl(token));
  socket = ws;
  ws.onopen = () => {
    retry = 0;
  };
  ws.onmessage = (e) => {
    try {
      emit(JSON.parse(e.data) as LiveMessage);
    } catch {
      /* ignore malformed frames */
    }
  };
  ws.onclose = (e) => {
    socket = null;
    if (!wanted || e.code === 4401) return;
    // Reconnect with backoff: 1s, 2s, 4s ... up to 20s
    timer = window.setTimeout(openSocket, Math.min(20000, 1000 * 2 ** retry++));
  };
}

// ---------- polling ----------

type Updates = {
  now: string;
  notifications: Omit<AppNotification, "read">[];
  bookings: { booking_id: string; status: BookingStatus; at: string }[];
  locations: (LiveLocation & { at?: string })[];
};

const FAST_MS = 3000; // a ride screen is open
const SLOW_MS = 12000; // anywhere else in the app
let cursor: string | null = null;
let inflight = false;
let fast = 0;
const seen = new Set<string>();

function once(key: string) {
  if (seen.has(key)) return false;
  seen.add(key);
  if (seen.size > 400) seen.delete(seen.values().next().value as string);
  return true;
}

function schedule(ms = fast > 0 ? FAST_MS : SLOW_MS) {
  window.clearTimeout(timer);
  if (wanted) timer = window.setTimeout(poll, ms);
}

async function poll() {
  if (!wanted || inflight || !getToken()) return;
  if (document.hidden) return schedule();
  inflight = true;
  try {
    const u = await api<Updates>(`/live/updates${cursor ? `?since=${encodeURIComponent(cursor)}` : ""}`);
    cursor = u.now;
    for (const n of u.notifications) if (once(`n:${n.id}`)) emit({ type: "notification", notification: { ...n, read: false } });
    for (const b of u.bookings) if (once(`b:${b.booking_id}:${b.status}:${b.at}`)) emit({ type: "booking", booking_id: b.booking_id, status: b.status });
    for (const l of u.locations) if (once(`l:${l.booking_id}:${l.at}`)) emit(l);
  } catch {
    /* offline or a hiccup: the next round tries again */
  } finally {
    inflight = false;
  }
  schedule();
}

const onVisible = () => {
  if (!document.hidden) schedule(0);
};

let lastSent = 0;

// ---------- public ----------

export function connectLive() {
  wanted = true;
  if (MODE === "ws") openSocket();
  else {
    document.addEventListener("visibilitychange", onVisible);
    schedule(0);
  }
  return () => {
    wanted = false;
    window.clearTimeout(timer);
    socket?.close();
    socket = null;
    document.removeEventListener("visibilitychange", onVisible);
  };
}

export function sendLive(m: { type: "location"; booking_id: string; lat: number; lng: number }) {
  if (MODE === "ws") {
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(m));
    return;
  }
  const t = Date.now();
  if (t - lastSent < FAST_MS) return;
  lastSent = t;
  api("/live/location", { body: { booking_id: m.booking_id, lat: m.lat, lng: m.lng } }).catch(() => {});
}

export function useLive(listener: Listener, deps: unknown[] = []) {
  useEffect(() => {
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

/** While `on` (a ride screen with something happening), poll every 3 seconds instead of every 12. */
export function useLiveFast(on: boolean) {
  useEffect(() => {
    if (!on || MODE !== "poll") return;
    fast++;
    schedule(0);
    return () => {
      fast--;
    };
  }, [on]);
}
