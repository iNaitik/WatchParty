import asyncio
import jwt
from datetime import datetime, timedelta, timezone
from uuid import UUID
from jwt.exceptions import InvalidTokenError
from config import settings
from pwdlib import PasswordHash

password_hasher = PasswordHash.recommended()
DUMMY_PASSWORD_HASH = password_hasher.hash("watchparty-dummy-password")  # Valid hash for timing attack prevention

async def hash_password(password: str) -> str:
    return await asyncio.to_thread(
        password_hasher.hash, password
    )


async def verify_password(password: str, hashed_password: str) -> bool:
    return await asyncio.to_thread(
        password_hasher.verify, password, hashed_password
    )

def create_access_token(user_id: UUID) -> str:

    expire = datetime.now(timezone.utc) + timedelta(
        minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES
    )

    payload = {
        "sub": str(user_id),
        "exp": expire
    }

    token = jwt.encode(payload,settings.JWT_SECRET_KEY,algorithm=settings.JWT_ALGORITHM)

    return token

def decode_access_token(token: str) -> dict | None:
    try:
        payload = jwt.decode(
            token,
            settings.JWT_SECRET_KEY,
            algorithms=[settings.JWT_ALGORITHM],
            options={"require": ["sub", "exp"]}
        )

        return payload

    except InvalidTokenError:
        return None