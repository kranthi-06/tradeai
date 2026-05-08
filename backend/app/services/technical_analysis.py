"""
NeuroTrade AI - Technical Analysis Service.
Calculates technical indicators with pandas/numpy to keep deployments lean.
"""
import logging
from typing import Dict, Optional

import numpy as np
import pandas as pd

logger = logging.getLogger(__name__)


class TechnicalAnalysisService:
    """Service for computing technical indicators."""

    @staticmethod
    def calculate_indicators(df: pd.DataFrame) -> Dict:
        """Calculate all technical indicators from OHLCV DataFrame."""
        try:
            result = {}
            close = df["close"].astype(float)
            high = df["high"].astype(float) if "high" in df.columns else close
            low = df["low"].astype(float) if "low" in df.columns else close
            volume = df["volume"].astype(float) if "volume" in df.columns else pd.Series(0.0, index=df.index)

            rsi = TechnicalAnalysisService._rsi(close, length=14)
            result["rsi"] = TechnicalAnalysisService._last_rounded(rsi, default=50)

            macd_line, signal_line, histogram = TechnicalAnalysisService._macd(close)
            result["macd"] = {
                "value": TechnicalAnalysisService._last_rounded(macd_line, default=0),
                "signal": TechnicalAnalysisService._last_rounded(signal_line, default=0),
                "histogram": TechnicalAnalysisService._last_rounded(histogram, default=0),
            }

            ema20 = TechnicalAnalysisService._ema(close, length=20)
            ema50 = TechnicalAnalysisService._ema(close, length=50)
            result["ema20"] = TechnicalAnalysisService._last_rounded(ema20)
            result["ema50"] = TechnicalAnalysisService._last_rounded(ema50)

            sma200 = close.rolling(window=200, min_periods=200).mean()
            result["sma200"] = TechnicalAnalysisService._last_rounded(sma200)

            atr = TechnicalAnalysisService._atr(high, low, close, length=14)
            result["atr"] = TechnicalAnalysisService._last_rounded(atr)

            bbands = TechnicalAnalysisService._bollinger_bands(close, length=20)
            if bbands:
                result["bollinger_bands"] = {
                    "lower": TechnicalAnalysisService._last_rounded(bbands["lower"]),
                    "middle": TechnicalAnalysisService._last_rounded(bbands["middle"]),
                    "upper": TechnicalAnalysisService._last_rounded(bbands["upper"]),
                }

            obv = TechnicalAnalysisService._obv(close, volume)
            obv_value = TechnicalAnalysisService._last_float(obv)
            result["obv"] = int(obv_value) if obv_value is not None else None

            stoch_rsi = TechnicalAnalysisService._stoch_rsi(close)
            stochastic_rsi = TechnicalAnalysisService._last_rounded(stoch_rsi)
            if stochastic_rsi is not None:
                result["stochastic_rsi"] = stochastic_rsi

            mom = close.diff(10)
            result["momentum"] = TechnicalAnalysisService._last_rounded(mom)

            if "volume" in df.columns and volume.sum() > 0:
                typical_price = (high + low + close) / 3
                result["vwap"] = round(float((typical_price * volume).sum() / volume.sum()), 2)

            result["trend_direction"] = TechnicalAnalysisService._determine_trend(df, result)
            result["volatility"] = TechnicalAnalysisService._determine_volatility(result)
            result["overall_score"] = TechnicalAnalysisService._calculate_score(result)

            return result

        except Exception as e:
            logger.error(f"Error calculating indicators: {e}")
            return {"error": str(e)}

    @staticmethod
    def _last_float(series: pd.Series) -> Optional[float]:
        """Return the latest finite value from a Series."""
        if series is None or series.empty:
            return None
        values = series.dropna()
        if values.empty:
            return None
        value = values.iloc[-1]
        if not np.isfinite(value):
            return None
        return float(value)

    @staticmethod
    def _last_rounded(series: pd.Series, default: Optional[float] = None) -> Optional[float]:
        value = TechnicalAnalysisService._last_float(series)
        return round(value, 2) if value is not None else default

    @staticmethod
    def _ema(series: pd.Series, length: int) -> pd.Series:
        return series.ewm(span=length, adjust=False, min_periods=length).mean()

    @staticmethod
    def _rsi(close: pd.Series, length: int = 14) -> pd.Series:
        delta = close.diff()
        gain = delta.clip(lower=0)
        loss = -delta.clip(upper=0)
        avg_gain = gain.ewm(alpha=1 / length, adjust=False, min_periods=length).mean()
        avg_loss = loss.ewm(alpha=1 / length, adjust=False, min_periods=length).mean()
        rs = avg_gain / avg_loss.replace(0, np.nan)
        rsi = 100 - (100 / (1 + rs))
        rsi = rsi.mask((avg_loss == 0) & (avg_gain > 0), 100)
        rsi = rsi.mask((avg_gain == 0) & (avg_loss > 0), 0)
        return rsi.fillna(50)

    @staticmethod
    def _macd(close: pd.Series):
        fast = close.ewm(span=12, adjust=False, min_periods=12).mean()
        slow = close.ewm(span=26, adjust=False, min_periods=26).mean()
        macd_line = fast - slow
        signal_line = macd_line.ewm(span=9, adjust=False, min_periods=9).mean()
        histogram = macd_line - signal_line
        return macd_line, signal_line, histogram

    @staticmethod
    def _atr(high: pd.Series, low: pd.Series, close: pd.Series, length: int = 14) -> pd.Series:
        previous_close = close.shift(1)
        true_range = pd.concat(
            [
                high - low,
                (high - previous_close).abs(),
                (low - previous_close).abs(),
            ],
            axis=1,
        ).max(axis=1)
        return true_range.ewm(alpha=1 / length, adjust=False, min_periods=length).mean()

    @staticmethod
    def _bollinger_bands(close: pd.Series, length: int = 20):
        if len(close) < length:
            return {}
        middle = close.rolling(window=length, min_periods=length).mean()
        std = close.rolling(window=length, min_periods=length).std(ddof=0)
        return {
            "lower": middle - (2 * std),
            "middle": middle,
            "upper": middle + (2 * std),
        }

    @staticmethod
    def _obv(close: pd.Series, volume: pd.Series) -> pd.Series:
        direction = np.sign(close.diff()).fillna(0)
        return (direction * volume).cumsum()

    @staticmethod
    def _stoch_rsi(close: pd.Series, length: int = 14) -> pd.Series:
        rsi = TechnicalAnalysisService._rsi(close, length=length)
        min_rsi = rsi.rolling(window=length, min_periods=length).min()
        max_rsi = rsi.rolling(window=length, min_periods=length).max()
        denominator = (max_rsi - min_rsi).replace(0, np.nan)
        return ((rsi - min_rsi) / denominator) * 100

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
        if atr > 50:
            return "HIGH"
        elif atr > 25:
            return "MEDIUM"
        return "LOW"

    @staticmethod
    def _calculate_score(indicators: Dict) -> float:
        """Calculate overall technical score (0-100)."""
        score = 50

        rsi = indicators.get("rsi")
        if rsi:
            if 40 < rsi < 60:
                score += 5
            elif rsi < 30:
                score += 15
            elif rsi > 70:
                score -= 10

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
                return {
                    "error": "Insufficient data",
                    "rsi": 50,
                    "macd": {"value": 0, "signal": 0, "histogram": 0},
                    "trend_direction": "SIDEWAYS",
                    "volatility": "MEDIUM",
                    "overall_score": 50,
                }

            df = pd.DataFrame(ohlcv_list)

            col_map = {"Open": "open", "High": "high", "Low": "low", "Close": "close", "Volume": "volume"}
            df.rename(columns={k: v for k, v in col_map.items() if k in df.columns}, inplace=True)

            for col in ["open", "high", "low", "close", "volume"]:
                if col in df.columns:
                    df[col] = pd.to_numeric(df[col], errors="coerce")

            df.dropna(subset=["close"], inplace=True)

            if df.empty or len(df) < 5:
                return {
                    "error": "Insufficient data after cleaning",
                    "rsi": 50,
                    "macd": {"value": 0, "signal": 0, "histogram": 0},
                    "trend_direction": "SIDEWAYS",
                    "volatility": "MEDIUM",
                    "overall_score": 50,
                }

            result = self.calculate_indicators(df)

            if "volume" in df.columns and len(df) >= 20:
                avg_vol = df["volume"].iloc[-20:].mean()
                current_vol = df["volume"].iloc[-1]
                result["volume_ratio"] = round(current_vol / avg_vol, 2) if avg_vol > 0 else 1.0
            else:
                result["volume_ratio"] = 1.0

            return result
        except Exception as e:
            logger.error(f"Error in calculate_all: {e}")
            return {
                "error": str(e),
                "rsi": 50,
                "macd": {"value": 0, "signal": 0, "histogram": 0},
                "trend_direction": "SIDEWAYS",
                "volatility": "MEDIUM",
                "overall_score": 50,
            }


technical_service = TechnicalAnalysisService()
