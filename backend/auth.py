import secrets

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials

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