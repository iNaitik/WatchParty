import asyncio
import time
from fastapi import APIRouter, WebSocketDisconnect, WebSocket
from json import JSONDecodeError
from schemas import PlaybackEvent, ChatMessage
from pydantic import ValidationError

from room_manager import rooms, cleanup_room, broadcast, get_current_position

router = APIRouter()

@router.websocket("/ws/{room_id}")
async def websocket_endpoint(websocket: WebSocket, room_id: str):

    room = rooms.get(room_id)

    # If the room does not exist, close the WebSocket connection
    if room is None:
        await websocket.close()
        return

    await websocket.accept()  # Accept the WebSocket connection

    # We're asking whether the original room we retrieved before the handshake 
    # is still the same room registered in our dictionary.
    if rooms.get(room_id) is not room:
        await websocket.close()
        return

    connections = room["connections"]

    # Cancel pending cleanup when a new connection is established
    if room["cleanup_task"] is not None:
        room["cleanup_task"].cancel()  # Cancel the cleanup task if it exists
        room["cleanup_task"] = None
    
    connections.add(websocket) #Add the current WebSocket connection to the room

    try:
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
        connections.discard(websocket)

        if not connections and room["cleanup_task"] is None:
            room["cleanup_task"] = asyncio.create_task(cleanup_room(room_id, room))
