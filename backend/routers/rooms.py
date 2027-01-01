import secrets
from sqlite3 import IntegrityError
from sqlalchemy import select
from uuid import UUID
from storage import UPLOAD_DIR
from room_manager import disconnect_room, disconnect_user

from fastapi import APIRouter, Depends, HTTPException, status
from dependencies import get_current_user
from sqlalchemy.ext.asyncio import AsyncSession
from room_manager import disconnect_room

from models import Room, RoomMembership, User, Video
from schemas import RoomCreate, RoomResponse
from database import get_db

router = APIRouter()

@router.post("/rooms", status_code=status.HTTP_201_CREATED, response_model=RoomResponse)
async def create_room(data: RoomCreate, current_user: User = Depends(get_current_user), 
                      db: AsyncSession = Depends(get_db)):
    characters = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"
    # Ensure the generated room code is unique
    while True:
        room_code = ''.join(secrets.choice(characters) for _ in range(6))

        query = select(Room.room_code).where(
            Room.room_code == room_code
        )

        result = await db.execute(query)

        if result.scalar_one_or_none() is None:
            break

    room = Room(room_name=data.room_name, 
                created_by=current_user.user_id, 
                room_code=room_code)

    try:
        db.add(room)
        await db.flush()

        room_membership = RoomMembership(
            room_id=room.room_id,
            user_id=current_user.user_id
        )

        db.add(room_membership)
        await db.commit()

    except Exception:
        await db.rollback()
        raise

    await db.refresh(room)

    return room

    # This cleanup is schduled for the conditon when the room is created but user didnt join 
    # it instead it closes its window or navigates away from the page. 
    # In that case the room will be deleted after ROOM_TIMEOUT seconds of inactivity.
    # room["cleanup_task"] = asyncio.create_task(cleanup_room(room_id, room))

#Join Room
@router.post("/rooms/{room_code}/join", response_model=RoomResponse)
async def join_room(room_code: str, current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)):

    query = select(Room).where(Room.room_code == room_code)
    result = await db.execute(query)
    db_room = result.scalar_one_or_none()

    if not db_room:
        raise HTTPException(status_code=404, detail="Room not found")

    existing_membership = await db.get(RoomMembership,
                                       (db_room.room_id, current_user.user_id))

    if existing_membership:
        return db_room  # User is already a member of the room
    
    room_membership = RoomMembership(
        room_id=db_room.room_id,
        user_id=current_user.user_id
    )

    db.add(room_membership)
    try:
        await db.commit()

    except IntegrityError as error:
        await db.rollback()

        if getattr(error.orig, "sqlstate", None) == "23505":
            await db.refresh(db_room)
            return db_room
        raise

    return db_room

# Get rooms created by the current user
@router.get("/rooms/me", response_model=list[RoomResponse])
async def get_my_rooms(
    current_user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db)
):
    query = (
        select(Room)
        .join(RoomMembership, Room.room_id == RoomMembership.room_id)
        .where(RoomMembership.user_id == current_user.user_id)
    )

    result = await db.execute(query)
    rooms = result.scalars().all()

    return rooms

#Leave Room
@router.delete("/rooms/{room_id}/members/me",status_code=status.HTTP_204_NO_CONTENT)
async def leave_room(room_id: UUID,
    current_user: User = Depends(get_current_user),db: AsyncSession = Depends(get_db)):

    db_room = await db.get(Room, room_id)

    if not db_room:
        raise HTTPException(status_code=404, detail="Room not found")
    
    if db_room.created_by == current_user.user_id:
        raise HTTPException(status_code=403, detail="Room creators cannot leave their own rooms")

    membership = await db.get(RoomMembership, (room_id, current_user.user_id))

    if not membership:
        raise HTTPException(status_code=404, detail="User is not a member of the room")

    await db.delete(membership)
    await db.commit()
    await disconnect_user(str(room_id), current_user.user_id)

# Delete Room
@router.delete("/rooms/{room_id}",status_code=status.HTTP_204_NO_CONTENT)
async def delete_room(room_id: UUID,
                      current_user: User = Depends(get_current_user),
                      db: AsyncSession = Depends(get_db)):
    db_room = await db.get(Room, room_id)
    query = select(Video.video_id).where(Video.room_id == room_id)

    result = await db.execute(query)
    video_ids = result.scalars().all()

    if not db_room:
        raise HTTPException(status_code=404, detail="Room not found")

    if db_room.created_by != current_user.user_id:
        raise HTTPException(status_code=403, detail="Only the room creator can delete the room")

    query = select(Video.video_id).where(Video.room_id == room_id)

    result = await db.execute(query)
    video_ids = result.scalars().all()

    await db.delete(db_room)
    await db.commit()
    await disconnect_room(str(room_id))

    for video_id in video_ids:
        file_path = UPLOAD_DIR / f"{video_id}.mp4"
        file_path.unlink(missing_ok=True)
    