import asyncio
import secrets
import string
import time
from fastapi import APIRouter, status

from room_manager import rooms, cleanup_room

router = APIRouter()

@router.post("/rooms", status_code=status.HTTP_201_CREATED)
async def create_room():
    characters = string.ascii_uppercase + string.digits

    while True:
        room_id = "".join(secrets.choice(characters) for _ in range(6))
        if room_id not in rooms:
            break  # Exit the loop if a unique room ID is generated

    host_token = secrets.token_urlsafe(32)  # Generate a secure random token for the host
    room = {
        "connections": set(),
        "video_id": None,
        "cleanup_task": None,
        "host_token": host_token,
        "is_playing": False,
        "position": 0.0,
        "last_updated":time.monotonic()  # Store the last update time for playback position
    }

    rooms[room_id] = room

    # This cleanup is schduled for the conditon when the room is created but user didnt join 
    # it instead it closes its window or navigates away from the page. 
    # In that case the room will be deleted after ROOM_TIMEOUT seconds of inactivity.
    room["cleanup_task"] = asyncio.create_task(cleanup_room(room_id, room))

    return {"room_id": room_id,
            "host_token": host_token,
            "message": "Room created successfully."}
