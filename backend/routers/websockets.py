import asyncio
import time
from fastapi import APIRouter, WebSocketDisconnect, WebSocket
from json import JSONDecodeError

from models import Room, RoomMembership
from utils import decode_access_token
from uuid import UUID
from database import AsyncSessionLocal
from schemas import PlaybackEvent, ChatMessage
from pydantic import ValidationError

from room_manager import rooms, cleanup_room, broadcast, get_current_position

router = APIRouter()

ALLOWED_ORIGINS = {
    "http://localhost:5173",
    "http://127.0.0.1:5173",
    "http://localhost:8000",
    "http://127.0.0.1:8000"
}

@router.websocket("/ws/{room_id}")
async def websocket_endpoint(websocket: WebSocket, room_id: str):
    # Check the origin of the WebSocket connection
    origin = websocket.headers.get("origin")

    if origin not in ALLOWED_ORIGINS:
        await websocket.close(code=1008)
        return


    token = websocket.cookies.get("access_token")

    if not token:
        await websocket.close(code=1008)
        return

    # Decode JWT.
    payload = decode_access_token(token)

    if not payload:
        await websocket.close(code=1008)
        return
    
    try:    
        room_uuid = UUID(room_id)
        user_id = UUID(payload.get("sub"))
    except (ValueError, TypeError):
        await websocket.close(code=1008)
        return

    # Verify membership in PostgreSQL.
    async with AsyncSessionLocal() as db:
        membership = await db.get(RoomMembership, (room_uuid, user_id))
        db_room = await db.get(Room, room_uuid) if membership is not None else None
        current_video_id = db_room.current_video_id if db_room is not None else None

    if membership is None or db_room is None:
        await websocket.close(code=1008)
        return

    await websocket.accept()

    # Add the user to the room
    room_id = str(room_uuid)

    if room_id not in rooms:
        rooms[room_id] = { #Initialize RAM state if necessary.
            "connections": {},
            "video_id": str(current_video_id) if current_video_id else None,
            "position": 0.0,
            "is_playing": False,
            "last_updated": time.monotonic(),
            "cleanup_task": None
        }

    room = rooms[room_id]

    connections = room["connections"]  # Add WebSocket to connections.

    # Cancel pending cleanup when a new connection is established
    if room["cleanup_task"] is not None:
        room["cleanup_task"].cancel()  # Cancel the cleanup task if it exists
        room["cleanup_task"] = None
    
    connections.setdefault(user_id, set()).add(websocket)

    try:
        await websocket.send_json({
            "type": "auth_success", 
            "message": "Authentication successful."
        })
        
        if room["video_id"] is not None:
            await websocket.send_json({
                "type": "video_selected",
                "video_id": room["video_id"],
                "position": get_current_position(room),
                "is_playing": room["is_playing"]
            })
        
        while True:
            try:
                data = await websocket.receive_json() #Receive a JSON message from the WebSocket connection
            except JSONDecodeError:
                await websocket.send_json({"error": "Invalid JSON format."})
                continue

            if not isinstance(data, dict):  # Check if the received message is a JSON object
                await websocket.send_json({"error": "Invalid message format."})
                continue

            if data.get("type") == "sync_request":
                await websocket.send_json({
                    "type": "sync_state",
                    "position": get_current_position(room),
                    "is_playing": room["is_playing"]
                })
                continue
            
            try:
                if data.get("type") == "chat":
                    event = ChatMessage.model_validate(data)
                else:
                    event = PlaybackEvent.model_validate(data)

            except ValidationError:
                await websocket.send_json({"error": "Invalid event data."})
                continue

            validated_data = event.model_dump(mode="json")

            if isinstance(event, PlaybackEvent):
                room["position"] = event.position
                room["last_updated"] = time.monotonic()

                if event.type == "play":
                    room["is_playing"] = True
                elif event.type == "pause":
                    room["is_playing"] = False
                

            # Broadcast the validated event data to all other connections in the room, excluding the sender
            await broadcast(room, validated_data, exclude=websocket)

    except (WebSocketDisconnect, OSError):
        print("WebSocket disconnected")

    finally:
        sockets = connections.get(user_id)

        if sockets is not None:
            sockets.discard(websocket)

            if not sockets:
                del connections[user_id]

        if (
            not connections
            and room["cleanup_task"] is None
            and rooms.get(room_id) is room):
            
            room["cleanup_task"] = asyncio.create_task(
                cleanup_room(room_id, room)
            )