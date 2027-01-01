from fastapi import APIRouter, Depends, HTTPException, status, Response
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from models import User
from database import get_db
from schemas import UserCreate, UserResponse, UserLogin, TokenResponse
from sqlalchemy.exc import IntegrityError
from utils import DUMMY_PASSWORD_HASH, hash_password, verify_password, create_access_token
from dependencies import get_current_user


router = APIRouter(prefix="/auth", tags=["Authentication"])

@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
async def register(user: UserCreate, db: AsyncSession = Depends(get_db)):

    query = select(User).where(User.email == user.email)
    result = await db.execute(query)
    existing_user = result.scalar_one_or_none()
    if existing_user:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, 
                            detail="Email already registered")
    hashed_password = await hash_password(user.password)
    new_user = User(username=user.username, email=user.email, password_hash=hashed_password)
    
    db.add(new_user)
    try:
        await db.commit()
    except IntegrityError as error:
        await db.rollback()

        if getattr(error.orig, "sqlstate", None) == "23505": # Unique violation error code for PostgreSQL
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="A unique value already exists."
            ) from error

        raise

    await db.refresh(new_user)

    return new_user

@router.post("/login", response_model=TokenResponse)
async def login(credentials: UserLogin, response: Response,
                db: AsyncSession = Depends(get_db)):
    
    query = select(User).where(User.email == credentials.email)
    result = await db.execute(query)
    user = result.scalar_one_or_none()

    password_hash = user.password_hash if user else DUMMY_PASSWORD_HASH #Use a dummy hash if the user doesn't exist to prevent timing attacks

    is_valid = await verify_password(credentials.password, password_hash)

    if not user or not is_valid:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, 
                            detail="Invalid email or password")
    
    token = create_access_token(user.user_id)

    response.set_cookie(
        key="access_token",
        value=token,
        httponly=True,
        secure=False,
        samesite="lax",
        path="/"
    )

    return TokenResponse(access_token=token, token_type="bearer")

@router.get("/me", response_model=UserResponse)
async def get_me(current_user: User = Depends(get_current_user)):
    return current_user

@router.post("/logout", status_code=status.HTTP_204_NO_CONTENT)
async def logout(response: Response):
    response.delete_cookie(
        key="access_token",
        path="/"
    )