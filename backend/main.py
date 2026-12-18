import asyncio
import secrets
import string

from fastapi import FastAPI,UploadFile, HTTPException, WebSocketDisconnect, status
from pathlib import Path
import uuid, aiofiles
from fastapi.responses import FileResponse
from fastapi import WebSocket
from json import JSONDecodeError
from fastapi.middleware.cors import CORSMiddleware
from schemas import PlaybackEvent, ChatMessage
from pydantic import ValidationError

app = FastAPI(title="WatchParty API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173"
    ],
    allow_credentials=True,
    allow_methods=["GET", "POST"],
    allow_headers=["*"],
)

# Constants: ------------------------------------------------------------------------------------
MAX_FILE_SIZE = 100 * 1000 * 1000  # 100 MB
CHUNK_SIZE = 1024 * 1024  # 1 MiB

UPLOAD_DIR = Path(__file__).resolve().parent / "uploads"
UPLOAD_DIR.mkdir(exist_ok=True)

rooms: dict[str, dict] = {} # Track active WebSocket connections

ROOM_TIMEOUT = 300  # Seconds, for testing
#-------------------------------- End of Constants -------------------------------------------------

@app.get("/")
async def read_root():
    return {"message": "WatchParty API is running"}

@app.post("/videos", status_code=status.HTTP_201_CREATED)
async def upload_file(file: UploadFile):

    if not file.filename or not file.filename.lower().endswith(".mp4"):
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Only MP4 files are allowed"
        )

    if file.size is None or file.size == 0:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File is empty or size is unavailable"
        )

    if file.size > MAX_FILE_SIZE:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail="File size exceeds the maximum limit of 100 MB"
        )

    if file.content_type != "video/mp4":
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Invalid content type. Only MP4 files are allowed"
        )

    video_id = uuid.uuid4()  # Generate a unique identifier for the video
    stored_file_name = f"{video_id}.mp4"

    file_path = UPLOAD_DIR / stored_file_name

    try:
        async with aiofiles.open(file_path, "wb") as destination:
            while True:
                chunk = await file.read(CHUNK_SIZE)
                if not chunk:
                    break
                await destination.write(chunk)

    except OSError:
        file_path.unlink(missing_ok=True) # Delete the file if an error occurs during writing
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Error occurred while uploading file"
        )

    return {"video_id": str(video_id), 
            "original_filename": file.filename, 
            "stored_filename": stored_file_name,
            "content_type": file.content_type,
            "size": file.size
            }

@app.get("/videos/{video_id}/stream")
async def stream_video(video_id: uuid.UUID):
    file_path = UPLOAD_DIR / f"{video_id}.mp4"

    if not file_path.is_file():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Video not found"
        )

    return FileResponse(file_path, media_type="video/mp4")

@app.websocket("/ws/{room_id}")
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
        while True:
            try:
                data = await websocket.receive_json() #Receive a JSON message from the WebSocket connection
            except JSONDecodeError:
                await websocket.send_json({"error": "Invalid JSON format."})
                continue

            if not isinstance(data, dict):  # Check if the received message is a JSON object
                await websocket.send_json({"error": "Invalid message format."})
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
            
            for connection in connections.copy(): #Iterate over a copy of the set of WebSocket connections in the room
                if connection != websocket:
                    try:
                        await connection.send_json(validated_data) #Send the received message to all other WebSocket connections in the room
                    except (WebSocketDisconnect, OSError):
                        connections.discard(connection)

    except (WebSocketDisconnect, OSError):
        print("WebSocket disconnected")

    finally:
        # Remove the WebSocket connection from the room
        connections.discard(websocket)

        if not connections and room["cleanup_task"] is None:
            room["cleanup_task"] = asyncio.create_task(cleanup_room(room_id, room))

async def cleanup_room(room_id, room):

    await asyncio.sleep(ROOM_TIMEOUT)

    if not room["connections"] and rooms.get(room_id) is room:
        del rooms[room_id]
        print(f"Room {room_id} deleted due to inactivity")


@app.post("/rooms", status_code=status.HTTP_201_CREATED)
async def create_room():
    characters = string.ascii_uppercase + string.digits

    while True:
        room_id = "".join(secrets.choice(characters) for _ in range(6))
        if room_id not in rooms:
            break  # Exit the loop if a unique room ID is generated

    room = {
        "connections": set(),
        "video_id": None,
        "cleanup_task": None
    }

    rooms[room_id] = room

    # This cleanup is schduled for the conditon when the room is created but user didnt join 
    # it instead it closes its window or navigates away from the page. 
    # In that case the room will be deleted after ROOM_TIMEOUT seconds of inactivity.
    room["cleanup_task"] = asyncio.create_task(cleanup_room(room_id, rooms[room_id]))

    return {"room_id": room_id}