"""
NeuroTrade AI — Unified signal fusion service.
Combines technical, vision, and sentiment evidence into one authoritative signal.
"""
from __future__ import annotations

import logging
from datetime import datetime, timezone
from typing import Dict, Optional

from app.core.database import get_collection
from app.services.ai_signals import ai_signal_service
from app.services.market_data import market_service
from app.services.news_service import news_service
from app.services.sentiment_service import sentiment_service
from app.services.technical_analysis import technical_service

logger = logging.getLogger(__name__)


class SignalFusionService:
    async def generate_unified_signal(
        self,
        symbol: str,
        timeframe: str = "1d",
        vision_features: Optional[Dict] = None,
        source: str = "api",
    ) -> Dict:
        vision_features = vision_features or {}
        is_vision_stream = source.startswith("vision") and bool(vision_features)
        if is_vision_stream:
            market_data = self._market_data_from_vision(symbol, vision_features)
        else:
            market_data = await market_service.get_stock_data(symbol, timeframe)
            if "error" in market_data:
                logger.warning("Market data unavailable for %s; using vision-only signal context: %s", symbol, market_data["error"])
                market_data = self._market_data_from_vision(symbol, vision_features)

        indicators = technical_service.calculate_all(market_data.get("data", []))
        indicators["last_price"] = market_data.get("last_price", 0)
        indicators.update(self._vision_indicator_overrides(indicators, vision_features))

        sentiment = self._neutral_sentiment() if is_vision_stream else await self._stock_sentiment(symbol)
        sentiment_score = sentiment.get("score_0_1", 0.5)

        signal = await ai_signal_service.generate_signal(
            indicators,
            sentiment_score=sentiment_score,
            vision_features=vision_features,
        )

        quality = self._quality_metadata(signal, indicators, sentiment, vision_features)
        payload = {
            "type": "signal_update",
            "symbol": symbol,
            "timeframe": timeframe,
            "source": source,
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "price": market_data.get("last_price"),
            "change": market_data.get("change"),
            "change_percent": market_data.get("change_percent"),
            "signal_payload": signal,
            "signal": signal,
            "indicators": indicators,
            "sentiment": sentiment,
            "vision": vision_features,
            "quality": quality,
        }

        await self._persist_signal(payload)
        return payload

    @staticmethod
    def _neutral_sentiment() -> Dict:
        return {
            "overall": "NEUTRAL",
            "score": 50,
            "score_0_1": 0.5,
            "fear_greed": 50,
            "bullish_count": 0,
            "bearish_count": 0,
            "neutral_count": 0,
            "sample_size": 0,
        }

    async def _stock_sentiment(self, symbol: str) -> Dict:
        try:
            articles = await news_service.get_stock_news(symbol)
            if not articles:
                raise RuntimeError("No news articles available")
            analyzed = await sentiment_service.analyze_news_batch(articles[:12])
        except Exception as exc:
            logger.warning("Sentiment unavailable for %s; using neutral sentiment: %s", symbol, exc)
            analyzed = {
                "overall_sentiment": "NEUTRAL",
                "sentiment_score": 50,
                "fear_greed_index": 50,
                "bullish_count": 0,
                "bearish_count": 0,
                "neutral_count": 0,
                "total_analyzed": 0,
            }

        score = float(analyzed.get("sentiment_score", 50)) / 100.0
        return {
            "overall": analyzed.get("overall_sentiment", "NEUTRAL"),
            "score": analyzed.get("sentiment_score", 50),
            "score_0_1": max(0.0, min(1.0, score)),
            "fear_greed": analyzed.get("fear_greed_index", 50),
            "bullish_count": analyzed.get("bullish_count", 0),
            "bearish_count": analyzed.get("bearish_count", 0),
            "neutral_count": analyzed.get("neutral_count", 0),
            "sample_size": analyzed.get("total_analyzed", 0),
        }

    @staticmethod
    def _market_data_from_vision(symbol: str, vision_features: Dict) -> Dict:
        last_price = float(vision_features.get("last_price") or 100)
        atr = float(vision_features.get("atr") or max(last_price * 0.015, 1))
        trendlines = vision_features.get("trendlines") or [{}]
        direction = 1 if trendlines[0].get("direction") == "up" else -1
        candles = []
        for index in range(60):
            drift = direction * (index - 30) * atr * 0.025
            close = max(0.01, last_price + drift)
            candles.append({
                "open": round(close - direction * atr * 0.08, 2),
                "high": round(close + atr * 0.35, 2),
                "low": round(close - atr * 0.35, 2),
                "close": round(close, 2),
                "volume": int(100000 * float(vision_features.get("volume_ratio") or 1)),
            })
        return {
            "symbol": symbol,
            "last_price": round(last_price, 2),
            "change": round(direction * atr, 2),
            "change_percent": round((direction * atr / max(last_price, 0.01)) * 100, 2),
            "data": candles,
        }

    @staticmethod
    def _vision_indicator_overrides(indicators: Dict, vision_features: Dict) -> Dict:
        trendlines = vision_features.get("trendlines") or [{}]
        trend_direction = trendlines[0].get("direction")
        trend = "UP" if trend_direction == "up" else "DOWN" if trend_direction == "down" else indicators.get("trend_direction")
        return {
            "trend_direction": trend,
            "volume_ratio": vision_features.get("volume_ratio", indicators.get("volume_ratio", 1)),
            "atr": vision_features.get("atr", indicators.get("atr")),
            "last_price": vision_features.get("last_price", indicators.get("last_price", 0)),
        }

    @staticmethod
    def _quality_metadata(signal: Dict, indicators: Dict, sentiment: Dict, vision_features: Optional[Dict]) -> Dict:
        has_vision = bool(vision_features and vision_features.get("patterns"))
        momentum = abs(float(indicators.get("momentum", 0) or 0))
        confidence = float(signal.get("confidence", 0) or 0)
        sentiment_strength = abs(float(sentiment.get("score", 50) - 50))
        data_freshness = "live"
        quality_score = min(
            100,
            round((confidence * 0.65) + (min(momentum, 40) * 0.4) + (sentiment_strength * 0.25) + (8 if has_vision else 0), 2),
        )
        return {
            "quality_score": quality_score,
            "confidence": confidence,
            "momentum_abs": round(momentum, 2),
            "sentiment_strength": round(sentiment_strength, 2),
            "has_vision_evidence": has_vision,
            "data_freshness": data_freshness,
        }

    async def _persist_signal(self, payload: Dict):
        try:
            signals = get_collection("signals")
            await signals.insert_one({
                "symbol": payload["symbol"],
                "timeframe": payload["timeframe"],
                "source": payload.get("source", "api"),
                "signal": payload.get("signal_payload", {}).get("signal", "HOLD"),
                "confidence": payload.get("signal_payload", {}).get("confidence", 0),
                "trend": payload.get("signal_payload", {}).get("trend", "NEUTRAL"),
                "reasons": payload.get("signal_payload", {}).get("reasons", []),
                "entry_price": payload.get("signal_payload", {}).get("entry_price"),
                "stop_loss": payload.get("signal_payload", {}).get("stop_loss"),
                "take_profit": payload.get("signal_payload", {}).get("take_profit"),
                "risk_level": payload.get("signal_payload", {}).get("risk_level"),
                "quality": payload.get("quality", {}),
                "sentiment": payload.get("sentiment", {}),
                "vision": payload.get("vision", {}),
                "indicators_snapshot": payload.get("indicators", {}),
                "created_at": datetime.now(timezone.utc),
            })
        except Exception as exc:
            logger.warning(f"Failed to persist fused signal: {exc}")


signal_fusion_service = SignalFusionService()
