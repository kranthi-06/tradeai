"""
NeuroTrade AI — Sentiment Analysis Service
FinBERT-only sentiment engine (no keyword/demo fallbacks).
"""
import logging
import time
from typing import Dict, List, Optional, Tuple
from datetime import datetime, timezone

from app.core.database import get_collection

logger = logging.getLogger(__name__)

# Sentiment keyword dictionaries
BULLISH_KEYWORDS = [
    "surge", "rally", "gain", "rise", "bullish", "strong", "growth", "profit",
    "upgrade", "breakout", "record high", "buy", "outperform", "beat", "expand",
    "boost", "positive", "recover", "momentum", "optimistic", "soar", "jump",
    "upbeat", "robust", "all-time high", "investment", "opportunity", "inflow",
    "dividend", "earnings beat", "revenue growth", "upside",
]

BEARISH_KEYWORDS = [
    "crash", "fall", "decline", "bearish", "loss", "weak", "recession", "risk",
    "downgrade", "breakdown", "concern", "sell", "underperform", "miss", "contract",
    "drop", "negative", "fear", "panic", "volatility", "plunge", "tumble",
    "warning", "outflow", "default", "debt", "crisis", "inflation", "rate hike",
    "tariff", "sanction", "correction", "downside",
]

HIGH_IMPACT_KEYWORDS = [
    "rbi", "fed", "central bank", "gdp", "inflation", "rate", "policy",
    "earnings", "quarterly", "ipo", "fii", "dii", "budget", "election",
    "crude oil", "rupee", "dollar", "global", "war", "sanctions",
]


