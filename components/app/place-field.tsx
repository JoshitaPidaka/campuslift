"use client";

import { GraduationCap, LocateFixed, MapPin, Search, X } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { api } from "@/lib/client/api";
import { reversePlace, searchPlaces, type PlaceHit } from "@/lib/client/geo";
import type { Place } from "@/lib/client/types";
import { cn } from "@/lib/utils";
import { Spinner } from "./kit";

let presetCache: Promise<Place[]> | null = null;
export function presets() {
  presetCache ??= api<Place[]>("/geo/places").catch(() => {
    presetCache = null;
    return [];
  });
  return presetCache;
}

/** Where from / where to: campus and common stops first, then search, then the phone's location. */
export function PlaceField({
  label,
  value,
  onChange,
  placeholder = "Search a place",
  autoFocus,
  action,
}: {
  action?: ReactNode;
  label: string;
  value: Place | null;
  onChange: (p: Place | null) => void;
  placeholder?: string;
  autoFocus?: boolean;
}) {
  const id = useId();
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [list, setList] = useState<PlaceHit[]>([]);
  const [credit, setCredit] = useState<string | null>(null);
  const [picking, setPicking] = useState<string | null>(null);
  const [common, setCommon] = useState<Place[]>([]);
  const [loading, setLoading] = useState(false);
  const [locating, setLocating] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [cursor, setCursor] = useState(-1);
  const wrap = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);

  useEffect(() => {
    presets().then(setCommon);
  }, []);

  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      if (!wrap.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, []);

  useEffect(() => {
    const term = q.trim();
    if (term.length < 3) return; // `shown` falls back to the preset places
    const ctl = new AbortController();
    const t = setTimeout(() => {
      setLoading(true);
      searchPlaces(term, ctl.signal)
        .then((r) => {
          if (ctl.signal.aborted) return;
          setList(r);
          setCredit(r.some((x) => x.source === "google") ? "Google Maps" : r.some((x) => x.source === "ola") ? "Ola Maps" : null);
          setErr(r.length ? null : "No match nearby. Try a landmark or area name.");
        })
        .catch((e) => {
          if (e.name !== "AbortError") setErr(e.message);
        })
        .finally(() => setLoading(false));
    }, 350);
    return () => {
      clearTimeout(t);
      ctl.abort();
    };
  }, [q]);

  const searching = q.trim().length >= 3;
  const shown: (Place & Partial<PlaceHit>)[] = searching
    ? list
    : common.filter((p) => !q || p.label.toLowerCase().includes(q.toLowerCase()));

  async function choose(p: Place & Partial<PlaceHit>) {
    if (p.resolve) {
      // A Google result: its exact position is fetched when it is picked
      setPicking(p.id ?? p.label);
      try {
        p = await p.resolve();
      } catch {
        setErr("Couldn't open that place. Try another result.");
        return;
      } finally {
        setPicking(null);
      }
    }
    onChange({ label: p.label, detail: p.detail, lat: p.lat, lng: p.lng, campus: p.campus });
    setQ("");
    setOpen(false);
    setCursor(-1);
  }

  function locate() {
    if (!navigator.geolocation) return setErr("This browser can't share location.");
    setLocating(true);
    setErr(null);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const { latitude: lat, longitude: lng } = pos.coords;
        try {
          choose(await reversePlace(lat, lng));
        } catch {
          choose({ label: "My location", lat, lng });
        } finally {
          setLocating(false);
        }
      },
      () => {
        setLocating(false);
        setErr("Location is blocked. Allow it in the browser, or search instead.");
      },
      { enableHighAccuracy: true, timeout: 10000 },
    );
  }

  return (
    <div ref={wrap} className="relative grid gap-2">
      <div className="flex items-center justify-between">
        <label htmlFor={id} className="text-sm font-semibold text-porcelain/85">
          {label}
        </label>
        {action}
      </div>
      <div className="relative">
        <MapPin className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-porcelain/40" aria-hidden />
        <input
          ref={input}
          id={id}
          role="combobox"
          aria-expanded={open}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          autoComplete="off"
          autoFocus={autoFocus}
          value={open ? q : (value?.label ?? "")}
          placeholder={value && open ? value.label : placeholder}
          onFocus={() => {
            setOpen(true);
            setQ("");
          }}
          onChange={(e) => {
            setQ(e.target.value);
            setOpen(true);
            setCursor(-1);
          }}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              setOpen(false);
              input.current?.blur();
            } else if (e.key === "ArrowDown") {
              e.preventDefault();
              setCursor((c) => Math.min(shown.length - 1, c + 1));
            } else if (e.key === "ArrowUp") {
              e.preventDefault();
              setCursor((c) => Math.max(0, c - 1));
            } else if (e.key === "Enter" && cursor >= 0 && shown[cursor]) {
              e.preventDefault();
              choose(shown[cursor]);
            }
          }}
          className={cn(
            "h-12 w-full truncate rounded-xl border border-porcelain/10 bg-navy-2 pr-10 pl-10 text-[16px] text-porcelain outline-none placeholder:text-porcelain/35",
            "focus:border-smoky focus:shadow-[0_0_0_3px_color-mix(in_oklab,var(--color-smoky)_25%,transparent)]",
          )}
        />
        {value && !open && (
          <button
            type="button"
            aria-label={`Clear ${label}`}
            onClick={() => {
              onChange(null);
              input.current?.focus();
            }}
            className="absolute top-1/2 right-2 grid size-8 -translate-y-1/2 place-items-center rounded-full text-porcelain/40 hover:bg-porcelain/10 hover:text-porcelain"
          >
            <X className="size-4" aria-hidden />
          </button>
        )}
        {loading && <Spinner className="absolute top-1/2 right-4 -translate-y-1/2 text-porcelain/50" />}
      </div>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -4, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -4, scale: 0.98, transition: { duration: 0.12 } }}
            transition={{ duration: 0.18, ease: [0.23, 1, 0.32, 1] }}
            style={{ transformOrigin: "top center" }}
            className="absolute top-full right-0 left-0 z-30 mt-2 overflow-hidden rounded-2xl border border-porcelain/10 bg-navy-2 shadow-plate"
            data-lenis-prevent
          >
            <button
              type="button"
              onClick={locate}
              className="flex w-full items-center gap-3 border-b border-porcelain/[0.07] px-4 py-3.5 text-left text-sm font-semibold text-smoky hover:bg-porcelain/[0.04]"
            >
              {locating ? <Spinner /> : <LocateFixed className="size-4" aria-hidden />} Use my current location
            </button>
            <ul id={`${id}-list`} role="listbox" className="max-h-72 overflow-y-auto py-1.5">
              {!searching && <li className="px-4 pt-2 pb-1 text-xs font-semibold tracking-wide text-porcelain/40 uppercase">Common places</li>}
              {shown.map((p, i) => (
                <li key={p.id ?? `${p.label}-${p.lat}`} role="option" aria-selected={i === cursor}>
                  <button
                    type="button"
                    onClick={() => choose(p)}
                    onMouseEnter={() => setCursor(i)}
                    className={cn("flex w-full items-start gap-3 px-4 py-2.5 text-left", i === cursor && "bg-porcelain/[0.05]")}
                  >
                    {picking !== null && picking === (p.id ?? p.label) ? (
                      <Spinner className="mt-0.5 size-4 shrink-0 text-porcelain/50" />
                    ) : p.campus ? (
                      <GraduationCap className="mt-0.5 size-4 shrink-0 text-mauve" aria-hidden />
                    ) : searching ? (
                      <Search className="mt-0.5 size-4 shrink-0 text-porcelain/40" aria-hidden />
                    ) : (
                      <MapPin className="mt-0.5 size-4 shrink-0 text-porcelain/40" aria-hidden />
                    )}
                    <span className="min-w-0">
                      <span className="block truncate font-semibold">{p.label}</span>
                      {p.detail && <span className="block truncate text-xs text-porcelain/50">{p.detail}</span>}
                    </span>
                  </button>
                </li>
              ))}
              {err && <li className="px-4 py-3 text-sm text-porcelain/55">{err}</li>}
              {searching && credit && list.length > 0 && (
                <li className="px-4 pt-1.5 pb-2 text-right text-[11px] font-medium text-porcelain/40" aria-hidden>
                  Results from {credit}
                </li>
              )}
              {q.trim().length > 0 && q.trim().length < 3 && !shown.length && (
                <li className="px-4 py-3 text-sm text-porcelain/45">Keep typing to search…</li>
              )}
            </ul>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
