"""
NeuroTrade AI signal service.

The live signal is intentionally multi-factor. A BUY/SELL/HOLD decision is
emitted only after RSI, MACD, visual candle evidence, volume, trend, and
sentiment are blended into one weighted score.
"""
import logging
from typing import Dict, List, Optional

logger = logging.getLogger(__name__)


class AISignalService:
    """Generate explainable AI-powered trading signals."""

    weights = {
        "rsi": 0.20,
        "macd": 0.20,
        "candle_pattern": 0.25,
        "volume": 0.15,
        "trend_direction": 0.20,
    }

    async def generate_signal(
        self,
        indicators: Dict,
        sentiment_score: float = 0.5,
        vision_features: Optional[Dict] = None,
    ) -> Dict:
        """Generate BUY/SELL/HOLD signal from market and vision evidence."""
        try:
            vision_features = vision_features or {}
            components = self._score_components(indicators, sentiment_score, vision_features)
            buy_score = sum(components[key] * self.weights[key] for key in self.weights)
            buy_score = self._apply_sentiment_adjustment(buy_score, sentiment_score)

            signal = self._signal_from_score(buy_score)
            confidence = self._confidence_from_score(buy_score)
            trend_strength = self._calculate_trend_strength(indicators, components, buy_score)
            levels = self._key_levels(indicators, vision_features)
            reasons = self._generate_reasons(indicators, sentiment_score, signal, components, vision_features)

            last_price = self._num(indicators.get("last_price"), levels["entry_price"])
            atr = self._num(indicators.get("atr"), max(last_price * 0.015, 1))

            return {
                "signal": signal,
                "confidence": round(confidence, 1),
                "buy_score": round(buy_score, 1),
                "sell_score": round(100 - buy_score, 1),
                "trend": self._trend_label(indicators, signal),
                "trend_strength": round(trend_strength, 1),
                "reason": reasons,
                "reasons": reasons,
                "risk_level": self._assess_risk(indicators, confidence),
                "entry_price": round(last_price, 2),
                "stop_loss": round(levels.get("support", last_price - (2 * atr)), 2),
                "take_profit": round(levels.get("resistance", last_price + (3 * atr)), 2),
                "support_levels": levels.get("support_levels", []),
                "resistance_levels": levels.get("resistance_levels", []),
                "breakout_alert": self._breakout_alert(indicators, levels, buy_score),
                "candle_patterns": vision_features.get("patterns", []),
                "momentum_strength": round(components["trend_direction"] * 0.55 + components["macd"] * 0.45, 1),
                "component_scores": {key: round(value, 1) for key, value in components.items()},
                "model_stack": {
                    "vision": "YOLOv8-ready",
                    "signal_prediction": "weighted ensemble / XGBoost-ready",
                    "trend_forecasting": "LSTM-ready",
                    "sentiment": "FinBERT-ready",
                },
            }
        except Exception as exc:
            logger.exception("Error generating signal")
            return {
                "signal": "HOLD",
                "confidence": 0,
                "trend": "NEUTRAL",
                "reasons": [str(exc)],
                "error": str(exc),
            }

    def _score_components(self, indicators: Dict, sentiment: float, vision: Dict) -> Dict[str, float]:
        rsi = self._num(indicators.get("rsi"), 50)
        macd_hist = self._num(indicators.get("macd", {}).get("histogram"), 0)
        trend = indicators.get("trend_direction", "SIDEWAYS")
        volume_ratio = self._num(indicators.get("volume_ratio") or vision.get("volume_ratio"), 1)
        patterns = [pattern.lower() for pattern in vision.get("patterns", [])]

        if rsi < 30:
            rsi_score = 78
        elif rsi < 45:
            rsi_score = 64
        elif rsi <= 62:
            rsi_score = 58
        elif rsi <= 70:
            rsi_score = 48
        else:
            rsi_score = 30

        macd_score = 50 + max(-30, min(30, macd_hist * 6))

        candle_score = 50
        if any("bullish" in pattern or "hammer" in pattern for pattern in patterns):
            candle_score += 22
        if any("bearish" in pattern for pattern in patterns):
            candle_score -= 22
        if "breakout" in " ".join(patterns):
            candle_score += 8

        if volume_ratio >= 2:
            volume_score = 78
        elif volume_ratio >= 1.25:
            volume_score = 64
        elif volume_ratio <= 0.65:
            volume_score = 38
        else:
            volume_score = 50

        trend_score = {"UP": 76, "BULLISH": 76, "DOWN": 24, "BEARISH": 24}.get(str(trend).upper(), 50)

        return {
            "rsi": max(0, min(100, rsi_score)),
            "macd": max(0, min(100, macd_score)),
            "candle_pattern": max(0, min(100, candle_score)),
            "volume": max(0, min(100, volume_score)),
            "trend_direction": max(0, min(100, trend_score)),
        }

    def _generate_reasons(
        self,
        indicators: Dict,
        sentiment: float,
        signal: str,
        components: Dict[str, float],
        vision: Dict,
    ) -> List[str]:
        reasons: List[str] = []
        rsi = self._num(indicators.get("rsi"), 50)
        macd_hist = self._num(indicators.get("macd", {}).get("histogram"), 0)
        trend = indicators.get("trend_direction", "SIDEWAYS")
        patterns = vision.get("patterns", [])

        if patterns:
            reasons.append(f"{patterns[0]} detected by chart vision")
        elif components["candle_pattern"] >= 55:
            reasons.append("Candlestick structure favors buyers")
        else:
            reasons.append("No dominant candle reversal pattern detected")

        if macd_hist > 0:
            reasons.append("MACD histogram is positive, confirming bullish momentum")
        elif macd_hist < 0:
            reasons.append("MACD histogram is negative, showing bearish pressure")
        else:
            reasons.append("MACD is flat, so momentum confirmation is limited")

        if rsi < 30:
            reasons.append(f"RSI at {rsi:.1f} indicates oversold conditions")
        elif rsi > 70:
            reasons.append(f"RSI at {rsi:.1f} indicates overbought conditions")
        else:
            reasons.append(f"RSI at {rsi:.1f} is inside a tradable neutral zone")

        reasons.append(f"Trend direction is {trend}")

        if sentiment >= 0.6:
            reasons.append("Positive sentiment is supporting the setup")
        elif sentiment <= 0.4:
            reasons.append("Negative sentiment is adding downside risk")

        if signal == "HOLD":
            reasons.append("Weighted evidence is mixed, so the engine is avoiding a forced trade")

        return reasons[:5]

    def _calculate_trend_strength(self, indicators: Dict, components: Dict[str, float], buy_score: float) -> float:
        momentum = abs(self._num(indicators.get("momentum"), 0))
        macd = components.get("macd", 50)
        trend = components.get("trend_direction", 50)
        return max(0, min(100, (abs(buy_score - 50) * 1.2) + (momentum * 0.4) + (macd * 0.2) + (trend * 0.35)))

    def _key_levels(self, indicators: Dict, vision: Dict) -> Dict:
        last_price = self._num(indicators.get("last_price"), self._num(vision.get("last_price"), 100))
        atr = self._num(indicators.get("atr"), max(last_price * 0.015, 1))
        support_levels = vision.get("support_levels") or [
            round(last_price - (1.4 * atr), 2),
            round(last_price - (2.2 * atr), 2),
        ]
        resistance_levels = vision.get("resistance_levels") or [
            round(last_price + (1.8 * atr), 2),
            round(last_price + (3.0 * atr), 2),
        ]

        return {
            "entry_price": last_price,
            "support": support_levels[0] if support_levels else last_price - (2 * atr),
            "resistance": resistance_levels[0] if resistance_levels else last_price + (3 * atr),
            "support_levels": support_levels,
            "resistance_levels": resistance_levels,
        }

    def _breakout_alert(self, indicators: Dict, levels: Dict, buy_score: float) -> str:
        last_price = self._num(indicators.get("last_price"), levels["entry_price"])
        resistance = self._num(levels.get("resistance"), last_price)
        support = self._num(levels.get("support"), last_price)

        if resistance and last_price >= resistance * 0.995 and buy_score >= 62:
            return f"Bullish breakout pressure near {resistance:.2f}"
        if support and last_price <= support * 1.005 and buy_score <= 38:
            return f"Bearish breakdown risk near {support:.2f}"
        return "No confirmed breakout"

    def _apply_sentiment_adjustment(self, buy_score: float, sentiment: float) -> float:
        adjustment = (sentiment - 0.5) * 10
        return max(0, min(100, buy_score + adjustment))

    def _signal_from_score(self, buy_score: float) -> str:
        if buy_score >= 66:
            return "BUY"
        if buy_score <= 34:
            return "SELL"
        return "HOLD"

    def _confidence_from_score(self, buy_score: float) -> float:
        return max(45, min(96, 48 + abs(buy_score - 50) * 1.55))

    def _trend_label(self, indicators: Dict, signal: str) -> str:
        trend = str(indicators.get("trend_direction", "")).upper()
        if trend in {"UP", "BULLISH"}:
            return "BULLISH"
        if trend in {"DOWN", "BEARISH"}:
            return "BEARISH"
        return "BULLISH" if signal == "BUY" else "BEARISH" if signal == "SELL" else "NEUTRAL"

    def _assess_risk(self, indicators: Dict, confidence: float) -> str:
        volatility = str(indicators.get("volatility", "MEDIUM")).upper()
        rsi = self._num(indicators.get("rsi"), 50)
        if volatility == "HIGH" or rsi > 78 or rsi < 22 or confidence < 55:
            return "HIGH"
        if volatility == "LOW" and confidence >= 72:
            return "LOW"
        return "MODERATE"

    @staticmethod
    def _num(value, fallback: float = 0) -> float:
        try:
            if value is None:
                return float(fallback)
            return float(value)
        except (TypeError, ValueError):
            return float(fallback)


ai_signal_service = AISignalService()
