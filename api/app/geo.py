"""Place search and routing on the free stack (Nominatim + OSRM).

With a Google Maps key (CL_GOOGLE_MAPS_KEY) the website searches and names places with Google in
the browser instead, and these search and reverse functions are only its fallback. Routes always
come from here.
"""

import asyncio
import math
import time
from typing import Any

import httpx

from .config import get_settings

# Bias search toward the Amaravati / Vijayawada / Guntur area CampusLift serves.
VIEWBOX = "80.20,16.75,80.85,16.20"  # left,top,right,bottom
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


async def search(q: str) -> list[dict]:
    key = f"s:{q.lower().strip()}"
    if (hit := _cached(key)) is not None:
        return hit
    data = await _nominatim(
        "search",
        {"q": q, "countrycodes": "in", "viewbox": VIEWBOX, "bounded": 0, "addressdetails": 1, "limit": 6},
    )
    return _store(key, [_short(i) for i in data])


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


async def reverse(lat: float, lng: float) -> dict:
    key = f"r:{lat:.4f},{lng:.4f}"
    if (hit := _cached(key)) is not None:
        return {**hit, "lat": lat, "lng": lng}
    # zoom 18 asks for the building or road at the spot, not the suburb around it
    data = await _nominatim("reverse", {"lat": lat, "lon": lng, "zoom": 18, "addressdetails": 1})
    if "lat" not in data:
        return {"label": "Dropped pin", "detail": f"{lat:.5f}, {lng:.5f}", "lat": lat, "lng": lng}
    return _store(key, _spot(data, lat, lng))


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
