"""Live updates: booking changes, notifications and the driver's position.

Two ways to reach the browser. With a long-running server, a WebSocket per signed-in screen.
On Vercel (functions, no sockets), the browser polls /api/live/updates. Everything a socket
pushes is also in the database, so polling sees the same thing.
"""

import asyncio
import json
from collections import defaultdict
from datetime import datetime, timezone

from fastapi import WebSocket
from sqlalchemy import delete
from sqlalchemy.ext.asyncio import AsyncSession

from .models import LiveLocation, Notification


class Hub:
    def __init__(self) -> None:
        self.sockets: dict[str, set[WebSocket]] = defaultdict(set)

    async def connect(self, user_id: str, ws: WebSocket) -> None:
        self.sockets[user_id].add(ws)

    def disconnect(self, user_id: str, ws: WebSocket) -> None:
        self.sockets[user_id].discard(ws)
        if not self.sockets[user_id]:
            self.sockets.pop(user_id, None)

    async def send(self, user_id: str, message: dict) -> None:
        dead = []
        text = json.dumps(message, default=str)
        for ws in list(self.sockets.get(user_id, ())):
            try:
                await ws.send_text(text)
            except Exception:
                dead.append(ws)
        for ws in dead:
            self.disconnect(user_id, ws)

    async def send_many(self, user_ids: set[str], message: dict) -> None:
        await asyncio.gather(*(self.send(u, message) for u in user_ids))

    def online(self, user_id: str) -> bool:
        return bool(self.sockets.get(user_id))


hub = Hub()


async def notify(db: AsyncSession, user_id: str, kind: str, title: str, body: str = "", link: str = "") -> None:
    """Store a notification and push it live if the person is online."""
    n = Notification(user_id=user_id, kind=kind, title=title, body=body, link=link)
    db.add(n)
    await db.flush()
    await hub.send(
        user_id,
        {
            "type": "notification",
            "notification": {
                "id": n.id,
                "kind": kind,
                "title": title,
                "body": body,
                "link": link,
                "created_at": datetime.now(timezone.utc).isoformat(),
            },
        },
    )


def location_out(loc: LiveLocation) -> dict:
    out = {"type": "location", "booking_id": loc.booking_id, "lat": loc.lat, "lng": loc.lng, "phase": loc.phase,
           "at": loc.updated_at.isoformat() if loc.updated_at else None}
    if loc.eta_min is not None:
        out["eta_min"] = loc.eta_min
    return out


async def save_location(db: AsyncSession, booking_id: str, lat: float, lng: float, phase: str, eta_min: int | None = None) -> dict:
    loc = await db.get(LiveLocation, booking_id)
    if loc:
        loc.lat, loc.lng, loc.phase, loc.eta_min, loc.updated_at = lat, lng, phase, eta_min, datetime.now(timezone.utc)
    else:
        loc = LiveLocation(booking_id=booking_id, lat=lat, lng=lng, phase=phase, eta_min=eta_min)
        db.add(loc)
    await db.commit()
    return location_out(loc)


async def get_location(db: AsyncSession, booking_id: str) -> dict | None:
    loc = await db.get(LiveLocation, booking_id)
    return location_out(loc) if loc else None


async def clear_location(db: AsyncSession, booking_id: str) -> None:
    await db.execute(delete(LiveLocation).where(LiveLocation.booking_id == booking_id))
