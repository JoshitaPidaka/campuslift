"""Place search, naming a spot, and routing.

Search and naming use Ola Maps when CL_OLA_MAPS_KEY is set (server side, so the key never reaches
the browser), and the free OpenStreetMap stack (Nominatim) otherwise or whenever Ola can't answer.
With a Google Maps key and Google chosen (CL_MAPS_PROVIDER), the website searches with Google in the
browser instead and these functions are only its fallback. Routes always come from OSRM.
"""

import asyncio
import logging
import math
import time
import uuid
from typing import Any, Awaitable, Callable

import httpx

from .config import get_settings

log = logging.getLogger("campuslift.geo")
# httpx logs each request's full address, and Ola's carries the key
logging.getLogger("httpx").setLevel(logging.WARNING)

# Bias search toward the Amaravati / Vijayawada / Guntur area CampusLift serves.
VIEWBOX = "80.20,16.75,80.85,16.20"  # left,top,right,bottom
HOME = (16.47, 80.53)

# Asked before each paid-for call: counts it and says whether this month's allowance has room.
Allow = Callable[[str], Awaitable[bool]]
_cache: dict[str, tuple[float, Any]] = {}
_nominatim_lock = asyncio.Lock()  # Nominatim allows one request per second
_last_nominatim = 0.0


def _cached(key: str):
    hit = _cache.get(key)
    return hit[1] if hit and hit[0] > time.time() else None


def _store(key: str, value: Any, ttl: int = 3600):
    if len(_cache) > 2000:
        _cache.clear()
    _cache[key] = (time.time() + ttl, value)
    return value


async def _nominatim(path: str, params: dict) -> Any:
    global _last_nominatim
    s = get_settings()
    async with _nominatim_lock:
        wait = 1.05 - (time.time() - _last_nominatim)
        if wait > 0:
            await asyncio.sleep(wait)
        async with httpx.AsyncClient(timeout=12, headers={"User-Agent": s.http_user_agent}) as c:
            r = await c.get(f"{s.nominatim_url}/{path}", params={**params, "format": "jsonv2"})
        _last_nominatim = time.time()
    r.raise_for_status()
    return r.json()


def _short(item: dict) -> dict:
    addr = item.get("address", {})
    name = item.get("name") or addr.get("road") or item.get("display_name", "").split(",")[0]
    area = addr.get("suburb") or addr.get("village") or addr.get("town") or addr.get("city") or addr.get("county") or ""
    return {
        "label": name if not area or area == name else f"{name}, {area}",
        "detail": item.get("display_name", ""),
        "lat": float(item["lat"]),
        "lng": float(item["lon"]),
    }


async def _osm_search(q: str) -> list[dict]:
    key = f"s:{q.lower().strip()}"
    if (hit := _cached(key)) is not None:
        return hit
    data = await _nominatim(
        "search",
        {"q": q, "countrycodes": "in", "viewbox": VIEWBOX, "bounded": 0, "addressdetails": 1, "limit": 6},
    )
    return _store(key, [{**_short(i), "source": "osm"} for i in data])


def _spot(item: dict, lat: float, lng: float) -> dict:
    """Name a point the way people give directions: the building or landmark it is at, else the
    road, then the neighbourhood. At zoom 18 Nominatim answers with the object the point is in or
    right beside. The point itself is kept as given, since it is the accurate part."""
    addr = item.get("address", {})
    area = (
        addr.get("neighbourhood")
        or addr.get("suburb")
        or addr.get("quarter")
        or addr.get("hamlet")
        or addr.get("village")
        or addr.get("town")
        or addr.get("city")
        or addr.get("county")
        or ""
    )
    town = addr.get("city") or addr.get("town") or addr.get("village") or ""
    name = (item.get("name") or "").strip()
    if name.replace("-", "").replace("/", "").replace(" ", "").isdigit():
        name = ""  # a door number on its own says nothing
    road = addr.get("road", "")
    head = name or road or area or town or f"{lat:.5f}, {lng:.5f}"
    tail = next((x for x in (area, town) if x and x != head), "")
    return {
        "label": f"{head}, {tail}" if tail else head,
        "detail": item.get("display_name", "").removesuffix(", India"),
        "lat": lat,
        "lng": lng,
    }


