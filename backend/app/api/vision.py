"""
Chart vision API routes for live desktop reading and screenshot analysis.
"""
from fastapi import APIRouter, File, UploadFile
from pydantic import BaseModel
from typing import Dict, Optional

from app.services.vision_engine import vision_engine

router = APIRouter(prefix="/vision", tags=["Chart Vision"])


class LiveReadingRequest(BaseModel):
    mode: str = "screen"
    monitor: int = 1
    region: Optional[Dict] = None


@router.get("/status")
async def get_vision_status():
    return vision_engine.status()


@router.post("/start")
async def start_live_reading(payload: LiveReadingRequest):
    return await vision_engine.start(payload.model_dump())


@router.post("/stop")
async def stop_live_reading():
    return await vision_engine.stop()


@router.get("/snapshot")
async def analyze_snapshot():
    return await vision_engine.next_signal()


@router.post("/analyze-upload")
async def analyze_upload(file: UploadFile = File(...)):
    image_bytes = await file.read()
    return await vision_engine.analyze_image_bytes(image_bytes, filename=file.filename or "upload")
