"""
Chart vision API routes for live desktop reading and screenshot analysis.
"""
import os

from fastapi import APIRouter, File, UploadFile
from pydantic import BaseModel
from typing import Dict, Optional

from app.services.vision_engine import vision_engine
from app.core.realtime_bus import realtime_bus
from app.core.websocket import ws_manager

router = APIRouter(prefix="/vision", tags=["Chart Vision"])
IS_DESKTOP_RUNTIME = os.getenv("NEUROTRADE_DESKTOP") == "1"


async def _publish_channel(channel: str, payload: Dict):
    if IS_DESKTOP_RUNTIME:
        await ws_manager.broadcast(payload, channel)
        return

    published = await realtime_bus.publish(channel, payload)
    if not published:
        await ws_manager.broadcast(payload, channel)


async def _publish_vision_frame(payload: Dict):
    await _publish_channel("vision", payload)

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
    await _publish_channel("signals", signal_payload)


vision_engine.set_stream_publisher(_publish_vision_frame)


class LiveReadingRequest(BaseModel):
    mode: str = "active_window"
    monitor: int = 1
    region: Optional[Dict] = None
    stream_interval_seconds: float = 0.25
    symbol: Optional[str] = None
    timeframe: Optional[str] = None
    strategy_mode: str = "scalping"
    ocr_interval_frames: int = 2
    yolo_interval_frames: int = 3
    performance_mode: str = "balanced"
    adaptive_frame_skip: bool = True
    idle_mode_enabled: bool = True
    max_processing_latency_ms: float = 320.0
    inference_timeout_seconds: float = 8.0


class VisionRuntimeConfig(BaseModel):
    performance_mode: Optional[str] = None
    adaptive_frame_skip: Optional[bool] = None
    idle_mode_enabled: Optional[bool] = None
    stream_interval_seconds: Optional[float] = None
    ocr_interval_frames: Optional[int] = None
    yolo_interval_frames: Optional[int] = None
    max_processing_latency_ms: Optional[float] = None
    inference_timeout_seconds: Optional[float] = None


@router.get("/status")
async def get_vision_status():
    return vision_engine.status()


@router.post("/start")
async def start_live_reading(payload: LiveReadingRequest):
    result = await vision_engine.start(payload.model_dump())
    await _publish_channel("vision", {"type": "vision_started", "config": payload.model_dump(), "result": result})
    return result


@router.post("/config")
async def update_live_config(payload: VisionRuntimeConfig):
    config = {key: value for key, value in payload.model_dump().items() if value is not None}
    result = await vision_engine.update_config(config)
    await _publish_channel("vision", {"type": "vision_config_updated", "config": config, "result": result})
    return result


@router.post("/stop")
async def stop_live_reading():
    result = await vision_engine.stop()
    await _publish_channel("vision", {"type": "vision_stopped", "result": result})
    return result


@router.get("/snapshot")
async def analyze_snapshot():
    result = await vision_engine.next_signal()
    await _publish_channel("vision", {"type": "vision_snapshot", "payload": result})
    return result


@router.post("/analyze-upload")
async def analyze_upload(file: UploadFile = File(...)):
    image_bytes = await file.read()
    result = await vision_engine.analyze_image_bytes(image_bytes, filename=file.filename or "upload")
    await _publish_channel("vision", {"type": "vision_upload_analysis", "filename": file.filename or "upload", "payload": result})
    return result
