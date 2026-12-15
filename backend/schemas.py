from pydantic import BaseModel, Field, ValidationError
from typing import Literal

class PlaybackEvent(BaseModel):
    type: Literal["play", "pause", "seek"]
    position: float = Field(ge=0, allow_inf_nan=False)  # Position in seconds, must be non-negative

class ChatMessage(BaseModel):
    type: Literal["chat"]
    message: str = Field(..., min_length=1, max_length=500)