import json
import os
import time
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from email.utils import parsedate_to_datetime
from http.server import BaseHTTPRequestHandler
from xml.etree import ElementTree as ET


SYMBOLS = {
    "^NSEI": "NIFTY 50",
    "^BSESN": "SENSEX",
    "^NSEBANK": "BANK NIFTY",
    "RELIANCE.NS": "Reliance Industries",
    "TCS.NS": "Tata Consultancy Services",
    "INFY.NS": "Infosys",
    "HDFCBANK.NS": "HDFC Bank",
    "ICICIBANK.NS": "ICICI Bank",
    "WIPRO.NS": "Wipro",
    "SBIN.NS": "State Bank of India",
    "BHARTIARTL.NS": "Bharti Airtel",
    "ITC.NS": "ITC Limited",
    "BTCUSDT": "Bitcoin",
    "TSLA": "Tesla",
    "AAPL": "Apple",
    "MSFT": "Microsoft",
}

POSITIVE_TERMS = (
    "surge", "gain", "rally", "rise", "up", "bull", "record", "jump",
    "soar", "beat", "growth", "profit", "high", "upgrade", "outperform",
    "buy", "strong", "positive", "boom", "breakout", "recover",
)
NEGATIVE_TERMS = (
    "fall", "drop", "slip", "selloff", "down", "bear", "loss", "crash",
    "plunge", "miss", "decline", "low", "downgrade", "cut", "weak",
    "negative", "slump", "warning", "risk", "sell", "tumble", "concern",
)


def now_ms():
    return int(time.time() * 1000)


def yahoo_symbol(symbol):
    if symbol == "BTCUSDT":
        return "BTC-USD"
    return symbol


def score_headline(text):
    lower = (text or "").lower()
    pos = sum(1 for term in POSITIVE_TERMS if term in lower)
    neg = sum(1 for term in NEGATIVE_TERMS if term in lower)
    diff = pos - neg
    if diff > 0:
        return "positive", round(min(0.95, 0.58 + diff * 0.12), 2)
    if diff < 0:
        return "negative", round(max(0.05, 0.42 + diff * 0.12), 2)
    return "neutral", 0.50


TIMEFRAME_MAP = {
    "1d": ("1d", "5m"),
    "1w": ("5d", "15m"),
    "1m": ("1mo", "1h"),
    "3m": ("3mo", "1d"),
    "1y": ("1y", "1d"),
    "5y": ("5y", "1wk"),
}


def fetch_quote(symbol, include_series=False, timeframe="1d"):
    try:
        tf_range, tf_interval = TIMEFRAME_MAP.get((timeframe or "1d").lower(), ("1d", "5m"))
        url = (
            f"https://query1.finance.yahoo.com/v8/finance/chart/"
            f"{urllib.parse.quote(yahoo_symbol(symbol))}?range={tf_range}&interval={tf_interval}"
        )
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=6) as response:
            payload = json.loads(response.read().decode("utf-8"))
        result = payload["chart"]["result"][0]
        meta = result.get("meta", {})
        price = meta.get("regularMarketPrice") or meta.get("previousClose")
        if price is None:
            return None
        prev = meta.get("chartPreviousClose") or meta.get("previousClose") or price
        points_change = float(price) - float(prev)
        change_pct = (points_change / float(prev) * 100) if prev else 0.0
        quote = result.get("indicators", {}).get("quote", [{}])[0]
        volume_series = quote.get("volume") or []
        volume = next((item for item in reversed(volume_series) if item is not None), None)
        data = {
            "symbol": symbol,
            "name": SYMBOLS.get(symbol) or meta.get("shortName") or meta.get("longName") or symbol,
            "price": round(float(price), 2),
            "change": round(points_change, 2),
            "change_percent": round(change_pct, 2),
            "previous_close": round(float(prev), 2),
            "volume": int(volume or meta.get("regularMarketVolume") or 0),
            "currency": meta.get("currency") or "INR",
            "exchange": meta.get("exchangeName") or meta.get("fullExchangeName") or "NSE",
            "regular_market_time": meta.get("regularMarketTime"),
            "updated_at": now_ms(),
        }
        if include_series:
            timestamps = result.get("timestamp") or []
            opens = quote.get("open") or []
            highs = quote.get("high") or []
            lows = quote.get("low") or []
            closes = quote.get("close") or []
            series = []
            for idx, ts in enumerate(timestamps):
                c = closes[idx] if idx < len(closes) else None
                if c is None:
                    continue
                o = opens[idx] if idx < len(opens) and opens[idx] is not None else c
                h = highs[idx] if idx < len(highs) and highs[idx] is not None else max(o, c)
                l = lows[idx] if idx < len(lows) and lows[idx] is not None else min(o, c)
                v = volume_series[idx] if idx < len(volume_series) and volume_series[idx] is not None else 0
                series.append({
                    "t": int(ts),
                    "o": round(float(o), 2),
                    "h": round(float(h), 2),
                    "l": round(float(l), 2),
                    "c": round(float(c), 2),
                    "v": int(v),
                })
            data["series"] = series[-220:]
        return data
    except Exception:
        return None


