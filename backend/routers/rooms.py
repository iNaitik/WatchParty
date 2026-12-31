from dbm import error
import secrets
from sqlite3 import IntegrityError
from sqlalchemy import select

from fastapi import APIRouter, Depends, HTTPException, status
from auth import get_current_user
from sqlalchemy.ext.asyncio import AsyncSession

from models import Room, RoomMembership, User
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

    reult = await db.execute(query)
    rooms = reult.scalars().all()

    return rooms

