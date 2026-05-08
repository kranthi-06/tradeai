"""
NeuroTrade AI — Technical Analysis Service
Calculates technical indicators using pandas-ta.
"""
import pandas as pd
import numpy as np
from typing import Dict, Optional
import logging

logger = logging.getLogger(__name__)


class TechnicalAnalysisService:
    """Service for computing technical indicators."""

    @staticmethod
    def calculate_indicators(df: pd.DataFrame) -> Dict:
        """Calculate all technical indicators from OHLCV DataFrame."""
        try:
            import pandas_ta as ta

            result = {}

            # RSI
            rsi = ta.rsi(df["close"], length=14)
            result["rsi"] = round(float(rsi.iloc[-1]), 2) if rsi is not None and not rsi.empty else None

            # MACD
            macd = ta.macd(df["close"])
            if macd is not None and not macd.empty:
                cols = macd.columns.tolist()
                result["macd"] = {
                    "value": round(float(macd[cols[0]].iloc[-1]), 2),
                    "signal": round(float(macd[cols[1]].iloc[-1]), 2),
                    "histogram": round(float(macd[cols[2]].iloc[-1]), 2),
                }
            else:
                result["macd"] = {"value": 0, "signal": 0, "histogram": 0}

            # EMA
            ema20 = ta.ema(df["close"], length=20)
            ema50 = ta.ema(df["close"], length=50)
            result["ema20"] = round(float(ema20.iloc[-1]), 2) if ema20 is not None and not ema20.empty else None
            result["ema50"] = round(float(ema50.iloc[-1]), 2) if ema50 is not None and not ema50.empty else None

            # SMA 200
            sma200 = ta.sma(df["close"], length=200)
            result["sma200"] = round(float(sma200.iloc[-1]), 2) if sma200 is not None and len(sma200.dropna()) > 0 else None

            # ATR
            atr = ta.atr(df["high"], df["low"], df["close"], length=14)
            result["atr"] = round(float(atr.iloc[-1]), 2) if atr is not None and not atr.empty else None

            # Bollinger Bands
            bbands = ta.bbands(df["close"], length=20)
            if bbands is not None and not bbands.empty:
                cols = bbands.columns.tolist()
                result["bollinger_bands"] = {
                    "lower": round(float(bbands[cols[0]].iloc[-1]), 2),
                    "middle": round(float(bbands[cols[1]].iloc[-1]), 2),
                    "upper": round(float(bbands[cols[2]].iloc[-1]), 2),
                }

            # OBV
            obv = ta.obv(df["close"], df["volume"])
            result["obv"] = int(float(obv.iloc[-1])) if obv is not None and not obv.empty else None

            # Stochastic RSI
            stoch_rsi = ta.stochrsi(df["close"])
            if stoch_rsi is not None and not stoch_rsi.empty:
                result["stochastic_rsi"] = round(float(stoch_rsi.iloc[-1, 0]), 2)

            # Momentum
            mom = ta.mom(df["close"], length=10)
            result["momentum"] = round(float(mom.iloc[-1]), 2) if mom is not None and not mom.empty else None

            # VWAP (requires datetime index)
            if "volume" in df.columns:
                typical_price = (df["high"] + df["low"] + df["close"]) / 3
                result["vwap"] = round(float((typical_price * df["volume"]).sum() / df["volume"].sum()), 2)

            # Derived metrics
            result["trend_direction"] = TechnicalAnalysisService._determine_trend(df, result)
            result["volatility"] = TechnicalAnalysisService._determine_volatility(result)
            result["overall_score"] = TechnicalAnalysisService._calculate_score(result)

            return result

        except Exception as e:
            logger.error(f"Error calculating indicators: {e}")
            return {"error": str(e)}

    @staticmethod
    def _determine_trend(df: pd.DataFrame, indicators: Dict) -> str:
        """Determine overall trend direction."""
        signals = 0
        if indicators.get("ema20") and indicators.get("ema50"):
            if indicators["ema20"] > indicators["ema50"]:
                signals += 1
            else:
                signals -= 1
        if indicators.get("macd", {}).get("histogram", 0) > 0:
            signals += 1
        else:
            signals -= 1
        close = float(df["close"].iloc[-1])
        if indicators.get("ema20") and close > indicators["ema20"]:
            signals += 1
        else:
            signals -= 1
        return "UP" if signals > 0 else "DOWN" if signals < 0 else "SIDEWAYS"

    @staticmethod
    def _determine_volatility(indicators: Dict) -> str:
        """Determine volatility level."""
        atr = indicators.get("atr", 0)
        if atr is None:
            return "UNKNOWN"
        # Simple heuristic
        if atr > 50:
            return "HIGH"
        elif atr > 25:
            return "MEDIUM"
        return "LOW"

    @staticmethod
    def _calculate_score(indicators: Dict) -> float:
        """Calculate overall technical score (0-100)."""
        score = 50  # Neutral

        rsi = indicators.get("rsi")
        if rsi:
            if 40 < rsi < 60:
                score += 5
            elif rsi < 30:
                score += 15  # Oversold = buy opportunity
            elif rsi > 70:
                score -= 10  # Overbought

        macd_hist = indicators.get("macd", {}).get("histogram", 0)
        if macd_hist and macd_hist > 0:
            score += 10
        elif macd_hist and macd_hist < 0:
            score -= 10

        trend = indicators.get("trend_direction")
        if trend == "UP":
            score += 15
        elif trend == "DOWN":
            score -= 15

        return max(0, min(100, score))


    def calculate_all(self, ohlcv_list: list) -> Dict:
        """Calculate all indicators from a list of OHLCV dicts (from market service)."""
        try:
            if not ohlcv_list or len(ohlcv_list) < 5:
                return {"error": "Insufficient data", "rsi": 50, "macd": {"value": 0, "signal": 0, "histogram": 0},
                        "trend_direction": "SIDEWAYS", "volatility": "MEDIUM", "overall_score": 50}

            df = pd.DataFrame(ohlcv_list)

            # Normalize column names
            col_map = {"Open": "open", "High": "high", "Low": "low", "Close": "close", "Volume": "volume"}
            df.rename(columns={k: v for k, v in col_map.items() if k in df.columns}, inplace=True)

            for col in ["open", "high", "low", "close", "volume"]:
                if col in df.columns:
                    df[col] = pd.to_numeric(df[col], errors="coerce")

            df.dropna(subset=["close"], inplace=True)

            if df.empty or len(df) < 5:
                return {"error": "Insufficient data after cleaning", "rsi": 50, "macd": {"value": 0, "signal": 0, "histogram": 0},
                        "trend_direction": "SIDEWAYS", "volatility": "MEDIUM", "overall_score": 50}

            result = self.calculate_indicators(df)

            # Add volume ratio
            if "volume" in df.columns and len(df) >= 20:
                avg_vol = df["volume"].iloc[-20:].mean()
                current_vol = df["volume"].iloc[-1]
                result["volume_ratio"] = round(current_vol / avg_vol, 2) if avg_vol > 0 else 1.0
            else:
                result["volume_ratio"] = 1.0

            return result
        except Exception as e:
            logger.error(f"Error in calculate_all: {e}")
            return {"error": str(e), "rsi": 50, "macd": {"value": 0, "signal": 0, "histogram": 0},
                    "trend_direction": "SIDEWAYS", "volatility": "MEDIUM", "overall_score": 50}


technical_service = TechnicalAnalysisService()
