"""
NeuroTrade AI — Market Data API Routes
"""
from fastapi import APIRouter, Query, HTTPException
from typing import List, Optional
from app.services.market_data import market_service
from app.services.technical_analysis import technical_service
from app.services.ai_signals import ai_signal_service
from app.core.realtime_bus import realtime_bus

router = APIRouter(prefix="/market", tags=["Market Data"])


@router.get("/ohlcv/{symbol}")
async def get_ohlcv(
    symbol: str,
    timeframe: str = Query("1d", description="Timeframe: 1m, 5m, 15m, 1h, 1d"),
):
    """Get OHLCV candlestick data for a symbol."""
    data = await market_service.get_stock_data(symbol, timeframe)
    if "error" in data:
        raise HTTPException(status_code=400, detail=data["error"])
    return data


@router.get("/info/{symbol}")
async def get_stock_info(symbol: str):
    """Get stock information and fundamentals."""
    info = await market_service.get_stock_info(symbol)
    if "error" in info:
        raise HTTPException(status_code=400, detail=info["error"])
    return info


@router.get("/watchlist")
async def get_watchlist_data(
    symbols: str = Query("RELIANCE.NS,TCS.NS,INFY.NS,HDFCBANK.NS,ICICIBANK.NS,WIPRO.NS,SBIN.NS,BHARTIARTL.NS"),
):
    """Get live data for watchlist stocks."""
    symbol_list = [s.strip() for s in symbols.split(",")]
    results = await market_service.get_multiple_stocks(symbol_list)
    return {"stocks": results, "count": len(results)}


@router.get("/signal/{symbol}")
async def get_live_signal(
    symbol: str,
    timeframe: str = Query("1d"),
):
    """Get complete AI signal for a stock — market data + technical indicators + AI signal."""
    # Fetch market data
    data = await market_service.get_stock_data(symbol, timeframe)
    if "error" in data:
        raise HTTPException(status_code=400, detail=data["error"])

    # Calculate technical indicators
    indicators = technical_service.calculate_all(data.get("data", []))

    # Add last price for signal engine
    indicators["last_price"] = data.get("last_price", 0)

    # Generate AI signal
    signal = await ai_signal_service.generate_signal(indicators)

    await realtime_bus.publish("market", {
        "type": "market_signal_update",
        "symbol": symbol,
        "timeframe": timeframe,
        "price": data.get("last_price"),
        "change_percent": data.get("change_percent"),
        "signal": signal,
    })

    return {
        "symbol": symbol,
        "timeframe": timeframe,
        "price": data.get("last_price"),
        "change": data.get("change"),
        "change_percent": data.get("change_percent"),
        "signal": signal,
        "indicators": indicators,
        "candles": data.get("data", [])[-100:],  # Last 100 candles
    }
