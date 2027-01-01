import asyncio
import time
from fastapi import WebSocketDisconnect

rooms: dict[str, dict] = {} # Track active WebSocket connections
ROOM_TIMEOUT = 300  # Seconds

async def cleanup_room(room_id, room):

    await asyncio.sleep(ROOM_TIMEOUT)

    if not room["connections"] and rooms.get(room_id) is room:
        del rooms[room_id]
        print(f"Room {room_id} RAM state cleared due to inactivity")

async def broadcast(room, message, exclude=None):
    connections = room["connections"]
    for user_id, sockets in connections.copy().items():
        for connection in sockets.copy():
            if connection is exclude or connection not in connections.get(user_id, ()):
                continue
            try:
                await connection.send_json(message)
            except (WebSocketDisconnect, OSError, RuntimeError):
                active_sockets = connections.get(user_id)

                if active_sockets is not None:
                    active_sockets.discard(connection)

                    if not active_sockets:
                        del connections[user_id]

def get_current_position(room):
    if room["is_playing"]:
        elapsed_time = time.monotonic() - room["last_updated"]
        return room["position"] + elapsed_time
    else:
        return room["position"]

async def disconnect_user(room_id, user_id):
    room = rooms.get(room_id)

    if room is None:
        return

    sockets = room["connections"].pop(user_id, set())

    for websocket in sockets:
        try:
            await websocket.close(code=1008)
        except (WebSocketDisconnect, OSError, RuntimeError):
            pass

async def disconnect_room(room_id):
    room = rooms.pop(room_id, None)

    if room is None:
        return

    if room["cleanup_task"] is not None:
        room["cleanup_task"].cancel()

    for sockets in room["connections"].copy().values():
        for websocket in sockets.copy():
            try:
                await websocket.close(code=1008)
            except (WebSocketDisconnect, OSError, RuntimeError):
                pass
            