async def _osm_reverse(lat: float, lng: float) -> dict:
    key = f"r:{lat:.4f},{lng:.4f}"
    if (hit := _cached(key)) is not None:
        return {**hit, "lat": lat, "lng": lng}
    # zoom 18 asks for the building or road at the spot, not the suburb around it
    data = await _nominatim("reverse", {"lat": lat, "lon": lng, "zoom": 18, "addressdetails": 1})
    if "lat" not in data:
        return {"label": "Dropped pin", "detail": f"{lat:.5f}, {lng:.5f}", "lat": lat, "lng": lng}
    return _store(key, _spot(data, lat, lng))


# ---------- Ola Maps ----------


def _ola_on() -> bool:
    s = get_settings()
    return bool(s.ola_maps_key.strip()) and s.maps != "free"


async def _ola(path: str, params: dict, allow: Allow, kind: str) -> Any:
    """One Ola Maps call, or None when this month's allowance for that kind is used up."""
    s = get_settings()
    if not await allow(kind):
        return None
    headers = {"X-Request-Id": str(uuid.uuid4()), "User-Agent": s.http_user_agent}
    if s.site_origin:  # lets the key work even if it is limited to the website's domain
        headers |= {"Origin": s.site_origin, "Referer": s.site_origin + "/"}
    async with httpx.AsyncClient(timeout=8, headers=headers) as c:
        r = await c.get(f"{s.ola_url}/{path}", params={**params, "api_key": s.ola_maps_key.strip()})
    if r.status_code >= 400:
        # never log the URL: it carries the key
        raise RuntimeError(f"Ola Maps {path} answered {r.status_code}: {r.text[:160]}")
    return r.json()


def _point(obj: dict) -> tuple[float, float] | None:
    loc = (obj.get("geometry") or {}).get("location") or {}
    try:
        return float(loc["lat"]), float(loc["lng"])
    except (KeyError, TypeError, ValueError):
        return None


def _no_country(text: str) -> str:
    return (text or "").strip().removesuffix(", India").strip()


async def _ola_search(q: str, allow: Allow) -> list[dict] | None:
    key = f"os:{q.lower().strip()}"
    if (hit := _cached(key)) is not None:
        return hit
    data = await _ola(
        "autocomplete",
        {"input": q, "location": f"{HOME[0]},{HOME[1]}", "radius": 50000, "language": "en"},
        allow,
        "autocomplete",
    )
    if data is None:
        return None
    out = []
    for p in (data.get("predictions") or [])[:6]:
        sf = p.get("structured_formatting") or {}
        desc = _no_country(p.get("description", ""))
        label = (sf.get("main_text") or desc.split(",")[0]).strip()
        detail = _no_country(sf.get("secondary_text", "")) or desc
        out.append({"label": label, "detail": detail, "point": _point(p), "id": p.get("place_id"), "source": "ola"})
    # Autocomplete normally carries each place's position; look up any that don't
    missing = [o for o in out if not o["point"] and o["id"]]
    if missing:
        found = await asyncio.gather(
            *(_ola("details", {"place_id": o["id"]}, allow, "details") for o in missing), return_exceptions=True
        )
        for o, d in zip(missing, found):
            if isinstance(d, dict):
                o["point"] = _point(d.get("result") or {})
    hits = [
        {"label": o["label"], "detail": o["detail"], "lat": o["point"][0], "lng": o["point"][1], "source": "ola"}
        for o in out
        if o["point"]
    ]
    return _store(key, hits)


def _usable(name: str) -> bool:
    return bool(name) and not name.replace("-", "").replace("/", "").replace(" ", "").isdigit()


