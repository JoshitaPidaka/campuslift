"use client";

const TOKEN_KEY = "cl.session";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
    this.name = "ApiError";
  }
}

export function getToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setToken(token: string | null) {
  try {
    if (token) localStorage.setItem(TOKEN_KEY, token);
    else localStorage.removeItem(TOKEN_KEY);
  } catch {
    /* private mode: the session lasts for this tab only */
  }
}

type Options = { method?: string; body?: unknown; form?: FormData; signal?: AbortSignal };

function messageFrom(data: unknown, status: number): string {
  const detail = (data as { detail?: unknown } | null)?.detail;
  if (typeof detail === "string") return detail;
  if (Array.isArray(detail)) return "Some details are missing or not quite right.";
  if (status >= 500) return "The server had a problem. Try again in a moment.";
  return "Something went wrong. Try again.";
}

export async function api<T>(path: string, opts: Options = {}): Promise<T> {
  const token = getToken();
  const headers: Record<string, string> = {};
  if (token) headers.Authorization = `Bearer ${token}`;
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      method: opts.method ?? (opts.body !== undefined || opts.form ? "POST" : "GET"),
      headers,
      body: opts.form ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined),
      signal: opts.signal,
    });
  } catch (e) {
    if ((e as Error).name === "AbortError") throw e;
    throw new ApiError(0, "Can't reach CampusLift. Check your connection.");
  }
  const data = await res.json().catch(() => null);
  if (res.status === 401 && token) {
    setToken(null);
    if (typeof window !== "undefined" && !location.pathname.startsWith("/auth")) {
      location.href = `/auth?next=${encodeURIComponent(location.pathname + location.search)}`;
    }
  }
  if (!res.ok) throw new ApiError(res.status, messageFrom(data, res.status));
  return data as T;
}

export function wsUrl(token: string) {
  const base =
    process.env.NEXT_PUBLIC_WS_URL ??
    `${location.protocol === "https:" ? "wss" : "ws"}://${location.hostname}:8000/api/ws`;
  return `${base}?token=${encodeURIComponent(token)}`;
}
