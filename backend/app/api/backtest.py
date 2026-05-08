"""
NeuroTrade AI — Backtesting API routes.
"""
from fastapi import APIRouter, HTTPException, Query
from pydantic import BaseModel, Field

from app.services.backtest_engine import backtest_engine
from app.core.realtime_bus import realtime_bus

router = APIRouter(prefix="/backtest", tags=["Backtesting"])


class BacktestRequest(BaseModel):
    symbol: str = Field(default="RELIANCE.NS")
    timeframe: str = Field(default="1d")
    initial_capital: float = Field(default=100000.0, gt=1000)
    fee: float = Field(default=0.001, ge=0, le=0.02)


@router.post("/run")
async def run_backtest(payload: BacktestRequest):
    result = await backtest_engine.run_backtest(
        symbol=payload.symbol,
        timeframe=payload.timeframe,
        initial_capital=payload.initial_capital,
        fee=payload.fee,
    )
    if "error" in result:
        raise HTTPException(status_code=400, detail=result["error"])
    await realtime_bus.publish("backtest", {"type": "backtest_result", **result})
    return result


@router.get("/run/{symbol}")
async def run_backtest_quick(
    symbol: str,
    timeframe: str = Query("1d"),
    initial_capital: float = Query(100000.0, gt=1000),
    fee: float = Query(0.001, ge=0, le=0.02),
):
    result = await backtest_engine.run_backtest(
        symbol=symbol,
        timeframe=timeframe,
        initial_capital=initial_capital,
        fee=fee,
    )
    if "error" in result:
        raise HTTPException(status_code=400, detail=result["error"])
    await realtime_bus.publish("backtest", {"type": "backtest_result", **result})
    return result


@router.get("/replay/{symbol}")
async def replay_with_fused_signal(
    symbol: str,
    timeframe: str = Query("1d"),
):
    result = await backtest_engine.run_signal_replay(symbol, timeframe=timeframe)
    if "error" in result:
        raise HTTPException(status_code=400, detail=result["error"])
    await realtime_bus.publish("backtest", {"type": "backtest_replay_result", **result})
    return result


@router.get("/history")
async def get_backtest_history(symbol: str = Query(""), limit: int = Query(20, ge=1, le=100)):
    return {"items": await backtest_engine.list_recent(symbol=symbol, limit=limit)}
