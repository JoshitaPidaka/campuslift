"""Live updates over WebSockets: booking changes, notifications and the driver's position."""

import asyncio
import json
from collections import defaultdict
from datetime import datetime, timezone

from fastapi import WebSocket
from sqlalchemy.ext.asyncio import AsyncSession

from .models import Notification


class Hub:
    def __init__(self) -> None:
        self.sockets: dict[str, set[WebSocket]] = defaultdict(set)
        self.last_location: dict[str, dict] = {}  # trip_id -> {lat, lng, at}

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
