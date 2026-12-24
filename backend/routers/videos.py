from fastapi import APIRouter, UploadFile, HTTPException, status, Depends
from pathlib import Path
import uuid, aiofiles
from fastapi.responses import FileResponse
from auth import verify_host
import time

from room_manager import broadcast

router = APIRouter()

# Constants: ------------------------------------------------------------------------------------
MAX_FILE_SIZE = 100 * 1000 * 1000  # 100 MB
CHUNK_SIZE = 1024 * 1024  # 1 MiB

UPLOAD_DIR = Path(__file__).resolve().parent.parent / "uploads"
UPLOAD_DIR.mkdir(exist_ok=True)

#-------------------------------- End of Constants -------------------------------------------------

# This endpoint allows the host to upload a video file to the server.
@router.post("/rooms/{room_id}/videos", status_code=status.HTTP_201_CREATED)
async def upload_file(file: UploadFile, room: dict = Depends(verify_host)):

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

    room["video_id"] = str(video_id)
    room["position"] = 0.0
    room["is_playing"] = False
    room["last_updated"] = time.monotonic()
    
    await broadcast(room, {"type": "video_selected","video_id": str(video_id)})

    return {"video_id": str(video_id), 
            "original_filename": file.filename, 
            "stored_filename": stored_file_name,
            "content_type": file.content_type,
            "size": file.size
            }

# Streaming endpoint for the uploaded video
@router.get("/videos/{video_id}/stream")
async def stream_video(video_id: uuid.UUID):
    file_path = UPLOAD_DIR / f"{video_id}.mp4"

    if not file_path.is_file():
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Video not found"
        )

    return FileResponse(file_path, media_type="video/mp4")