def _ola_spot(results: list[dict], lat: float, lng: float) -> dict | None:
    """Name a point from Ola's reverse lookup the way people give directions: a named place right
    at the point (within ~60 m), else the road there, then the area. A door number on its own says
    nothing, so it is skipped. The point itself is kept as given."""
    ranked = []
    for r in results:
        pt = _point(r)
        ranked.append((haversine_km(lat, lng, *pt) if pt else 0.05, r))
    if not ranked:
        return None
    ranked.sort(key=lambda x: x[0])
    named = next((r for d, r in ranked if d <= 0.06 and _usable((r.get("name") or "").strip())), None)
    best = named or ranked[0][1]
    parts: dict[str, str] = {}
    for c in best.get("address_components") or []:
        for t in c.get("types") or []:
            parts.setdefault(t, (c.get("long_name") or c.get("short_name") or "").strip())
    area = next(
        (parts[t] for t in ("sublocality_level_1", "sublocality", "neighborhood", "locality") if parts.get(t)), ""
    )
    town = next((parts[t] for t in ("locality", "administrative_area_level_3", "administrative_area_level_2") if parts.get(t)), "")
    address = _no_country(best.get("formatted_address", ""))
    first = address.split(",")[0].strip() if address else ""
    name = (best.get("name") or "").strip() if named else ""
    head = name or parts.get("route", "") or area or town or (first if _usable(first) else "")
    if not head:
        return None
    tail = next((x for x in (area, town) if x and x != head), "")
    return {"label": f"{head}, {tail}" if tail else head, "detail": address, "lat": lat, "lng": lng}


async def _ola_reverse(lat: float, lng: float, allow: Allow) -> dict | None:
    key = f"or:{lat:.4f},{lng:.4f}"
    if (hit := _cached(key)) is not None:
        return {**hit, "lat": lat, "lng": lng}
    data = await _ola("reverse-geocode", {"latlng": f"{lat},{lng}", "language": "en"}, allow, "reverse")
    spot = _ola_spot((data or {}).get("results") or [], lat, lng)
    return _store(key, spot) if spot else None


async def _never(_: str) -> bool:
    return False


async def search(q: str, allow: Allow = _never) -> list[dict]:
    """Places matching q, nearest the campus area first. Ola when it is set up and answers."""
    if _ola_on():
        try:
            hits = await _ola_search(q, allow)
            if hits:
                return hits
        except Exception as e:
            log.warning("Ola search failed, using OpenStreetMap: %s", e)
    return await _osm_search(q)


async def reverse(lat: float, lng: float, allow: Allow = _never) -> dict:
    """A name for the spot at lat, lng: the place or road there and its area."""
    if _ola_on():
        try:
            if spot := await _ola_reverse(lat, lng, allow):
                return spot
        except Exception as e:
            log.warning("Ola lookup failed, using OpenStreetMap: %s", e)
    return await _osm_reverse(lat, lng)


def haversine_km(a_lat: float, a_lng: float, b_lat: float, b_lng: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(a_lat), math.radians(b_lat)
    dp, dl = p2 - p1, math.radians(b_lng - a_lng)
    h = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(h))


def cumulative_km(coords: list[list[float]]) -> list[float]:
    out = [0.0]
    for (x1, y1), (x2, y2) in zip(coords, coords[1:]):
        out.append(out[-1] + haversine_km(y1, x1, y2, x2))
    return [round(v, 4) for v in out]


def _label(rt: dict) -> str:
    """Name a route after its longest named roads, like "via NH16 and Undavalli Road"."""
    names: dict[str, float] = {}
    for leg in rt.get("legs", []):
        for st in leg.get("steps", []):
            n = (st.get("ref") or st.get("name") or "").split(";")[0].strip()
            if n:
                names[n] = names.get(n, 0) + st.get("distance", 0)
    top = sorted(names, key=names.get, reverse=True)[:2]
    return "via " + (" and ".join(top) if top else "local roads")


async def _osrm(c: httpx.AsyncClient, pts: list[tuple[float, float]], alternatives: int) -> list[dict]:
    s = get_settings()
    path = ";".join(f"{lng},{lat}" for lat, lng in pts)
    params = {"overview": "full", "geometries": "geojson", "steps": "true", "continue_straight": "true"}
    if alternatives:
        params["alternatives"] = alternatives
    r = await c.get(f"{s.osrm_url}/route/v1/driving/{path}", params=params)
    r.raise_for_status()
    return r.json().get("routes", [])


