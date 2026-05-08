"""
NeuroTrade AI — Opportunities API Routes
"""
from fastapi import APIRouter, Query
from typing import List, Optional
from app.services.opportunity_scanner import opportunity_scanner
from app.services.groq_service import groq_service

router = APIRouter(prefix="/opportunities", tags=["Opportunities"])


@router.get("/scan")
async def scan_opportunities(
    symbols: Optional[str] = Query(None, description="Comma-separated stock symbols"),
):
    """Scan market for AI-scored trading opportunities."""
    symbol_list = None
    if symbols:
        symbol_list = [s.strip() for s in symbols.split(",")]

    results = await opportunity_scanner.scan_all(symbol_list)
    return results


@router.get("/trending")
async def get_trending():
    """Get trending stocks with highest momentum."""
    results = await opportunity_scanner.scan_all()
    return {"trending": results.get("trending", []), "total_scanned": results["total_scanned"]}


@router.get("/safest")
async def get_safest():
    """Get safest stocks with lowest risk."""
    results = await opportunity_scanner.scan_all()
    return {"safest": results.get("safest", []), "total_scanned": results["total_scanned"]}


@router.get("/breakout")
async def get_breakout():
    """Get stocks with breakout potential."""
    results = await opportunity_scanner.scan_all()
    return {"breakout": results.get("breakout", []), "total_scanned": results["total_scanned"]}


@router.get("/analyze/{symbol}")
async def analyze_stock(symbol: str):
    """Get detailed AI analysis for a specific stock."""
    # Scan the stock
    results = await opportunity_scanner.scan_all([symbol])
    stock_data = results["all_scanned"][0] if results["all_scanned"] else None

    if not stock_data:
        return {"error": f"Could not analyze {symbol}"}

    # Get AI explanation from Groq
    ai_analysis = await groq_service.analyze_stock_opportunity(stock_data)

    return {
        **stock_data,
        "ai_analysis": ai_analysis,
    }