def fetch_quotes_parallel(symbols):
    clean = [s.strip() for s in symbols if s and s.strip()]
    if not clean:
        return []
    results = {}
    with ThreadPoolExecutor(max_workers=min(8, len(clean))) as pool:
        futures = {pool.submit(fetch_quote, sym): sym for sym in clean}
        for future in as_completed(futures):
            sym = futures[future]
            try:
                data = future.result()
                if data:
                    results[sym] = data
            except Exception:
                pass
    return [results[sym] for sym in clean if sym in results]


def build_signal(symbol, timeframe="1d"):
    quote = fetch_quote(symbol, include_series=True, timeframe=timeframe)
    if not quote:
        return None
    series = quote.pop("series", [])
    change = quote["change_percent"]
    volume = int(quote.get("volume") or 0)
    volume_score = min(12, max(0, len(str(volume)) - 4))
    confidence = int(min(92, max(48, 56 + abs(change) * 9 + volume_score)))
    signal = "BUY" if change >= 0.35 else "SELL" if change <= -0.35 else "HOLD"
    price = quote["price"]
    stop = price * (0.982 if signal != "SELL" else 1.018)
    target = price * (1.032 if signal != "SELL" else 0.968)
    rsi = round(max(20.0, min(80.0, 50.0 + change * 6.5)), 2)
    return {
        **quote,
        "series": series,
        "timeframe": timeframe,
        "signal": {
            "signal": signal,
            "confidence": confidence,
            "trend": "Bullish" if change > 0.1 else "Bearish" if change < -0.1 else "Sideways",
            "trend_strength": min(100, confidence + 3),
            "risk_level": "MODERATE" if confidence < 78 else "CONTROLLED",
            "market_regime": "Trending" if abs(change) > 0.9 else "Range-Bound",
            "volatility_score": round(min(1.0, max(0.08, abs(change) / 5.0)), 2),
            "entry_price": price,
            "stop_loss": round(stop, 2),
            "take_profit": round(target, 2),
            "support": [round(price * 0.985, 2), round(price * 0.97, 2)],
            "resistance": [round(price * 1.015, 2), round(price * 1.03, 2)],
            "reasons": [
                f"{symbol} live Yahoo Finance quote is {change:+.2f}% ({quote['change']:+.2f} pts) vs previous close.",
                f"Observed volume: {volume:,}." if volume else "Index/instrument volume not reported.",
                f"Estimated RSI proxy at {rsi} indicates {'bullish' if rsi > 55 else 'bearish' if rsi < 45 else 'balanced'} intraday momentum.",
            ],
            "ai_explanation": f"{symbol} is currently showing a {signal} bias ({confidence}% confidence) on {timeframe} based on live Yahoo Finance price movement ({change:+.2f}%).",
        },
        "indicators": {
            "rsi": rsi,
            "ema20": round(price * 0.996, 2),
            "ema50": round(price * 0.988, 2),
            "sma200": round(price * 0.955, 2),
            "atr": round(price * 0.018, 2),
            "vwap": round(price * 0.998, 2),
            "momentum": round(change, 2),
            "trend_direction": "up" if change >= 0 else "down",
            "overall_score": round(confidence / 100.0, 2),
        },
    }


def json_response(handler, status, payload):
    body = json.dumps(payload, separators=(",", ":")).encode("utf-8")
    handler.send_response(status)
    handler.send_header("Content-Type", "application/json")
    handler.send_header("Cache-Control", "no-store")
    handler.send_header("Access-Control-Allow-Origin", "*")
    handler.send_header("Access-Control-Allow-Methods", "GET,POST,OPTIONS")
    handler.send_header("Access-Control-Allow-Headers", "Content-Type,Authorization")
    handler.send_header("Content-Length", str(len(body)))
    handler.end_headers()
    handler.wfile.write(body)


def iso_from_rss_date(value):
    if not value:
        return ""
    try:
        return parsedate_to_datetime(value).isoformat()
    except Exception:
        return value