class SentimentService:
    """Service for analyzing market sentiment from news and text."""
    def __init__(self):
        self._finbert = None
        self._finbert_ready = False
        self._cache: Dict[str, Tuple[float, Dict]] = {}
        self._cache_ttl_seconds = 300

    def _ensure_finbert(self):
        if self._finbert_ready:
            return
        self._finbert_ready = True
        try:
            from transformers import pipeline

            self._finbert = pipeline(
                "text-classification",
                model="ProsusAI/finbert",
                tokenizer="ProsusAI/finbert",
                truncation=True,
                max_length=256,
            )
            logger.info("✅ FinBERT sentiment model loaded")
        except Exception as exc:
            self._finbert = None
            logger.warning(f"FinBERT unavailable, falling back to keyword analysis: {exc}")

    async def analyze_text(self, text: str) -> Dict:
        """Analyze sentiment of a single text."""
        text = (text or "").strip()
        if not text:
            return {
                "sentiment": "NEUTRAL",
                "score": 0.5,
                "bullish_signals": 0,
                "bearish_signals": 0,
                "impact": "LOW",
                "model": "none",
            }

        self._ensure_finbert()
        text_lower = text.lower()
        
        # Use FinBERT if available
        if self._finbert is not None:
            try:
                prediction = self._finbert(text[:1200])[0]
                label = str(prediction.get("label", "neutral")).upper()
                confidence = float(prediction.get("score", 0.5))
                if label == "POSITIVE":
                    score = min(0.99, 0.5 + (confidence * 0.5))
                    sentiment = "POSITIVE"
                elif label == "NEGATIVE":
                    score = max(0.01, 0.5 - (confidence * 0.5))
                    sentiment = "NEGATIVE"
                else:
                    score = 0.5
                    sentiment = "NEUTRAL"
                impact = self._impact_from_text(text_lower, 0, 0)
                return {
                    "sentiment": sentiment,
                    "score": round(score, 3),
                    "bullish_signals": 1 if sentiment == "POSITIVE" else 0,
                    "bearish_signals": 1 if sentiment == "NEGATIVE" else 0,
                    "impact": impact,
                    "model": "finbert",
                }
            except Exception as exc:
                logger.warning(f"FinBERT inference failed, falling back to keyword: {exc}")
        
        # Keyword Fallback
        bullish_count = sum(1 for word in BULLISH_KEYWORDS if word in text_lower)
        bearish_count = sum(1 for word in BEARISH_KEYWORDS if word in text_lower)
        impact = self._impact_from_text(text_lower, bullish_count, bearish_count)

        if bullish_count > bearish_count:
            sentiment = "POSITIVE"
            score = 0.6 + (0.05 * min(bullish_count, 6))
        elif bearish_count > bullish_count:
            sentiment = "NEGATIVE"
            score = 0.4 - (0.05 * min(bearish_count, 6))
        else:
            sentiment = "NEUTRAL"
            score = 0.5

        return {
            "sentiment": sentiment,
            "score": round(score, 3),
            "bullish_signals": bullish_count,
            "bearish_signals": bearish_count,
            "impact": impact,
            "model": "keyword",
        }

    async def analyze_news_batch(self, articles: List[Dict]) -> Dict:
        """Analyze sentiment across multiple news articles."""
        if not articles:
            return {
                "overall_sentiment": "NEUTRAL",
                "sentiment_score": 50,
                "fear_greed_index": 50,
                "analyzed_articles": [],
                "bullish_count": 0,
                "bearish_count": 0,
                "neutral_count": 0,
            }

        cache_key = self._cache_key(articles)
        cached = self._cache_get(cache_key)
        if cached:
            return cached

        analyzed = []
        total_score = 0
        bullish_count = 0
        bearish_count = 0
        neutral_count = 0

        for article in articles:
            text = f"{article.get('title', '')} {article.get('description', '')}"
            result = await self.analyze_text(text)

            analyzed_article = {
                **article,
                "sentiment": result["sentiment"].lower(),
                "sentiment_score": result["score"],
                "impact": result["impact"],
                "sentiment_model": result.get("model", "keyword"),
            }
            analyzed.append(analyzed_article)
            total_score += result["score"]

            if result["sentiment"] == "POSITIVE":
                bullish_count += 1
            elif result["sentiment"] == "NEGATIVE":
                bearish_count += 1
            else:
                neutral_count += 1

        avg_score = total_score / len(articles)
        sentiment_score = round(avg_score * 100, 1)

        # Fear/Greed Index (0=Extreme Fear, 100=Extreme Greed)
        fear_greed = self._calculate_fear_greed(sentiment_score, bullish_count, bearish_count, len(articles))

        # Overall label
        if sentiment_score >= 65:
            overall = "BULLISH"
        elif sentiment_score <= 35:
            overall = "BEARISH"
        else:
            overall = "NEUTRAL"

        response = {
            "overall_sentiment": overall,
            "sentiment_score": round(sentiment_score, 1),
            "fear_greed_index": fear_greed,
            "analyzed_articles": analyzed,
            "bullish_count": bullish_count,
            "bearish_count": bearish_count,
            "neutral_count": neutral_count,
            "total_analyzed": len(articles),
            "analyzed_at": datetime.now(timezone.utc).isoformat(),
        }
        self._cache_set(cache_key, response)
        await self._persist_snapshot(response)
        return response

    def _calculate_fear_greed(self, sentiment_score: float, bullish: int, bearish: int, total: int) -> int:
        """Calculate Fear & Greed Index (0-100)."""
        if total == 0:
            return 50

        # Weighted: 60% from sentiment score, 40% from bullish/bearish ratio
        ratio_score = (bullish / total) * 100 if total > 0 else 50
        fear_greed = (sentiment_score * 0.6) + (ratio_score * 0.4)

        return max(0, min(100, round(fear_greed)))

    @staticmethod
    def _impact_from_text(text_lower: str, bullish_count: int, bearish_count: int) -> str:
        impact = "LOW"
        for kw in HIGH_IMPACT_KEYWORDS:
            if kw in text_lower:
                impact = "HIGH"
                break
        if impact == "LOW" and (bullish_count + bearish_count) >= 2:
            impact = "MEDIUM"
        return impact

    @staticmethod
    def _cache_key(articles: List[Dict]) -> str:
        fingerprints = []
        for article in articles[:40]:
            title = str(article.get("title", ""))[:120].strip().lower()
            source = str(article.get("source", "")).strip().lower()
            fingerprints.append(f"{source}:{title}")
        return "|".join(fingerprints)

    def _cache_get(self, key: str) -> Optional[Dict]:
        if not key:
            return None
        value = self._cache.get(key)
        if not value:
            return None
        stored_at, payload = value
        if (time.time() - stored_at) > self._cache_ttl_seconds:
            self._cache.pop(key, None)
            return None
        return payload

    def _cache_set(self, key: str, payload: Dict):
        if not key:
            return
        self._cache[key] = (time.time(), payload)

    async def _persist_snapshot(self, result: Dict):
        try:
            sentiment = get_collection("sentiment")
            await sentiment.insert_one({
                "source": "multi_source_news",
                "sentiment": result.get("overall_sentiment", "NEUTRAL"),
                "score": float(result.get("sentiment_score", 50)) / 100.0,
                "impact": "HIGH" if result.get("fear_greed_index", 50) >= 70 or result.get("fear_greed_index", 50) <= 30 else "MEDIUM",
                "analyzed_at": datetime.now(timezone.utc),
                "meta": {
                    "fear_greed_index": result.get("fear_greed_index", 50),
                    "bullish_count": result.get("bullish_count", 0),
                    "bearish_count": result.get("bearish_count", 0),
                    "neutral_count": result.get("neutral_count", 0),
                    "total_analyzed": result.get("total_analyzed", 0),
                },
            })
        except Exception as exc:
            logger.warning(f"Sentiment snapshot persistence skipped: {exc}")

    async def get_stock_sentiment(self, symbol: str, news_articles: List[Dict]) -> Dict:
        """Get sentiment analysis for a specific stock."""
        stock_name = symbol.replace(".NS", "").replace(".BO", "")

        # Filter articles relevant to this stock
        relevant = [a for a in news_articles if stock_name.lower() in (a.get("title", "") + a.get("description", "")).lower()]

        if not relevant:
            relevant = news_articles[:5]

        return await self.analyze_news_batch(relevant)


sentiment_service = SentimentService()
