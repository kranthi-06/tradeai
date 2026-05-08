"""
NeuroTrade AI — News & Sentiment API Routes
"""
from fastapi import APIRouter, Query
from app.services.news_service import news_service
from app.services.sentiment_service import sentiment_service
from app.services.groq_service import groq_service

router = APIRouter(prefix="/news", tags=["News & Sentiment"])


@router.get("/headlines")
async def get_headlines(
    category: str = Query("business", description="News category"),
    country: str = Query("in", description="Country code"),
    page_size: int = Query(15, ge=1, le=50),
):
    """Get top market headlines from NewsAPI."""
    articles = await news_service.get_top_headlines(category, country, page_size)
    sentiment_result = await sentiment_service.analyze_news_batch(articles)

    return {
        "articles": sentiment_result["analyzed_articles"],
        "overall_sentiment": sentiment_result["overall_sentiment"],
        "sentiment_score": sentiment_result["sentiment_score"],
        "fear_greed_index": sentiment_result["fear_greed_index"],
        "bullish_count": sentiment_result["bullish_count"],
        "bearish_count": sentiment_result["bearish_count"],
        "neutral_count": sentiment_result["neutral_count"],
        "total": sentiment_result["total_analyzed"],
    }


@router.get("/market")
async def get_market_news(multi_source: bool = Query(True)):
    """Get curated financial market news with sentiment analysis."""
    source_counts = None
    if multi_source:
        multi = await news_service.get_multi_source_market_news()
        articles = multi.get("articles", [])
        source_counts = multi.get("sources", {})
    else:
        articles = await news_service.get_market_news()
    sentiment_result = await sentiment_service.analyze_news_batch(articles)

    # Get AI summary from Groq
    ai_summary = await groq_service.summarize_market_news(articles[:10])

    return {
        "articles": sentiment_result["analyzed_articles"],
        "sources": source_counts,
        "sentiment": {
            "overall": sentiment_result["overall_sentiment"],
            "score": sentiment_result["sentiment_score"],
            "fear_greed": sentiment_result["fear_greed_index"],
        },
        "ai_summary": ai_summary,
        "analyzed_at": sentiment_result.get("analyzed_at"),
    }


@router.get("/stock/{symbol}")
async def get_stock_news(symbol: str):
    """Get news for a specific stock symbol."""
    articles = await news_service.get_stock_news(symbol)
    sentiment = await sentiment_service.analyze_news_batch(articles)

    return {
        "symbol": symbol,
        "articles": sentiment["analyzed_articles"],
        "sentiment": {
            "overall": sentiment["overall_sentiment"],
            "score": sentiment["sentiment_score"],
            "fear_greed": sentiment["fear_greed_index"],
        },
    }


@router.get("/sentiment")
async def get_market_sentiment():
    """Get overall market sentiment analysis."""
    multi = await news_service.get_multi_source_market_news(limit_per_source=10)
    articles = multi.get("articles", [])
    return await sentiment_service.analyze_news_batch(articles)


@router.get("/aggregate")
async def get_aggregated_news(
    query: str = Query("stock market india"),
    limit_per_source: int = Query(10, ge=5, le=30),
):
    """Aggregate multi-source market news for sentiment and opportunity engines."""
    multi = await news_service.get_multi_source_market_news(query=query, limit_per_source=limit_per_source)
    sentiment = await sentiment_service.analyze_news_batch(multi.get("articles", []))
    return {
        "query": query,
        "sources": multi.get("sources", {}),
        "total": multi.get("total", 0),
        "articles": sentiment.get("analyzed_articles", []),
        "sentiment": {
            "overall": sentiment.get("overall_sentiment"),
            "score": sentiment.get("sentiment_score"),
            "fear_greed": sentiment.get("fear_greed_index"),
        },
        "analyzed_at": sentiment.get("analyzed_at"),
    }