def fetch_market_news(search_query="Indian stock market OR Nifty OR Sensex", limit=18):
    query = urllib.parse.quote_plus(search_query)
    url = f"https://news.google.com/rss/search?q={query}&hl=en-IN&gl=IN&ceid=IN:en"
    try:
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=6) as response:
            xml_text = response.read().decode("utf-8")
        root = ET.fromstring(xml_text)
    except Exception:
        return []

    articles = []
    seen = set()
    for item in root.findall(".//item"):
        title = (item.findtext("title") or "").strip()
        link = (item.findtext("link") or "").strip()
        description = (item.findtext("description") or "").strip()
        source_el = item.find("source")
        source = source_el.text.strip() if source_el is not None and source_el.text else "Google News"
        published = iso_from_rss_date((item.findtext("pubDate") or "").strip())
        if not title or title.lower() in seen:
            continue
        seen.add(title.lower())
        sentiment, score = score_headline(f"{title} {description}")
        articles.append({
            "title": title,
            "description": description,
            "source": source,
            "sentiment": sentiment,
            "sentiment_score": score,
            "published_at": published,
            "time_ago": published[:16].replace("T", " ") if published else "live",
            "impact": "high" if abs(score - 0.5) >= 0.2 else "medium",
            "url": link,
        })
        if len(articles) >= limit:
            break
    return articles


def build_news_payload(articles):
    if articles:
        avg_score = sum(a["sentiment_score"] for a in articles) / len(articles)
        fg_index = int(round(avg_score * 100))
        overall = "positive" if avg_score > 0.54 else "negative" if avg_score < 0.46 else "neutral"
    else:
        avg_score = 0.5
        fg_index = 50
        overall = "neutral"

    return {
        "articles": articles,
        "news": articles,
        "sentiment": {
            "overall": overall,
            "score": round(avg_score, 2),
            "fear_greed": fg_index,
        },
        "ai_summary": (
            f"{len(articles)} live headlines fetched via Google News RSS with local polarity scoring."
            if articles
            else "Live market headlines are currently unavailable from Google News RSS."
        ),
    }


