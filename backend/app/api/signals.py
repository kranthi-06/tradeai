"""
NeuroTrade AI — AI Signal API Routes
"""
from fastapi import APIRouter, Query, HTTPException
from app.services.ai_signals import ai_signal_service
from app.services.technical_analysis import technical_service
from app.services.market_data import market_service
import pandas as pd

router = APIRouter(prefix="/signals", tags=["AI Signals"])


@router.get("/generate/{symbol}")
async def generate_signal(
    symbol: str,
    timeframe: str = Query("1d", pattern="^(1m|5m|15m|1h|4h|1d)$"),
):
    """Generate AI trading signal for a stock."""
    # Fetch market data
    market_data = await market_service.get_stock_data(symbol, timeframe)
    if "error" in market_data:
        raise HTTPException(status_code=404, detail=market_data["error"])

    # Build DataFrame for technical analysis
    df = pd.DataFrame(market_data["data"])
    df.columns = [c.lower() for c in df.columns]

    # Calculate indicators
    indicators = technical_service.calculate_indicators(df)
    if "error" in indicators:
        raise HTTPException(status_code=500, detail=indicators["error"])

    indicators["last_price"] = market_data["last_price"]

    # Generate AI signal
    signal = await ai_signal_service.generate_signal(indicators, sentiment_score=0.65)

    return {
        "symbol": symbol,
        "timeframe": timeframe,
        "signal": signal,
        "indicators": indicators,
        "market_data": {
            "last_price": market_data["last_price"],
            "change": market_data["change"],
            "change_percent": market_data["change_percent"],
            "volume": market_data["volume"],
        },
    }


@router.get("/indicators/{symbol}")
async def get_indicators(
    symbol: str,
    timeframe: str = Query("1d", pattern="^(1m|5m|15m|1h|4h|1d)$"),
):
    """Get technical indicators for a stock."""
    market_data = await market_service.get_stock_data(symbol, timeframe)
    if "error" in market_data:
        raise HTTPException(status_code=404, detail=market_data["error"])

    df = pd.DataFrame(market_data["data"])
    df.columns = [c.lower() for c in df.columns]

    indicators = technical_service.calculate_indicators(df)
    return {"symbol": symbol, "timeframe": timeframe, "indicators": indicators}
