"""
NeuroTrade AI — Market Data API Routes
"""
from fastapi import APIRouter, Query, HTTPException
from typing import List, Optional
from app.services.market_data import market_service
from app.services.opportunity_scanner import opportunity_scanner

router = APIRouter(prefix="/market", tags=["Market Data"])


@router.get("/ohlcv/{symbol}")
async def get_ohlcv(
    symbol: str,
    timeframe: str = Query("1d", pattern="^(1m|5m|15m|1h|4h|1d)$"),
):
    """Get OHLCV data for a stock."""
    data = await market_service.get_stock_data(symbol, timeframe)
    if "error" in data:
        raise HTTPException(status_code=404, detail=data["error"])
    return data


@router.get("/info/{symbol}")
async def get_stock_info(symbol: str):
    """Get stock information and fundamentals."""
    info = await market_service.get_stock_info(symbol)
    if "error" in info:
        raise HTTPException(status_code=404, detail=info["error"])
    return info


@router.get("/batch")
async def get_batch_prices(symbols: str = Query(..., description="Comma-separated stock symbols")):
    """Get prices for multiple stocks."""
    symbol_list = [s.strip() for s in symbols.split(",")]
    if len(symbol_list) > 20:
        raise HTTPException(status_code=400, detail="Maximum 20 symbols per request")
    return await market_service.get_multiple_stocks(symbol_list)


@router.get("/watchlist")
async def get_default_watchlist():
    """Get default watchlist with live prices."""
    default_symbols = [
        "RELIANCE.NS", "TCS.NS", "INFY.NS", "HDFCBANK.NS",
        "ICICIBANK.NS", "WIPRO.NS", "SBIN.NS", "BHARTIARTL.NS",
    ]
    return await market_service.get_multiple_stocks(default_symbols)


@router.get("/opportunities")
async def get_market_opportunities(symbols: Optional[str] = Query(None, description="Optional comma-separated stock symbols")):
    """Get AI-ranked stock opportunities from free-source compatible inputs."""
    universe = [symbol.strip() for symbol in symbols.split(",")] if symbols else None
    return await opportunity_scanner.scan(universe)
