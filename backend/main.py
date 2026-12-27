from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi import Depends
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db
from routers import rooms, videos, websockets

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

@app.get("/")
async def read_root():
    return {"message": "WatchParty API is running"}

@app.get("/health")
async def health_check():
    return {"status": "healthy"}

app.include_router(rooms.router)
app.include_router(videos.router)
app.include_router(websockets.router)
