"""
NeuroTrade AI — Opportunity Scanner
Scans multiple stocks using live yfinance data + technical analysis
to find breakout opportunities, safest stocks, and trending picks.
"""
import logging
from typing import Dict, List
from app.services.market_data import market_service
from app.services.technical_analysis import technical_service

logger = logging.getLogger(__name__)

# Default watchlist of Indian stocks to scan
DEFAULT_SCAN_LIST = [
    "RELIANCE.NS", "TCS.NS", "INFY.NS", "HDFCBANK.NS", "ICICIBANK.NS",
    "WIPRO.NS", "SBIN.NS", "BHARTIARTL.NS", "KOTAKBANK.NS", "LT.NS",
    "TATASTEEL.NS", "AXISBANK.NS", "ITC.NS", "MARUTI.NS", "SUNPHARMA.NS",
    "HINDUNILVR.NS", "ADANIENT.NS", "TATAMOTORS.NS", "BAJFINANCE.NS", "HCLTECH.NS",
]


class OpportunityScanner:
    """Scans market for AI-scored trading opportunities."""

    async def scan_all(self, symbols: List[str] = None) -> Dict:
        """Scan all stocks and categorize opportunities."""
        symbols = symbols or DEFAULT_SCAN_LIST
        scanned = []

        for symbol in symbols:
            try:
                result = await self._scan_single(symbol)
                if result:
                    scanned.append(result)
            except Exception as e:
                logger.warning(f"Scan failed for {symbol}: {e}")

        # Sort by AI score
        scanned.sort(key=lambda x: x["score"], reverse=True)

        # Categorize
        trending = [s for s in scanned if s["change_percent"] > 0.5 and s["score"] >= 70][:6]
        safest = sorted([s for s in scanned if s["risk"] == "LOW"], key=lambda x: x["score"], reverse=True)[:6]
        breakout = [s for s in scanned if s.get("breakout_potential", False)][:6]
        momentum = sorted(scanned, key=lambda x: x.get("momentum_score", 0), reverse=True)[:6]

        return {
            "trending": trending,
            "safest": safest,
            "breakout": breakout,
            "momentum": momentum,
            "all_scanned": scanned,
            "total_scanned": len(scanned),
        }

    async def _scan_single(self, symbol: str) -> Dict:
        """Scan a single stock and compute AI score."""
        # Fetch market data
        data = await market_service.get_stock_data(symbol, "1d")
        if "error" in data or not data.get("data"):
            return None

        # Calculate technical indicators
        ohlcv = data["data"]
        indicators = technical_service.calculate_all(ohlcv)

        # Compute composite AI score
        rsi = indicators.get("rsi", 50)
        macd_hist = indicators.get("macd", {}).get("histogram", 0)
        trend = indicators.get("trend_direction", "SIDEWAYS")
        volume_ratio = indicators.get("volume_ratio", 1.0)

        # Score components
        rsi_score = self._rsi_score(rsi)
        macd_score = self._macd_score(macd_hist)
        trend_score = self._trend_score(trend)
        volume_score = self._volume_score(volume_ratio)
        momentum_score = self._momentum_score(indicators)

        # Weighted composite
        ai_score = round(
            rsi_score * 0.20 +
            macd_score * 0.20 +
            trend_score * 0.25 +
            volume_score * 0.15 +
            momentum_score * 0.20,
            1
        )

        # Signal
        if ai_score >= 70:
            recommendation = "Strong Buy"
            signal = "BUY"
        elif ai_score >= 55:
            recommendation = "Buy"
            signal = "BUY"
        elif ai_score <= 30:
            recommendation = "Sell"
            signal = "SELL"
        elif ai_score <= 45:
            recommendation = "Hold"
            signal = "HOLD"
        else:
            recommendation = "Hold"
            signal = "HOLD"

        # Risk assessment
        volatility = indicators.get("volatility", "MEDIUM")
        if volatility == "HIGH" or rsi > 80 or rsi < 20:
            risk = "HIGH"
        elif volatility == "LOW" and ai_score >= 60:
            risk = "LOW"
        else:
            risk = "MODERATE"

        # Breakout detection
        bb = indicators.get("bollinger_bands", {})
        breakout_potential = False
        if bb:
            upper = bb.get("upper", 0)
            last_price = data.get("last_price", 0)
            if last_price and upper and last_price >= upper * 0.98:
                breakout_potential = True

        # Category
        if breakout_potential:
            category = "Breakout"
        elif data.get("change_percent", 0) > 1.5:
            category = "Trending"
        elif risk == "LOW":
            category = "Safest"
        else:
            category = "Active"

        clean_symbol = symbol.replace(".NS", "").replace(".BO", "")

        return {
            "symbol": clean_symbol,
            "full_symbol": symbol,
            "name": clean_symbol,
            "price": data.get("last_price", 0),
            "change": data.get("change", 0),
            "change_percent": data.get("change_percent", 0),
            "volume": data.get("volume", 0),
            "score": ai_score,
            "signal": signal,
            "recommendation": recommendation,
            "risk": risk,
            "category": category,
            "momentum": "HIGH" if momentum_score >= 70 else "MEDIUM" if momentum_score >= 45 else "LOW",
            "momentum_score": momentum_score,
            "trend": trend,
            "rsi": round(rsi, 1),
            "breakout_potential": breakout_potential,
            "indicators": {
                "rsi": round(rsi, 1),
                "macd_histogram": round(macd_hist, 3) if macd_hist else 0,
                "trend": trend,
                "volume_ratio": round(volume_ratio, 2),
            },
        }

    @staticmethod
    def _rsi_score(rsi: float) -> float:
        if rsi < 30:
            return 80
        elif rsi < 45:
            return 65
        elif rsi <= 60:
            return 55
        elif rsi <= 70:
            return 45
        else:
            return 25

    @staticmethod
    def _macd_score(histogram: float) -> float:
        if histogram > 0:
            return min(80, 55 + histogram * 5)
        elif histogram < 0:
            return max(20, 45 + histogram * 5)
        return 50

    @staticmethod
    def _trend_score(trend: str) -> float:
        return {"UP": 78, "BULLISH": 78, "DOWN": 22, "BEARISH": 22}.get(str(trend).upper(), 50)

    @staticmethod
    def _volume_score(ratio: float) -> float:
        if ratio >= 2.0:
            return 82
        elif ratio >= 1.3:
            return 65
        elif ratio <= 0.6:
            return 35
        return 50

    @staticmethod
    def _momentum_score(indicators: dict) -> float:
        momentum = abs(indicators.get("momentum", 0))
        stoch = indicators.get("stochastic_rsi", 50)
        score = (momentum * 0.5) + (stoch * 0.5)
        return max(0, min(100, score))


opportunity_scanner = OpportunityScanner()
