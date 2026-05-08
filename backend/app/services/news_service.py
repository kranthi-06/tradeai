"""
NeuroTrade AI — Live News Service
Fetches real financial news from NewsAPI and stores in MongoDB.
"""
import httpx
import logging
from datetime import datetime, timezone, timedelta
from typing import Dict, List
from xml.etree import ElementTree as ET
from urllib.parse import quote_plus
from app.core.config import settings

logger = logging.getLogger(__name__)

NEWS_API_BASE = "https://newsapi.org/v2"

# Financial/market keywords for filtering
MARKET_KEYWORDS = [
    "stock market", "Nifty", "Sensex", "BSE", "NSE",
    "trading", "shares", "equity", "bull market", "bear market",
    "RBI", "inflation", "GDP", "FII", "DII",
    "Reliance", "TCS", "Infosys", "HDFC", "ICICI",
    "cryptocurrency", "Bitcoin", "earnings", "quarterly results",
    "IPO", "mutual fund", "investment", "portfolio",
]


class NewsService:
    """Service for fetching and processing financial news."""

    def __init__(self):
        self.api_key = settings.NEWS_API_KEY
        self._cache: Dict[str, dict] = {}
        self._cache_ttl = 300  # 5 minutes

    async def get_top_headlines(self, category: str = "business", country: str = "in", page_size: int = 20) -> List[Dict]:
        """Fetch top business headlines from NewsAPI."""
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                response = await client.get(
                    f"{NEWS_API_BASE}/top-headlines",
                    params={
                        "apiKey": self.api_key,
                        "category": category,
                        "country": country,
                        "pageSize": page_size,
                    },
                )
                response.raise_for_status()
                data = response.json()

                if data.get("status") != "ok":
                    logger.error(f"NewsAPI error: {data.get('message')}")
                    return []

                articles = []
                for article in data.get("articles", []):
                    if not article.get("title") or article["title"] == "[Removed]":
                        continue
                    articles.append(self._format_article(article))

                logger.info(f"Fetched {len(articles)} headlines from NewsAPI")
                return articles

        except httpx.HTTPStatusError as e:
            logger.error(f"NewsAPI HTTP error: {e.response.status_code} — {e.response.text}")
            return []
        except Exception as e:
            logger.error(f"NewsAPI error: {e}")
            return []

    async def search_news(self, query: str, sort_by: str = "publishedAt", page_size: int = 15) -> List[Dict]:
        """Search for specific news articles."""
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                response = await client.get(
                    f"{NEWS_API_BASE}/everything",
                    params={
                        "apiKey": self.api_key,
                        "q": query,
                        "sortBy": sort_by,
                        "pageSize": page_size,
                        "language": "en",
                        "from": (datetime.now(timezone.utc) - timedelta(days=7)).strftime("%Y-%m-%d"),
                    },
                )
                response.raise_for_status()
                data = response.json()

                if data.get("status") != "ok":
                    return []

                articles = []
                for article in data.get("articles", []):
                    if not article.get("title") or article["title"] == "[Removed]":
                        continue
                    articles.append(self._format_article(article))

                return articles

        except Exception as e:
            logger.error(f"NewsAPI search error: {e}")
            return []

    async def get_market_news(self) -> List[Dict]:
        """Get curated financial market news."""
        queries = ["Indian stock market", "Nifty Sensex trading", "BSE NSE stocks"]
        all_articles = []

        # Get headlines first
        headlines = await self.get_top_headlines(category="business", country="in", page_size=10)
        all_articles.extend(headlines)

        # Then search for market-specific news
        for query in queries[:2]:  # Limit API calls
            articles = await self.search_news(query, page_size=8)
            all_articles.extend(articles)

        # Deduplicate by title
        seen_titles = set()
        unique_articles = []
        for article in all_articles:
            title_key = article["title"][:50].lower()
            if title_key not in seen_titles:
                seen_titles.add(title_key)
                unique_articles.append(article)

        # Sort by time
        unique_articles.sort(key=lambda x: x.get("published_at", ""), reverse=True)
        return unique_articles[:20]

    async def get_yahoo_finance_news(self, query: str = "stocks", limit: int = 15) -> List[Dict]:
        rss_url = f"https://news.google.com/rss/search?q={quote_plus('site:finance.yahoo.com ' + query)}&hl=en-IN&gl=IN&ceid=IN:en"
        return await self._fetch_rss(rss_url, source_hint="Yahoo Finance", limit=limit)

    async def get_google_news(self, query: str = "stock market india", limit: int = 15) -> List[Dict]:
        rss_url = f"https://news.google.com/rss/search?q={quote_plus(query)}&hl=en-IN&gl=IN&ceid=IN:en"
        return await self._fetch_rss(rss_url, source_hint="Google News", limit=limit)

    async def get_reddit_market_news(self, subreddit: str = "stocks", limit: int = 15) -> List[Dict]:
        url = f"https://www.reddit.com/r/{subreddit}/new.json"
        headers = {"User-Agent": "NeuroTradeAI/1.0"}
        try:
            async with httpx.AsyncClient(timeout=15.0, headers=headers) as client:
                response = await client.get(url, params={"limit": max(5, min(50, limit))})
                response.raise_for_status()
                data = response.json()
        except Exception as exc:
            logger.warning(f"Reddit source unavailable: {exc}")
            return []

        articles: List[Dict] = []
        children = data.get("data", {}).get("children", [])
        for item in children:
            post = item.get("data", {})
            title = post.get("title", "")
            if not title:
                continue
            created_utc = post.get("created_utc")
            published = datetime.fromtimestamp(created_utc, timezone.utc).isoformat() if created_utc else ""
            articles.append({
                "title": title,
                "description": post.get("selftext", "")[:400],
                "source": f"Reddit r/{subreddit}",
                "url": f"https://www.reddit.com{post.get('permalink', '')}",
                "image_url": "",
                "published_at": published,
                "time_ago": self._time_ago(published),
                "author": post.get("author", ""),
            })
        return articles[:limit]

    async def get_multi_source_market_news(self, query: str = "stock market india", limit_per_source: int = 12) -> Dict:
        newsapi = await self.get_market_news()
        yahoo = await self.get_yahoo_finance_news(query=query, limit=limit_per_source)
        reddit = await self.get_reddit_market_news(subreddit="stocks", limit=limit_per_source)
        google = await self.get_google_news(query=query, limit=limit_per_source)

        merged = self._deduplicate_articles(newsapi + yahoo + reddit + google)
        return {
            "articles": merged[: (limit_per_source * 4)],
            "sources": {
                "newsapi": len(newsapi),
                "yahoo_finance": len(yahoo),
                "reddit": len(reddit),
                "google_news": len(google),
            },
            "total": len(merged),
        }

    async def get_stock_news(self, symbol: str) -> List[Dict]:
        """Get news for a specific stock."""
        clean_symbol = symbol.replace(".NS", "").replace(".BO", "")
        return await self.search_news(f"{clean_symbol} stock India", page_size=10)

    def _format_article(self, article: dict) -> dict:
        """Format a NewsAPI article into our standard schema."""
        published = article.get("publishedAt", "")
        time_ago = self._time_ago(published)

        return {
            "title": article.get("title", ""),
            "description": article.get("description", ""),
            "source": article.get("source", {}).get("name", "Unknown"),
            "url": article.get("url", ""),
            "image_url": article.get("urlToImage", ""),
            "published_at": published,
            "time_ago": time_ago,
            "author": article.get("author", ""),
        }

    async def _fetch_rss(self, url: str, source_hint: str, limit: int = 15) -> List[Dict]:
        try:
            async with httpx.AsyncClient(timeout=15.0) as client:
                response = await client.get(url)
                response.raise_for_status()
        except Exception as exc:
            logger.warning(f"RSS source unavailable ({source_hint}): {exc}")
            return []

        try:
            root = ET.fromstring(response.text)
        except Exception as exc:
            logger.warning(f"RSS parse error ({source_hint}): {exc}")
            return []

        articles: List[Dict] = []
        for item in root.findall(".//item"):
            title = (item.findtext("title") or "").strip()
            link = (item.findtext("link") or "").strip()
            description = (item.findtext("description") or "").strip()
            pub_date = (item.findtext("pubDate") or "").strip()
            published = self._to_iso(pub_date)
            if not title:
                continue
            articles.append({
                "title": title,
                "description": description[:500],
                "source": source_hint,
                "url": link,
                "image_url": "",
                "published_at": published,
                "time_ago": self._time_ago(published),
                "author": "",
            })
            if len(articles) >= limit:
                break
        return articles

    def _deduplicate_articles(self, articles: List[Dict]) -> List[Dict]:
        seen = set()
        unique: List[Dict] = []
        for article in articles:
            title = str(article.get("title", "")).strip().lower()
            if not title:
                continue
            key = title[:120]
            if key in seen:
                continue
            seen.add(key)
            unique.append(article)
        unique.sort(key=lambda x: x.get("published_at", ""), reverse=True)
        return unique

    @staticmethod
    def _time_ago(iso_string: str) -> str:
        """Convert ISO timestamp to human-readable relative time."""
        try:
            published = datetime.fromisoformat(iso_string.replace("Z", "+00:00"))
            now = datetime.now(timezone.utc)
            diff = now - published

            if diff.total_seconds() < 60:
                return "just now"
            elif diff.total_seconds() < 3600:
                minutes = int(diff.total_seconds() / 60)
                return f"{minutes}m ago"
            elif diff.total_seconds() < 86400:
                hours = int(diff.total_seconds() / 3600)
                return f"{hours}h ago"
            else:
                days = diff.days
                return f"{days}d ago"
        except Exception:
            return "recently"

    @staticmethod
    def _to_iso(pub_date: str) -> str:
        if not pub_date:
            return ""
        try:
            dt = datetime.strptime(pub_date, "%a, %d %b %Y %H:%M:%S %Z")
            return dt.replace(tzinfo=timezone.utc).isoformat()
        except Exception:
            return pub_date


news_service = NewsService()
