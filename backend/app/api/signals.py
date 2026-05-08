"""
NeuroTrade AI — AI Signal API Routes
"""
from fastapi import APIRouter, Query, HTTPException
from app.services.technical_analysis import technical_service
from app.services.market_data import market_service
from app.services.groq_service import groq_service
from app.services.signal_fusion import signal_fusion_service
from app.core.realtime_bus import realtime_bus

router = APIRouter(prefix="/signals", tags=["AI Signals"])


@router.get("/generate/{symbol}")
async def generate_signal(
    symbol: str,
    timeframe: str = Query("1d"),
):
    """Generate unified trading signal (technical + sentiment + vision-ready)."""
    fused = await signal_fusion_service.generate_unified_signal(symbol, timeframe=timeframe, source="api")
    if "error" in fused:
        raise HTTPException(status_code=400, detail=fused["error"])

    signal = fused.get("signal_payload", {})
    indicators = fused.get("indicators", {})

    # Get AI explanation from Groq
    explain_data = {
        "signal": signal.get("signal"),
        "confidence": signal.get("confidence"),
        "trend": signal.get("trend"),
        "rsi": indicators.get("rsi"),
        "macd_histogram": indicators.get("macd", {}).get("histogram"),
        "candle_patterns": signal.get("candle_patterns", []),
        "reasons": signal.get("reasons", []),
        "risk_level": signal.get("risk_level"),
    }
    ai_explanation = await groq_service.explain_signal(explain_data)

    signal["ai_explanation"] = ai_explanation
    fused["signal_payload"] = signal
    fused["signal"] = signal

    # Authoritative unified realtime envelope
    await realtime_bus.publish("signals", fused)
    return fused


@router.get("/indicators/{symbol}")
async def get_indicators(
    symbol: str,
    timeframe: str = Query("1d"),
):
    """Get technical indicators for a stock."""
    data = await market_service.get_stock_data(symbol, timeframe)
    if "error" in data:
        raise HTTPException(status_code=400, detail=data["error"])

    indicators = technical_service.calculate_all(data.get("data", []))
    indicators["symbol"] = symbol
    indicators["timeframe"] = timeframe
    indicators["last_price"] = data.get("last_price", 0)

    return indicators


@router.get("/fused/{symbol}")
async def generate_fused_signal(
    symbol: str,
    timeframe: str = Query("1d"),
):
    """Generate and persist authoritative fused signal envelope."""
    fused = await signal_fusion_service.generate_unified_signal(symbol, timeframe=timeframe, source="api")
    if "error" in fused:
        raise HTTPException(status_code=400, detail=fused["error"])
    await realtime_bus.publish("signals", fused)
    return fused
