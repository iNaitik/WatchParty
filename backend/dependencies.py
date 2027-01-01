import secrets
import select

from fastapi import Depends, HTTPException, Request, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from uuid import UUID

from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db
from models import User
from utils import decode_access_token
from room_manager import rooms

security = HTTPBearer() # Define a security scheme for bearer token authentication


# credentials: HTTPAuthorizationCredentials = Depends(security):
# this line means that the verify_host function will automatically receive the 
# credentials from the HTTP request's Authorization header, 
# thanks to FastAPI's dependency injection system. 
# The security dependency is responsible for extracting and validating the bearer token 
# from the request.

async def verify_host(
    room_id: str,
    credentials: HTTPAuthorizationCredentials = Depends(security)
):
    room = rooms.get(room_id)

    if room is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Room not found"
        )

    provided_token = credentials.credentials

    if not provided_token.isascii() or not secrets.compare_digest(
        provided_token, room["host_token"]
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid host token",
            headers={"WWW-Authenticate": "Bearer"}
        )

    return room

async def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(security),
    db: AsyncSession = Depends(get_db)) -> User:
    token = credentials.credentials
    payload = decode_access_token(token)

    if not payload:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired token",
            headers={"WWW-Authenticate": "Bearer"}
        )
    try:
        user_id = UUID(payload.get("sub"))
    except (ValueError, TypeError):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token payload",
            headers={"WWW-Authenticate": "Bearer"}
        )

    user = await db.get(User, user_id)
    # query = select(User).where(User.user_id == user_id)
    # result = await db.execute(query)
    # user = result.scalar_one_or_none()

    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="User not found"
        )

    return user



async def get_current_user_from_cookie(
    request: Request,
    db: AsyncSession = Depends(get_db)
) -> User:

    token = request.cookies.get("access_token")

    if not token:
        raise HTTPException(
            status_code=401,
            detail="Authentication required"
        )

    payload = decode_access_token(token)

    if not payload:
        raise HTTPException(
            status_code=401,
            detail="Invalid or expired token"
        )

    try:
        user_id = UUID(payload["sub"])
    except (ValueError, TypeError, KeyError):
        raise HTTPException(
            status_code=401,
            detail="Invalid token payload"
        )

    user = await db.get(User, user_id)

    if not user:
        raise HTTPException(
            status_code=401,
            detail="User not found"
        )

    return user