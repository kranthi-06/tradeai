"""
NeuroTrade AI — Groq LLM Service
Uses Groq API for AI explanations, market summaries, and signal reasoning.
IMPORTANT: Groq does NOT generate signals — it only explains them.
"""
import httpx
import json
import logging
from typing import Dict, List, Optional
from app.core.config import settings

logger = logging.getLogger(__name__)

GROQ_API_URL = "https://api.groq.com/openai/v1/chat/completions"


class GroqService:
    """Service for AI-powered explanations and market intelligence."""

    def __init__(self):
        self.api_key = settings.GROQ_API_KEY
        self.model = "llama-3.3-70b-versatile"
        self.headers = {
            "Authorization": f"Bearer {self.api_key}",
            "Content-Type": "application/json",
        }

    async def _call_groq(self, messages: List[Dict], max_tokens: int = 1024, temperature: float = 0.7) -> str:
        """Make a request to Groq API."""
        try:
            async with httpx.AsyncClient(timeout=30.0) as client:
                response = await client.post(
                    GROQ_API_URL,
                    headers=self.headers,
                    json={
                        "model": self.model,
                        "messages": messages,
                        "max_tokens": max_tokens,
                        "temperature": temperature,
                    },
                )
                response.raise_for_status()
                data = response.json()
                return data["choices"][0]["message"]["content"]
        except httpx.HTTPStatusError as e:
            logger.error(f"Groq API error: {e.response.status_code} — {e.response.text[:200]}")
            return ""
        except Exception as e:
            logger.error(f"Groq request error: {e}")
            return ""

    async def explain_signal(self, signal_data: Dict) -> str:
        """Generate AI explanation for a trading signal."""
        messages = [
            {
                "role": "system",
                "content": (
                    "You are a senior quantitative analyst at an institutional trading firm. "
                    "Explain trading signals in clear, professional language. "
                    "Focus on technical reasoning, risk factors, and actionable insights. "
                    "Keep explanations concise (3-5 sentences). "
                    "Do NOT generate new signals — only explain the provided signal data."
                ),
            },
            {
                "role": "user",
                "content": (
                    f"Explain this AI trading signal:\n"
                    f"Signal: {signal_data.get('signal', 'HOLD')}\n"
                    f"Confidence: {signal_data.get('confidence', 0)}%\n"
                    f"Trend: {signal_data.get('trend', 'NEUTRAL')}\n"
                    f"RSI: {signal_data.get('rsi', 'N/A')}\n"
                    f"MACD Histogram: {signal_data.get('macd_histogram', 'N/A')}\n"
                    f"Candle Patterns: {signal_data.get('candle_patterns', [])}\n"
                    f"Reasons: {signal_data.get('reasons', [])}\n"
                    f"Risk Level: {signal_data.get('risk_level', 'MODERATE')}\n\n"
                    f"Provide a professional explanation of why this signal was generated."
                ),
            },
        ]
        return await self._call_groq(messages, max_tokens=300, temperature=0.6)

    async def summarize_market_news(self, news_articles: List[Dict]) -> Dict:
        """Summarize market news into actionable intelligence."""
        if not news_articles:
            return {"summary": "No recent news available.", "sentiment": "NEUTRAL", "key_themes": []}

        headlines = "\n".join([f"- {a.get('title', '')}" for a in news_articles[:12]])

        messages = [
            {
                "role": "system",
                "content": (
                    "You are a financial news analyst. Summarize market news into actionable intelligence. "
                    "Return a JSON object with: summary (2-3 sentences), sentiment (BULLISH/BEARISH/NEUTRAL), "
                    "key_themes (list of 3-5 themes), market_impact (HIGH/MEDIUM/LOW), "
                    "and action_items (list of 2-3 things traders should watch). "
                    "Return ONLY valid JSON, no markdown."
                ),
            },
            {
                "role": "user",
                "content": f"Summarize these market headlines:\n{headlines}",
            },
        ]

        response = await self._call_groq(messages, max_tokens=500, temperature=0.5)

        try:
            # Try to parse JSON response
            clean = response.strip()
            if clean.startswith("```"):
                clean = clean.split("\n", 1)[1].rsplit("```", 1)[0]
            return json.loads(clean)
        except json.JSONDecodeError:
            return {
                "summary": response[:300] if response else "Unable to generate summary.",
                "sentiment": "NEUTRAL",
                "key_themes": [],
                "market_impact": "MEDIUM",
                "action_items": [],
            }

    async def analyze_stock_opportunity(self, stock_data: Dict) -> str:
        """Generate AI analysis for a stock opportunity."""
        messages = [
            {
                "role": "system",
                "content": (
                    "You are a senior equity research analyst. Analyze the provided stock data "
                    "and give a brief professional assessment (3-4 sentences). "
                    "Cover: current momentum, risk factors, and near-term outlook. "
                    "Be objective and data-driven."
                ),
            },
            {
                "role": "user",
                "content": (
                    f"Analyze this stock:\n"
                    f"Symbol: {stock_data.get('symbol', 'N/A')}\n"
                    f"Price: {stock_data.get('price', 'N/A')}\n"
                    f"Change: {stock_data.get('change_percent', 'N/A')}%\n"
                    f"RSI: {stock_data.get('rsi', 'N/A')}\n"
                    f"MACD: {stock_data.get('macd', 'N/A')}\n"
                    f"Volume Ratio: {stock_data.get('volume_ratio', 'N/A')}\n"
                    f"Trend: {stock_data.get('trend', 'N/A')}\n"
                    f"AI Score: {stock_data.get('score', 'N/A')}/100\n"
                ),
            },
        ]
        return await self._call_groq(messages, max_tokens=250, temperature=0.6)

    async def get_ai_chat_response(self, user_message: str, context: Optional[Dict] = None) -> str:
        """AI trading assistant chat."""
        system_prompt = (
            "You are NeuroTrade AI, an institutional-grade AI trading assistant. "
            "You help traders understand market conditions, technical analysis, and trading strategies. "
            "You are knowledgeable about Indian stock markets (NSE/BSE), global markets, "
            "technical indicators, candlestick patterns, and risk management. "
            "Never give direct buy/sell advice. Always mention that past performance doesn't guarantee future results. "
            "Be concise, professional, and data-driven."
        )

        if context:
            system_prompt += f"\n\nCurrent market context: {json.dumps(context)}"

        messages = [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_message},
        ]
        return await self._call_groq(messages, max_tokens=600, temperature=0.7)


groq_service = GroqService()
