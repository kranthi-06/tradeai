"""
NeuroTrade AI — Market Data Service
Handles fetching and processing market data from yfinance.
"""
import yfinance as yf
import pandas as pd
import numpy as np
from datetime import datetime, timedelta
from typing import Dict, List, Optional
import logging

logger = logging.getLogger(__name__)

# Timeframe mappings for yfinance
TIMEFRAME_MAP = {
    "1m": {"period": "7d", "interval": "1m"},
    "5m": {"period": "60d", "interval": "5m"},
    "15m": {"period": "60d", "interval": "15m"},
    "1h": {"period": "730d", "interval": "1h"},
    "4h": {"period": "730d", "interval": "1h"},  # 4h built from 1h
    "1d": {"period": "2y", "interval": "1d"},
}


class MarketDataService:
    """Service for fetching and processing market data."""

    @staticmethod
    async def get_stock_data(symbol: str, timeframe: str = "1d") -> Dict:
        """Fetch OHLCV data for a stock."""
        try:
            tf_config = TIMEFRAME_MAP.get(timeframe, TIMEFRAME_MAP["1d"])
            ticker = yf.Ticker(symbol)
            df = ticker.history(period=tf_config["period"], interval=tf_config["interval"])

            if df.empty:
                return {"error": f"No data found for {symbol}"}

            # Convert to serializable format
            data = []
            for idx, row in df.iterrows():
                data.append({
                    "time": idx.strftime("%Y-%m-%d") if timeframe == "1d" else idx.isoformat(),
                    "open": round(row["Open"], 2),
                    "high": round(row["High"], 2),
                    "low": round(row["Low"], 2),
                    "close": round(row["Close"], 2),
                    "volume": int(row["Volume"]),
                })

            last = data[-1] if data else {}
            prev = data[-2] if len(data) > 1 else last

            return {
                "symbol": symbol,
                "timeframe": timeframe,
                "data": data,
                "last_price": last.get("close"),
                "change": round(last.get("close", 0) - prev.get("close", 0), 2),
                "change_percent": round(
                    ((last.get("close", 0) - prev.get("close", 0)) / prev.get("close", 1)) * 100, 2
                ),
                "volume": last.get("volume", 0),
                "high": last.get("high"),
                "low": last.get("low"),
                "count": len(data),
            }
        except Exception as e:
            logger.error(f"Error fetching data for {symbol}: {e}")
            return {"error": str(e)}

    @staticmethod
    async def get_stock_info(symbol: str) -> Dict:
        """Get stock information and fundamentals."""
        try:
            ticker = yf.Ticker(symbol)
            info = ticker.info
            return {
                "symbol": symbol,
                "name": info.get("longName", info.get("shortName", symbol)),
                "exchange": info.get("exchange", ""),
                "sector": info.get("sector", ""),
                "industry": info.get("industry", ""),
                "market_cap": info.get("marketCap", 0),
                "pe_ratio": info.get("trailingPE"),
                "dividend_yield": info.get("dividendYield"),
                "52w_high": info.get("fiftyTwoWeekHigh"),
                "52w_low": info.get("fiftyTwoWeekLow"),
                "avg_volume": info.get("averageVolume"),
                "beta": info.get("beta"),
            }
        except Exception as e:
            logger.error(f"Error fetching info for {symbol}: {e}")
            return {"error": str(e)}

    @staticmethod
    async def get_multiple_stocks(symbols: List[str]) -> List[Dict]:
        """Fetch data for multiple stocks."""
        results = []
        for symbol in symbols:
            data = await MarketDataService.get_stock_data(symbol, "1d")
            if "error" not in data:
                results.append({
                    "symbol": symbol,
                    "price": data["last_price"],
                    "change": data["change"],
                    "change_percent": data["change_percent"],
                    "volume": data["volume"],
                })
        return results


market_service = MarketDataService()
