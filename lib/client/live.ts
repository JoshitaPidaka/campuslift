"use client";

import { useEffect } from "react";
import { getToken, wsUrl } from "./api";
import type { AppNotification, BookingStatus, LiveLocation } from "./types";

export type LiveMessage =
  | { type: "notification"; notification: AppNotification }
  | { type: "booking"; booking_id: string; status: BookingStatus }
  | LiveLocation
  | { type: "pong" };

type Listener = (m: LiveMessage) => void;
const listeners = new Set<Listener>();
let socket: WebSocket | null = null;
let retry = 0;
let timer: number | undefined;
let wanted = false;

function open() {
  const token = getToken();
  if (!wanted || !token || socket) return;
  const ws = new WebSocket(wsUrl(token));
  socket = ws;
  ws.onopen = () => {
    retry = 0;
  };
  ws.onmessage = (e) => {
    try {
      const m = JSON.parse(e.data) as LiveMessage;
      listeners.forEach((l) => l(m));
    } catch {
      /* ignore malformed frames */
    }
  };
  ws.onclose = (e) => {
    socket = null;
    if (!wanted || e.code === 4401) return;
    // Reconnect with backoff: 1s, 2s, 4s ... up to 20s
    timer = window.setTimeout(open, Math.min(20000, 1000 * 2 ** retry++));
  };
}

export function connectLive() {
  wanted = true;
  open();
  return () => {
    wanted = false;
    window.clearTimeout(timer);
    socket?.close();
    socket = null;
  };
}

export function sendLive(m: object) {
  if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(m));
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
