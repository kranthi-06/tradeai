"""
Chart vision API routes for live desktop reading and screenshot analysis.
"""
from fastapi import APIRouter, File, UploadFile
from pydantic import BaseModel
from typing import Dict, Optional

from app.services.vision_engine import vision_engine
from app.core.realtime_bus import realtime_bus
from app.core.websocket import ws_manager

router = APIRouter(prefix="/vision", tags=["Chart Vision"])


async def _publish_vision_frame(payload: Dict):
    published = await realtime_bus.publish("vision", payload)
    if not published:
        await ws_manager.broadcast(payload, "vision")

    vision_data = payload.get("vision", {})
    detected_sym = vision_data.get("detected_symbol") or vision_data.get("active_symbol")
    symbol = detected_sym or payload.get("symbol")
    signal_payload = {
        "type": "signal_update",
        "source": "vision_stream",
        "symbol": symbol,
        "timeframe": payload.get("timeframe"),
        "timestamp": payload.get("timestamp"),
        "signal_payload": payload.get("signal_payload", {}),
        "signal": payload.get("signal", {}),
        "indicators": payload.get("indicators", {}),
        "vision": vision_data,
        "quality": {
            "quality_score": payload.get("signal_payload", {}).get("confidence", 0),
            "has_vision_evidence": bool(vision_data.get("patterns")),
            "data_freshness": "live",
        },
    }
    published = await realtime_bus.publish("signals", signal_payload)
    if not published:
        await ws_manager.broadcast(signal_payload, "signals")


vision_engine.set_stream_publisher(_publish_vision_frame)


class LiveReadingRequest(BaseModel):
    mode: str = "active_window"
    monitor: int = 1
    region: Optional[Dict] = None
    stream_interval_seconds: float = 0.25
    symbol: Optional[str] = None
    timeframe: Optional[str] = None
    ocr_interval_frames: int = 2
    yolo_interval_frames: int = 3


@router.get("/status")
async def get_vision_status():
    return vision_engine.status()


@router.post("/start")
async def start_live_reading(payload: LiveReadingRequest):
    result = await vision_engine.start(payload.model_dump())
    await realtime_bus.publish("vision", {"type": "vision_started", "config": payload.model_dump(), "result": result})
    return result


@router.post("/stop")
async def stop_live_reading():
    result = await vision_engine.stop()
    await realtime_bus.publish("vision", {"type": "vision_stopped", "result": result})
    return result


@router.get("/snapshot")
async def analyze_snapshot():
    result = await vision_engine.next_signal()
    await realtime_bus.publish("vision", {"type": "vision_snapshot", "payload": result})
    return result


@router.post("/analyze-upload")
async def analyze_upload(file: UploadFile = File(...)):
    image_bytes = await file.read()
    result = await vision_engine.analyze_image_bytes(image_bytes, filename=file.filename or "upload")
    await realtime_bus.publish("vision", {"type": "vision_upload_analysis", "filename": file.filename or "upload", "payload": result})
    return result