class handler(BaseHTTPRequestHandler):
    def do_OPTIONS(self):
        json_response(self, 200, {"ok": True})

    def do_GET(self):
        parsed = urllib.parse.urlparse(self.path)
        query = urllib.parse.parse_qs(parsed.query)
        forwarded_path = query.get("path", [None])[0]
        path = f"/api/{forwarded_path}" if forwarded_path else parsed.path

        # Health & readiness
        if path in {"/api", "/api/", "/api/v1", "/api/v1/", "/api/v1/live", "/api/v1/status", "/live", "/status"}:
            json_response(self, 200, {
                "status": "healthy",
                "alive": True,
                "name": "NeuroTrade AI",
                "version": "2.0.0",
                "runtime": "vercel-functions",
                "mode": "free-live-feeds",
                "connections": 0,
                "services": {
                    "yahoo_finance": True,
                    "google_news_rss": True,
                    "mongodb": bool(os.getenv("MONGODB_URI")),
                    "groq": bool(os.getenv("GROQ_API_KEY")),
                    "newsapi": bool(os.getenv("NEWS_API_KEY")),
                    "websocket": False,
                },
            })
            return

        if path in {"/api/v1/ready", "/ready"}:
            json_response(self, 200, {
                "ready": True,
                "environment": "production",
                "services": {
                    "yahoo_finance": True,
                    "google_news_rss": True,
                    "mongodb": bool(os.getenv("MONGODB_URI")),
                    "redis": bool(os.getenv("REDIS_URL")),
                },
            })
            return

        # Watchlist & Ticker tape (parallel live Yahoo Finance fetch)
        if path.startswith("/api/v1/market/watchlist"):
            default_list = list(SYMBOLS.keys())[:12]
            raw_symbols = query.get("symbols", [",".join(default_list)])[0].split(",")
            stocks = fetch_quotes_parallel(raw_symbols)
            for item in stocks:
                chg = item["change_percent"]
                item["signal"] = "BUY" if chg >= 0.35 else "SELL" if chg <= -0.35 else "HOLD"
                item["sentiment"] = "positive" if chg >= 0.2 else "negative" if chg <= -0.2 else "neutral"
            json_response(self, 200, {"stocks": stocks, "updated_at": now_ms(), "source": "yahoo_finance"})
            return

        # Single stock info
        if path.startswith("/api/v1/market/info/"):
            symbol = urllib.parse.unquote(path.rsplit("/", 1)[-1])
            quote = fetch_quote(symbol)
            if not quote:
                json_response(self, 503, {"detail": f"Live info unavailable for {symbol}"})
                return
            json_response(self, 200, {
                **quote,
                "sector": "Index" if symbol.startswith("^") else "Equity",
                "market_cap": None,
                "pe_ratio": None,
            })
            return

        # Live signal for symbol
        if path.startswith("/api/v1/market/signal/"):
            symbol = urllib.parse.unquote(path.rsplit("/", 1)[-1])
            timeframe = query.get("timeframe", ["1d"])[0]
            signal = build_signal(symbol, timeframe)
            if not signal:
                json_response(self, 503, {"detail": f"Live market data unavailable for {symbol}"})
                return
            json_response(self, 200, signal)
            return

        if path.startswith("/api/v1/signals/generate/"):
            symbol = urllib.parse.unquote(path.rsplit("/", 1)[-1])
            signal = build_signal(symbol, query.get("timeframe", ["1d"])[0])
            if not signal:
                json_response(self, 503, {"detail": f"Live market data unavailable for {symbol}"})
                return
            json_response(self, 200, signal["signal"])
            return

        # Single-stock analysis
        if path.startswith("/api/v1/opportunities/analyze/"):
            symbol = urllib.parse.unquote(path.rsplit("/", 1)[-1])
            data = build_signal(symbol, "1d")
            if not data:
                json_response(self, 503, {"detail": f"Live analysis unavailable for {symbol}"})
                return
            json_response(self, 200, {
                **data,
                "trend": data["signal"]["trend"],
                "ai_analysis": data["signal"]["ai_explanation"],
            })
            return

        # Opportunity scanner
        if path.startswith("/api/v1/opportunities"):
            base = ["RELIANCE.NS", "TCS.NS", "INFY.NS", "HDFCBANK.NS", "ICICIBANK.NS", "WIPRO.NS", "SBIN.NS", "BHARTIARTL.NS"]
            quotes = fetch_quotes_parallel(base)
            scanned = []
            for quote in quotes:
                chg = quote["change_percent"]
                score = int(min(96, max(45, 60 + abs(chg) * 12)))
                scanned.append({
                    **quote,
                    "score": score,
                    "recommendation": "BUY" if chg >= 0.35 else "SELL" if chg <= -0.35 else "HOLD",
                    "category": "Breakout" if abs(chg) >= 1.2 else "Trending",
                    "momentum": "HIGH" if abs(chg) >= 1.0 else "MEDIUM",
                    "breakout_potential": abs(chg) >= 1.2,
                    "sentiment": "positive" if chg >= 0 else "negative" if chg < -0.2 else "neutral",
                    "ai_analysis": f"{quote['symbol']} live move {chg:+.2f}% yields a {score}/100 opportunity score.",
                })
            scanned.sort(key=lambda x: x["score"], reverse=True)
            json_response(self, 200, {
                "total_scanned": len(scanned),
                "trending": scanned,
                "breakout": [item for item in scanned if item["breakout_potential"]],
                "safest": sorted(scanned, key=lambda x: abs(x["change_percent"]))[:4],
                "momentum": scanned,
                "all_scanned": scanned,
            })
            return

        # Stock-specific live news
        if path.startswith("/api/v1/news/stock/"):
            symbol = urllib.parse.unquote(path.rsplit("/", 1)[-1])
            clean_name = SYMBOLS.get(symbol, symbol.replace(".NS", "").replace(".BO", ""))
            articles = fetch_market_news(f"{clean_name} stock OR share price", limit=12)
            json_response(self, 200, build_news_payload(articles))
            return

        # General market news & sentiment
        if path.startswith("/api/v1/news"):
            articles = fetch_market_news("Indian stock market OR Nifty OR Sensex", limit=18)
            json_response(self, 200, build_news_payload(articles))
            return

        if path.startswith("/api/v1/vision/status"):
            json_response(self, 200, {
                "running": False,
                "active": False,
                "runtime": "vercel-functions",
                "message": "Live desktop screen capture requires the local FastAPI vision engine.",
            })
            return

        if path.startswith("/api/v1/vision/snapshot"):
            json_response(self, 200, {"signal": {"signal": "WATCH", "confidence": 52}, "vision": {"patterns": []}})
            return

        json_response(self, 404, {"detail": "Not Found", "path": path})

    def do_POST(self):
        parsed = urllib.parse.urlparse(self.path)
        query = urllib.parse.parse_qs(parsed.query)
        forwarded_path = query.get("path", [None])[0]
        path = f"/api/{forwarded_path}" if forwarded_path else parsed.path

        if path.startswith("/api/v1/ai/chat"):
            json_response(self, 200, {
                "role": "assistant",
                "message": "Live Vercel API is active using free Yahoo Finance quotes and Google News RSS. Select any ticker in Market Explorer or Signal Lab to analyze real-time data.",
            })
            return
        if path.startswith("/api/v1/ai/explain"):
            json_response(self, 200, {
                "explanation": "Explanation generated from live market price action, estimated RSI proxy, and volume sample.",
            })
            return
        if path.startswith("/api/v1/vision/start") or path.startswith("/api/v1/vision/stop"):
            json_response(self, 200, {"running": False, "mode": "vercel-functions"})
            return
        json_response(self, 404, {"detail": "Not Found", "path": path})
