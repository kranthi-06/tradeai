"""
NeuroTrade AI — Backtesting engine service.
VectorBT-first with deterministic fallback metrics.
"""
from __future__ import annotations

import math
from datetime import datetime, timezone
from typing import Dict, List

import numpy as np
import pandas as pd

from app.core.database import get_collection
from app.services.market_data import market_service
from app.services.signal_fusion import signal_fusion_service


class BacktestEngine:
    async def run_backtest(
        self,
        symbol: str,
        timeframe: str = "1d",
        initial_capital: float = 100000.0,
        fee: float = 0.001,
    ) -> Dict:
        market = await market_service.get_stock_data(symbol, timeframe)
        if "error" in market:
            return {"error": market["error"]}

        candles = market.get("data", [])
        if len(candles) < 40:
            return {"error": "Insufficient candle history for backtest"}

        df = pd.DataFrame(candles)
        close = pd.to_numeric(df["close"], errors="coerce").dropna().reset_index(drop=True)
        if close.empty:
            return {"error": "Invalid close series"}

        entries, exits = self._entry_exit_from_momentum(close)

        metrics = self._run_vectorbt(close, entries, exits, initial_capital, fee)
        if not metrics:
            metrics = self._fallback_metrics(close, entries, exits, initial_capital, fee)

        result = {
            "symbol": symbol,
            "timeframe": timeframe,
            "initial_capital": initial_capital,
            "fee": fee,
            "roi": metrics["roi"],
            "win_rate": metrics["win_rate"],
            "sharpe_ratio": metrics["sharpe_ratio"],
            "max_drawdown": metrics["max_drawdown"],
            "profit_factor": metrics["profit_factor"],
            "total_trades": metrics["total_trades"],
            "best_trade": metrics["best_trade"],
            "equity_curve": metrics["equity_curve"],
            "monthly_returns": metrics["monthly_returns"],
            "engine": metrics["engine"],
            "created_at": datetime.now(timezone.utc).isoformat(),
        }
        await self._persist_result(result)
        return result

    async def run_signal_replay(self, symbol: str, timeframe: str = "1d", max_steps: int = 20) -> Dict:
        fused = await signal_fusion_service.generate_unified_signal(symbol, timeframe=timeframe, source="backtest_replay")
        if "error" in fused:
            return fused
        run = await self.run_backtest(symbol=symbol, timeframe=timeframe)
        run["replay_signal"] = fused.get("signal_payload", {})
        run["replay_quality"] = fused.get("quality", {})
        run["max_steps"] = max_steps
        return run

    def _entry_exit_from_momentum(self, close: pd.Series):
        ret = close.pct_change().fillna(0.0)
        ma_fast = ret.rolling(5).mean().fillna(0.0)
        ma_slow = ret.rolling(15).mean().fillna(0.0)
        entries = ma_fast > ma_slow
        exits = ma_fast < ma_slow
        return entries, exits

    def _run_vectorbt(self, close: pd.Series, entries: pd.Series, exits: pd.Series, initial_capital: float, fee: float) -> Dict:
        try:
            import vectorbt as vbt

            portfolio = vbt.Portfolio.from_signals(
                close,
                entries=entries,
                exits=exits,
                init_cash=initial_capital,
                fees=fee,
                freq="D",
            )
            stats = portfolio.stats()
            total_return_pct = float(stats.get("Total Return [%]", 0.0))
            win_rate = float(stats.get("Win Rate [%]", 0.0))
            sharpe = float(stats.get("Sharpe Ratio", 0.0))
            max_dd = abs(float(stats.get("Max Drawdown [%]", 0.0)))
            profit_factor = float(stats.get("Profit Factor", 1.0))
            total_trades = int(stats.get("Total Trades", 0))
            best_trade = float(stats.get("Best Trade [%]", 0.0))
            equity = portfolio.value().tolist()
            monthly = self._monthly_from_equity(equity)
            return {
                "roi": round(total_return_pct, 2),
                "win_rate": round(win_rate, 2),
                "sharpe_ratio": round(sharpe, 3),
                "max_drawdown": round(max_dd, 2),
                "profit_factor": round(profit_factor, 3),
                "total_trades": total_trades,
                "best_trade": round(best_trade, 2),
                "equity_curve": self._equity_curve_points(equity),
                "monthly_returns": monthly,
                "engine": "vectorbt",
            }
        except Exception:
            return {}

    def _fallback_metrics(self, close: pd.Series, entries: pd.Series, exits: pd.Series, initial_capital: float, fee: float) -> Dict:
        capital = initial_capital
        position = 0.0
        entry_price = 0.0
        equity = []
        trade_returns: List[float] = []

        for i, price in enumerate(close.tolist()):
            if position <= 0 and bool(entries.iloc[i]):
                position = (capital * (1 - fee)) / max(price, 1e-8)
                entry_price = price
                capital = 0.0
            elif position > 0 and bool(exits.iloc[i]):
                capital = position * price * (1 - fee)
                trade_ret = ((price - entry_price) / max(entry_price, 1e-8)) * 100
                trade_returns.append(trade_ret)
                position = 0.0
            mark_to_market = capital if position == 0 else position * price
            equity.append(mark_to_market)

        if position > 0:
            capital = position * close.iloc[-1] * (1 - fee)
            trade_ret = ((close.iloc[-1] - entry_price) / max(entry_price, 1e-8)) * 100
            trade_returns.append(trade_ret)
            equity[-1] = capital

        roi = ((equity[-1] - initial_capital) / initial_capital) * 100 if equity else 0.0
        wins = [r for r in trade_returns if r > 0]
        losses = [abs(r) for r in trade_returns if r < 0]
        win_rate = (len(wins) / len(trade_returns) * 100) if trade_returns else 0.0
        profit_factor = (sum(wins) / sum(losses)) if losses else (sum(wins) if wins else 1.0)
        max_drawdown = self._max_drawdown(equity)
        sharpe = self._sharpe(equity)
        best_trade = max(trade_returns) if trade_returns else 0.0

        return {
            "roi": round(roi, 2),
            "win_rate": round(win_rate, 2),
            "sharpe_ratio": round(sharpe, 3),
            "max_drawdown": round(max_drawdown, 2),
            "profit_factor": round(profit_factor, 3),
            "total_trades": len(trade_returns),
            "best_trade": round(best_trade, 2),
            "equity_curve": self._equity_curve_points(equity),
            "monthly_returns": self._monthly_from_equity(equity),
            "engine": "fallback",
        }

    @staticmethod
    def _max_drawdown(equity: List[float]) -> float:
        if not equity:
            return 0.0
        peak = equity[0]
        max_dd = 0.0
        for value in equity:
            peak = max(peak, value)
            dd = ((peak - value) / peak) * 100 if peak > 0 else 0.0
            max_dd = max(max_dd, dd)
        return max_dd

    @staticmethod
    def _sharpe(equity: List[float]) -> float:
        if len(equity) < 3:
            return 0.0
        returns = pd.Series(equity).pct_change().dropna()
        if returns.std() == 0:
            return 0.0
        return float((returns.mean() / returns.std()) * math.sqrt(252))

    @staticmethod
    def _equity_curve_points(equity: List[float]) -> List[Dict]:
        if not equity:
            return []
        start = equity[0]
        return [
            {
                "day": idx + 1,
                "equity": round(value, 2),
                "benchmark": round(start * (1 + ((idx + 1) * 0.0007)), 2),
            }
            for idx, value in enumerate(equity[-180:])
        ]

    @staticmethod
    def _monthly_from_equity(equity: List[float]) -> List[Dict]:
        if len(equity) < 20:
            return []
        chunks = np.array_split(np.array(equity), min(12, max(1, len(equity) // 20)))
        monthly = []
        for i, chunk in enumerate(chunks):
            if len(chunk) < 2:
                continue
            r = ((chunk[-1] - chunk[0]) / max(chunk[0], 1e-8)) * 100
            monthly.append({"month": f"M{i+1}", "return": round(float(r), 2)})
        return monthly[-12:]

    async def _persist_result(self, result: Dict):
        try:
            col = get_collection("backtests")
            payload = result.copy()
            payload["created_at"] = datetime.now(timezone.utc)
            await col.insert_one(payload)
        except Exception:
            pass

    async def list_recent(self, symbol: str = "", limit: int = 20) -> List[Dict]:
        col = get_collection("backtests")
        query = {"symbol": symbol} if symbol else {}
        cursor = col.find(query).sort("created_at", -1).limit(max(1, min(100, limit)))
        items = []
        async for item in cursor:
            item["id"] = str(item.pop("_id"))
            items.append(item)
        return items


backtest_engine = BacktestEngine()
