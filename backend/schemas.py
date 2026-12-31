import uuid
from datetime import datetime
from pydantic import BaseModel, Field, ConfigDict, EmailStr
from typing import Literal

class PlaybackEvent(BaseModel):
    type: Literal["play", "pause", "seek"]
    position: float = Field(ge=0, allow_inf_nan=False)  # Position in seconds, must be non-negative

class ChatMessage(BaseModel):
    type: Literal["chat"]
    message: str = Field(..., min_length=1, max_length=500)

# User schemas
class UserCreate(BaseModel):
    username: str = Field (min_length=3, max_length=50)
    email: EmailStr = Field (max_length=255)
    password: str = Field (min_length=8, max_length=128)
    
class UserResponse(BaseModel):
    user_id: uuid.UUID
    username: str
    email: EmailStr
    created_at: datetime
    model_config = ConfigDict(from_attributes=True)

class UserLogin(BaseModel):
    email: EmailStr
    password: str

class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"

# Room schemas
class RoomCreate(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)
    room_name: str = Field(min_length=1, max_length=100)

class RoomResponse(BaseModel):
    room_id: uuid.UUID
    room_name: str
    room_code: str
    created_by: uuid.UUID
    created_at: datetime
    current_video_id: uuid.UUID | None = None
    model_config = ConfigDict(from_attributes=True)

# Authentication event schema for WebSocket connections
class AuthEvent(BaseModel):
    type: Literal["auth"]
    token: str = Field(min_length=1)