"""
NeuroTrade AI — Authentication API Routes
"""
from fastapi import APIRouter, HTTPException, status
from pydantic import BaseModel, EmailStr
from app.core.security import get_password_hash, verify_password, create_access_token

router = APIRouter(prefix="/auth", tags=["Authentication"])


class RegisterRequest(BaseModel):
    email: str
    username: str
    password: str
    full_name: str = ""


class LoginRequest(BaseModel):
    email: str
    password: str


# In-memory user store (replace with database in production)
_users_db = {}


@router.post("/register")
async def register(req: RegisterRequest):
    """Register a new user."""
    if req.email in _users_db:
        raise HTTPException(status_code=400, detail="Email already registered")

    _users_db[req.email] = {
        "email": req.email,
        "username": req.username,
        "full_name": req.full_name,
        "hashed_password": get_password_hash(req.password),
    }

    token = create_access_token(data={"sub": req.email, "email": req.email})
    return {"access_token": token, "token_type": "bearer", "user": {"email": req.email, "username": req.username}}


@router.post("/login")
async def login(req: LoginRequest):
    """Login and get access token."""
    user = _users_db.get(req.email)
    if not user or not verify_password(req.password, user["hashed_password"]):
        raise HTTPException(status_code=401, detail="Invalid credentials")

    token = create_access_token(data={"sub": req.email, "email": req.email})
    return {"access_token": token, "token_type": "bearer", "user": {"email": user["email"], "username": user["username"]}}


@router.get("/health")
async def health_check():
    """API health check."""
    return {"status": "healthy", "service": "NeuroTrade AI"}
