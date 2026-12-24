import asyncio
import time
from fastapi import WebSocketDisconnect
from httpx2 import websocket

rooms: dict[str, dict] = {} # Track active WebSocket connections
ROOM_TIMEOUT = 300  # Seconds

async def cleanup_room(room_id, room):

    await asyncio.sleep(ROOM_TIMEOUT)

    if not room["connections"] and rooms.get(room_id) is room:
        del rooms[room_id]
        print(f"Room {room_id} deleted due to inactivity")

async def broadcast(room, message, exclude=None):
    for connection in room["connections"].copy():  # Use a copy to avoid modification during iteration
        if connection is not exclude:
            try:
                await connection.send_json(message)
            except WebSocketDisconnect, OSError:
                room["connections"].discard(connection)

def get_current_position(room):
    if room["is_playing"]:
        elapsed_time = time.monotonic() - room["last_updated"]
        return room["position"] + elapsed_time
    else:
        return room["position"]