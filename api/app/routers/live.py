"""The WebSocket each signed-in screen keeps open for live updates."""

import json
import time

from fastapi import APIRouter, HTTPException, WebSocket, WebSocketDisconnect
from sqlalchemy import select

from ..auth import user_from_token
from ..db import SessionLocal
from ..models import Booking, Trip
from ..realtime import hub

router = APIRouter()


@router.websocket("/ws")
async def live(ws: WebSocket, token: str = ""):
    async with SessionLocal() as db:
        try:
            user = await user_from_token(token, db)
        except HTTPException:
            await ws.close(code=4401)
            return
        uid = user.id
    await ws.accept()
    await hub.connect(uid, ws)
    last_sent = 0.0
    try:
        while True:
            try:
                msg = json.loads(await ws.receive_text())
            except ValueError:
                continue
            if msg.get("type") == "ping":
                await ws.send_text('{"type":"pong"}')
            elif msg.get("type") == "location" and time.time() - last_sent > 1.0:
                # The driver's phone shares its position with the rider during a confirmed ride.
                last_sent = time.time()
                async with SessionLocal() as db:
                    row = (
                        await db.execute(
                            select(Booking.rider_id, Booking.status).join(Trip).where(
                                Booking.id == str(msg.get("booking_id", "")), Trip.driver_id == uid
                            )
                        )
                    ).first()
                if not row or row.status not in ("confirmed", "riding"):
                    continue
                try:
                    lat, lng = float(msg["lat"]), float(msg["lng"])
                except (KeyError, TypeError, ValueError):
                    continue
                out = {"type": "location", "booking_id": msg["booking_id"], "lat": lat, "lng": lng, "phase": "to_pickup" if row.status == "confirmed" else "to_destination"}
                hub.last_location[msg["booking_id"]] = out
                await hub.send(row.rider_id, out)
    except WebSocketDisconnect:
        pass
    finally:
        hub.disconnect(uid, ws)
