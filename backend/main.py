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

MAX_FILE_SIZE = 100 * 1000 * 1000  # 100 MB
CHUNK_SIZE = 1024 * 1024  # 1 MiB

UPLOAD_DIR = Path(__file__).resolve().parent / "uploads"
UPLOAD_DIR.mkdir(exist_ok=True)

rooms: dict[str, set[WebSocket]] = {} # Track active WebSocket connections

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
    await websocket.accept() # Accept the WebSocket connection

    if room_id not in rooms: #Check if the room exists, if not create a new room
        rooms[room_id] = set()

    room = rooms[room_id] #Get the set of WebSocket connections for the room
    room.add(websocket) #Add the current WebSocket connection to the room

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
            
            for connection in room.copy(): #Iterate over a copy of the set of WebSocket connections in the room
                if connection != websocket:
                    try:
                        await connection.send_json(validated_data) #Send the received message to all other WebSocket connections in the room
                    except (WebSocketDisconnect, OSError):
                        room.discard(connection)

    except (WebSocketDisconnect, OSError):
        print("WebSocket disconnected")

    finally:
        # Remove the WebSocket connection from the room
        room.discard(websocket)

        # If the room is empty after removing the connection, delete the room from the rooms dictionary
        if not room and rooms.get(room_id) is room:
            del rooms[room_id]  