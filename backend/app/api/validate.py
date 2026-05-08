"""
NeuroTrade AI — Production validation endpoints.
Hard checks that all live modules are operational (no demo/fallback paths).
"""
from __future__ import annotations

import time
from typing import Any, Dict

from fastapi import APIRouter, HTTPException, Query

from app.core.config import settings
from app.core.database import ping_db
from app.core.realtime_bus import realtime_bus
from app.services.sentiment_service import sentiment_service
from app.services.signal_fusion import signal_fusion_service
from app.services.vision_engine import vision_engine

router = APIRouter(prefix="/validate", tags=["Validation"])


def _required_env_status() -> Dict[str, Any]:
    required = {
        "MONGODB_URI": bool(settings.MONGODB_URI),
        "REDIS_URL": bool(settings.REDIS_URL),
        "JWT_SECRET": bool(settings.JWT_SECRET),
        "GROQ_API_KEY": bool(settings.GROQ_API_KEY),
        "NEWS_API_KEY": bool(settings.NEWS_API_KEY),
    }
    return {
        "required": required,
        "ok": all(required.values()),
    }


@router.get("/startup")
async def validate_startup():
    """
    Fast validation: env + Mongo ping + Redis ping + FinBERT load + YOLO weights present.
    """
    t0 = time.perf_counter()
    env = _required_env_status()
    if not env["ok"]:
        raise HTTPException(status_code=500, detail={"error": "Missing required env", **env})

    mongo_ok = await ping_db()
    redis_ok = await realtime_bus.ping()

    # FinBERT is required: force-load
    try:
        sentiment_service._ensure_finbert()
        finbert_ok = True
    except Exception as exc:
        finbert_ok = False
        finbert_error = str(exc)

    vision_status = vision_engine.status()
    vision_ok = bool(vision_status.get("capabilities", {}).get("opencv")) and bool(vision_status.get("capabilities", {}).get("yolov8")) and bool(vision_status.get("capabilities", {}).get("custom_weights"))

    elapsed_ms = round((time.perf_counter() - t0) * 1000, 2)
    payload = {
        "ok": bool(env["ok"] and mongo_ok and redis_ok and finbert_ok and vision_ok),
        "elapsed_ms": elapsed_ms,
        "env": env,
        "services": {
            "mongodb": mongo_ok,
            "redis": redis_ok,
            "finbert": finbert_ok,
            "vision_runtime": vision_ok,
        },
        "vision": {
            "capabilities": vision_status.get("capabilities", {}),
            "last_error": vision_status.get("last_error"),
        },
    }
    if not finbert_ok:
        payload["services"]["finbert_error"] = finbert_error
    return payload


@router.get("/fusion")
async def validate_fusion(
    symbol: str = Query("RELIANCE.NS"),
    timeframe: str = Query("1d"),
):
    """
    Deep validation: runs end-to-end fused signal generation.
    This exercises: market ingestion + technicals + multi-source news + FinBERT + signal engine + Mongo persistence.
    """
    t0 = time.perf_counter()
    fused = await signal_fusion_service.generate_unified_signal(symbol, timeframe=timeframe, source="validate")
    if "error" in fused:
        raise HTTPException(status_code=500, detail={"error": fused["error"], "symbol": symbol, "timeframe": timeframe})
    elapsed_ms = round((time.perf_counter() - t0) * 1000, 2)
    return {
        "ok": True,
        "elapsed_ms": elapsed_ms,
        "symbol": symbol,
        "timeframe": timeframe,
        "signal": fused.get("signal_payload", {}),
        "quality": fused.get("quality", {}),
        "sentiment": fused.get("sentiment", {}),
    }


@router.get("/realtime")
async def validate_realtime(timeout_seconds: float = Query(2.5, ge=0.5, le=10.0)):
    """
    Validates Redis pub/sub loopback for realtime engine reliability.
    """
    t0 = time.perf_counter()
    ok = await realtime_bus.validate_loopback(timeout_seconds=timeout_seconds)
    elapsed_ms = round((time.perf_counter() - t0) * 1000, 2)
    if not ok:
        raise HTTPException(status_code=500, detail={"error": "Redis pub/sub loopback failed", "elapsed_ms": elapsed_ms})
    return {"ok": True, "elapsed_ms": elapsed_ms}

