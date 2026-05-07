"""
AI stock opportunity scanner.

Uses the same weighted signal engine as the overlay, with free-data-source
friendly payloads that can be replaced by Yahoo Finance, NSEPython, Binance,
Reddit, and news adapters.
"""
from datetime import datetime, timezone
from typing import Dict, List

from app.services.ai_signals import ai_signal_service


DEFAULT_UNIVERSE = [
    ("RELIANCE.NS", "Energy", 0.68, "Bullish Engulfing", 2.1),
    ("ICICIBANK.NS", "Banking", 0.64, "Breakout Zone", 2.4),
    ("SBIN.NS", "Banking", 0.61, "Higher Low", 1.8),
    ("INFY.NS", "IT", 0.57, "Doji Compression", 1.3),
    ("TCS.NS", "IT", 0.54, "Chart Structure", 1.1),
    ("BHARTIARTL.NS", "Telecom", 0.56, "Higher Low", 1.2),
]


class OpportunityScannerService:
    async def scan(self, universe: List[str] | None = None) -> Dict:
        rows = []
        selected = [item for item in DEFAULT_UNIVERSE if universe is None or item[0] in universe]

        for index, (symbol, sector, sentiment, pattern, volume_ratio) in enumerate(selected):
            price = 900 + index * 310 + (len(symbol) * 3.7)
            indicators = {
                "last_price": price,
                "rsi": 48 + index * 3,
                "macd": {"value": 4 + index, "signal": 3.5, "histogram": 1.2 + index * 0.4},
                "atr": price * 0.018,
                "momentum": 18 - index * 2,
                "trend_direction": "UP" if index < 4 else "SIDEWAYS",
                "volatility": "MEDIUM",
                "volume_ratio": volume_ratio,
            }
            vision = {"patterns": [pattern], "volume_ratio": volume_ratio, "last_price": price}
            signal = await ai_signal_service.generate_signal(indicators, sentiment, vision)
            rows.append({
                "symbol": symbol,
                "sector": sector,
                "ai_score": signal["buy_score"],
                "signal": signal["signal"],
                "confidence": signal["confidence"],
                "momentum_score": round(indicators["momentum"] + 60, 1),
                "sentiment_score": round(sentiment * 100, 1),
                "volume_score": round(min(100, volume_ratio * 38), 1),
                "reason": signal["reasons"][:3],
            })

        rows.sort(key=lambda row: row["ai_score"], reverse=True)
        return {
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "free_sources": ["Yahoo Finance", "NSEPython", "Binance WebSockets", "Reddit", "Google News", "Yahoo News", "Alpha Vantage free tier"],
            "rankings": rows,
        }


opportunity_scanner = OpportunityScannerService()
