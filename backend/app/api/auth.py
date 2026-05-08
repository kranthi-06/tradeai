"""
NeuroTrade AI — Authentication API Routes (MongoDB-backed)
"""
from datetime import datetime, timezone, timedelta
import hashlib
import secrets
from bson import ObjectId
from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel, Field
from app.core.security import (
    get_password_hash,
    verify_password,
    create_access_token,
    decode_access_token,
    get_current_user,
    oauth2_scheme,
)
from app.core.database import get_collection
from app.core.config import settings

router = APIRouter(prefix="/auth", tags=["Authentication"])


class RegisterRequest(BaseModel):
    email: str
    username: str
    password: str
    full_name: str = ""


class LoginRequest(BaseModel):
    email: str
    password: str


class ApiKeyCreateRequest(BaseModel):
    name: str = Field(min_length=3, max_length=80)


@router.post("/register")
async def register(request: RegisterRequest):
    """Register a new user."""
    users = get_collection("users")

    # Check if user exists
    existing = await users.find_one({"$or": [{"email": request.email}, {"username": request.username}]})
    if existing:
        raise HTTPException(status_code=400, detail="User already exists with this email or username")

    # Create user
    user_doc = {
        "email": request.email,
        "username": request.username,
        "hashed_password": get_password_hash(request.password),
        "full_name": request.full_name,
        "is_active": True,
        "is_admin": False,
        "created_at": datetime.now(timezone.utc),
        "updated_at": datetime.now(timezone.utc),
        "watchlist": [],
        "settings": {"theme": "dark", "notifications": True},
    }

    result = await users.insert_one(user_doc)

    # Generate token
    token = create_access_token({"sub": str(result.inserted_id), "email": request.email})
    payload = decode_access_token(token)
    sessions = get_collection("sessions")
    await sessions.insert_one({
        "user_id": str(result.inserted_id),
        "jti": payload.get("jti"),
        "email": request.email,
        "created_at": datetime.now(timezone.utc),
        "expires_at": datetime.now(timezone.utc) + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES),
        "revoked": False,
        "last_seen_at": datetime.now(timezone.utc),
    })

    return {
        "message": "User registered successfully",
        "token": token,
        "user": {"email": request.email, "username": request.username, "full_name": request.full_name},
    }


@router.post("/login")
async def login(request: LoginRequest):
    """Login and get JWT token."""
    users = get_collection("users")

    user = await users.find_one({"email": request.email})
    if not user:
        raise HTTPException(status_code=401, detail="Invalid email or password")

    if not verify_password(request.password, user["hashed_password"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")

    token = create_access_token({"sub": str(user["_id"]), "email": user["email"]})
    payload = decode_access_token(token)
    sessions = get_collection("sessions")
    await sessions.insert_one({
        "user_id": str(user["_id"]),
        "jti": payload.get("jti"),
        "email": user["email"],
        "created_at": datetime.now(timezone.utc),
        "expires_at": datetime.now(timezone.utc) + timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES),
        "revoked": False,
        "last_seen_at": datetime.now(timezone.utc),
    })

    return {
        "token": token,
        "user": {
            "email": user["email"],
            "username": user["username"],
            "full_name": user.get("full_name", ""),
        },
    }


@router.post("/logout")
async def logout(current_user=Depends(get_current_user), token: str = Depends(oauth2_scheme)):
    """Revoke current JWT session."""
    payload = decode_access_token(token)
    jti = payload.get("jti")
    if not jti:
        raise HTTPException(status_code=400, detail="Invalid token")
    sessions = get_collection("sessions")
    await sessions.update_one(
        {"jti": jti},
        {"$set": {"revoked": True, "revoked_at": datetime.now(timezone.utc)}},
    )
    return {"message": "Logged out successfully"}


@router.get("/me")
async def me(current_user=Depends(get_current_user)):
    """Get profile for authenticated user."""
    if not ObjectId.is_valid(current_user["user_id"]):
        raise HTTPException(status_code=400, detail="Invalid user id in token")
    users = get_collection("users")
    user = await users.find_one({"_id": ObjectId(current_user["user_id"])})
    if not user:
        raise HTTPException(status_code=404, detail="User not found")
    return {
        "user": {
            "id": str(user["_id"]),
            "email": user.get("email"),
            "username": user.get("username"),
            "full_name": user.get("full_name", ""),
            "is_active": user.get("is_active", False),
            "created_at": user.get("created_at"),
        }
    }


@router.post("/api-keys")
async def create_api_key(request: ApiKeyCreateRequest, current_user=Depends(get_current_user)):
    """Create per-user API key, stored hashed in MongoDB."""
    raw_key = f"nta_{secrets.token_urlsafe(32)}"
    key_hash = hashlib.sha256(raw_key.encode("utf-8")).hexdigest()
    keys = get_collection("user_api_keys")
    existing = await keys.find_one({"user_id": current_user["user_id"], "name": request.name})
    if existing:
        raise HTTPException(status_code=400, detail="API key name already exists")
    await keys.insert_one({
        "user_id": current_user["user_id"],
        "name": request.name,
        "key_hash": key_hash,
        "key_prefix": raw_key[:10],
        "created_at": datetime.now(timezone.utc),
        "revoked": False,
    })
    return {
        "name": request.name,
        "key": raw_key,
        "message": "Store this key now; it will not be shown again.",
    }


@router.get("/api-keys")
async def list_api_keys(current_user=Depends(get_current_user)):
    """List user's API key metadata."""
    keys = get_collection("user_api_keys")
    cursor = keys.find({"user_id": current_user["user_id"]}, {"key_hash": 0}).sort("created_at", -1)
    items = []
    async for doc in cursor:
        doc["id"] = str(doc.pop("_id"))
        items.append(doc)
    return {"items": items}


@router.delete("/api-keys/{key_id}")
async def revoke_api_key(key_id: str, current_user=Depends(get_current_user)):
    """Revoke user API key."""
    if not ObjectId.is_valid(key_id):
        raise HTTPException(status_code=400, detail="Invalid key id")
    keys = get_collection("user_api_keys")
    result = await keys.update_one(
        {"_id": ObjectId(key_id), "user_id": current_user["user_id"]},
        {"$set": {"revoked": True, "revoked_at": datetime.now(timezone.utc)}},
    )
    if result.matched_count == 0:
        raise HTTPException(status_code=404, detail="API key not found")
    return {"message": "API key revoked"}