def _overlap(a: list[list[float]], b: list[list[float]]) -> float:
    """Share of route a that runs within ~150 m of route b."""
    step_a, step_b = max(1, len(a) // 80), max(1, len(b) // 300)
    sample_b = b[::step_b]
    near = 0
    pts = a[::step_a]
    for x, y in pts:
        if any(haversine_km(y, x, yy, xx) < 0.15 for xx, yy in sample_b):
            near += 1
    return near / max(1, len(pts))


async def routes(a_lat: float, a_lng: float, b_lat: float, b_lng: float) -> list[dict]:
    """Up to three distinct road options, fastest first.

    OSRM's own alternatives come first. When it offers fewer than three, routes through a point
    either side of the straight line are tried and kept only if they are genuinely different
    and not much longer.
    """
    key = f"rt:{a_lat:.5f},{a_lng:.5f};{b_lat:.5f},{b_lng:.5f}"
    if (hit := _cached(key)) is not None:
        return hit
    s = get_settings()
    async with httpx.AsyncClient(timeout=15, headers={"User-Agent": s.http_user_agent}) as c:
        raw = await _osrm(c, [(a_lat, a_lng), (b_lat, b_lng)], 3)
        if raw and len(raw) < 3:
            dlat, dlng = b_lat - a_lat, b_lng - a_lng
            m_lat, m_lng = a_lat + dlat / 2, a_lng + dlng / 2
            tries = []
            for sign in (1, -1):
                for k in (0.22, 0.4):
                    tries.append((m_lat - dlng * k * sign, m_lng + dlat * k * sign))
            results = await asyncio.gather(
                *(_osrm(c, [(a_lat, a_lng), via, (b_lat, b_lng)], 0) for via in tries), return_exceptions=True
            )
            best = raw[0]["distance"]
            for res in results:
                if isinstance(res, Exception) or not res or len(raw) >= 3:
                    continue
                cand = res[0]
                if cand["distance"] > best * 1.45:
                    continue
                coords = cand["geometry"]["coordinates"]
                if all(_overlap(coords, r["geometry"]["coordinates"]) < 0.75 for r in raw):
                    raw.append(cand)
    out = []
    for i, rt in enumerate(sorted(raw, key=lambda r: r["duration"])[:3]):
        coords = [[round(x, 6), round(y, 6)] for x, y in rt["geometry"]["coordinates"]]
        # Motorbike times run a little quicker than OSRM's car profile in town traffic
        out.append(
            {
                "id": f"r{i}",
                "label": _label(rt),
                "distance_km": round(rt["distance"] / 1000, 1),
                "duration_min": max(1, round(rt["duration"] / 60 * 0.9)),
                "coords": coords,
                "cum_km": cumulative_km(coords),
            }
        )
    # Two options can share the same road names; tell them apart by length
    seen: dict[str, int] = {}
    for r in out:
        seen[r["label"]] = seen.get(r["label"], 0) + 1
    for r in out:
        if seen[r["label"]] > 1:
            r["label"] += f" ({r['distance_km']} km)"
    return _store(key, out, ttl=6 * 3600)


def fare_for(km: float) -> int:
    """Cost share: about ₹3 a km, rounded to ₹5, clamped to the admin range of ₹10 to ₹50."""
    return int(min(50, max(10, round(km * 3 / 5) * 5)))


def nearest_on_route(coords: list[list[float]], lat: float, lng: float) -> tuple[int, float]:
    """Index of the closest route vertex and its distance in km."""
    best, best_d = 0, float("inf")
    step = max(1, len(coords) // 400)
    for i in range(0, len(coords), step):
        d = haversine_km(lat, lng, coords[i][1], coords[i][0])
        if d < best_d:
            best, best_d = i, d
    lo, hi = max(0, best - step), min(len(coords), best + step + 1)
    for i in range(lo, hi):
        d = haversine_km(lat, lng, coords[i][1], coords[i][0])
        if d < best_d:
            best, best_d = i, d
    return best, best_d
