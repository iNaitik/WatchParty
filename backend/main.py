from fastapi import FastAPI,UploadFile, HTTPException, status
from pathlib import Path
import uuid, aiofiles

app = FastAPI(title="WatchParty API")

MAX_FILE_SIZE = 100 * 1000 * 1000  # 100 MB
CHUNK_SIZE = 1024 * 1024  # 1 MB

UPLOAD_DIR = Path(__file__).resolve().parent / "uploads"
UPLOAD_DIR.mkdir(exist_ok=True)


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
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="File size exceeds the maximum limit of 100 MB"
        )

    if file.content_type != "video/mp4":
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Invalid content type. Only MP4 files are allowed"
        )

    
    stored_file_name = f"{uuid.uuid4()}.mp4"

    file_path = UPLOAD_DIR / stored_file_name

    try:
        async with aiofiles.open(file_path, "wb") as destination:
            while True:
                chunk = await file.read(CHUNK_SIZE)
                if not chunk:
                    break
                await destination.write(chunk)

    except OSError:
        file_path.unlink(missing_ok=True)
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Error occurred while uploading file"
        )

    return {"original_filename": file.filename, 
            "stored_filename": stored_file_name,
            "content_type": file.content_type,
            "size": file.size
            }

