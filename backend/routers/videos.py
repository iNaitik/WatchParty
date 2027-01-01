from fastapi import APIRouter, UploadFile, HTTPException, status, Depends
from pathlib import Path
import aiofiles, time, uuid
from fastapi.responses import FileResponse
from sqlalchemy.ext.asyncio import AsyncSession

from dependencies import get_current_user_from_cookie, get_current_user
from room_manager import rooms, broadcast
from database import get_db
from models import Room, RoomMembership, User, Video
from storage import UPLOAD_DIR


router = APIRouter()

# Constants: ------------------------------------------------------------------------------------
MAX_FILE_SIZE = 100 * 1000 * 1000  # 100 MB
CHUNK_SIZE = 1024 * 1024  # 1 MiB

#-------------------------------- End of Constants -------------------------------------------------

# This endpoint allows the host to upload a video file to the server.
@router.post("/rooms/{room_id}/videos",
             status_code=status.HTTP_201_CREATED)
async def upload_file(room_id: uuid.UUID, file: UploadFile,
    current_user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):

    db_room = await db.get(Room, room_id)  # Ensure the room exists; if not, raise a 404 error
    if not db_room:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Room not found")

    if db_room.created_by != current_user.user_id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Only the host can upload videos")
    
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

    db_video = Video(
        video_id=video_id,
        uploaded_by=current_user.user_id,
        room_id=room_id,
        original_filename=file.filename,
        file_size=file.size
    )
    try:
        db.add(db_video)
        await db.flush()

        db_room.current_video_id = video_id

        await db.commit()

    except Exception:
        await db.rollback()
        file_path.unlink(missing_ok=True)
        raise

    room = rooms.get(str(room_id))
    
    if room is not None:
        room["video_id"] = str(video_id)
        room["position"] = 0.0
        room["is_playing"] = False
        room["last_updated"] = time.monotonic()

        await broadcast(room, {
            "type": "video_selected",
            "video_id": str(video_id)
        })

# Streaming endpoint for the uploaded video
@router.get("/videos/{video_id}/stream")
async def stream_video(
    video_id: uuid.UUID,
    current_user: User = Depends(get_current_user_from_cookie),
    db: AsyncSession = Depends(get_db)
):
    video = await db.get(Video, video_id)

    if video is None:
        raise HTTPException(
            status_code=404,
            detail="Video not found"
        )

    membership = await db.get(
        RoomMembership,
        (video.room_id, current_user.user_id)
    )

    if membership is None:
        raise HTTPException(
            status_code=403,
            detail="Access denied"
        )

    file_path = UPLOAD_DIR / f"{video_id}.mp4"

    if not file_path.is_file():
        raise HTTPException(
            status_code=404,
            detail="Video file not found"
        )

    return FileResponse(
        file_path,
        media_type="video/mp4"
    )