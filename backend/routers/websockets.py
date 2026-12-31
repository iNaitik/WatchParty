import asyncio
import time
from fastapi import APIRouter, WebSocketDisconnect, WebSocket
from json import JSONDecodeError
from models import RoomMembership
from utils import decode_access_token
from uuid import UUID
from database import AsyncSessionLocal
from schemas import PlaybackEvent, ChatMessage, AuthEvent
from pydantic import ValidationError

from room_manager import rooms, cleanup_room, broadcast, get_current_position

router = APIRouter()

@router.websocket("/ws/{room_id}")
async def websocket_endpoint(websocket: WebSocket, room_id: str):

    await websocket.accept()  # Accept the WebSocket connection

    # Receive and validate authentication message.
    try:
        data = await asyncio.wait_for(
            websocket.receive_json(),
            timeout=5
        )
        auth_event = AuthEvent.model_validate(data)
    except WebSocketDisconnect:
        return
    
    except TimeoutError, JSONDecodeError, ValidationError:
        await websocket.close(code=1008)
        return

    # Decode JWT.
    payload = decode_access_token(auth_event.token)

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

    if membership is None:
        await websocket.close(code=1008)
        return

    # Add the user to the room
    room_id = str(room_uuid)

    if room_id not in rooms:
        rooms[room_id] = { #Initialize RAM state if necessary.
            "connections": set(),
            "video_id": None,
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
    
    connections.add(websocket) #Add the current WebSocket connection to the room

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
        # Remove the WebSocket connection from the room
        room["connections"].discard(websocket)

        if not room["connections"] and room["cleanup_task"] is None:
            room["cleanup_task"] = asyncio.create_task(cleanup_room(room_id, room))
