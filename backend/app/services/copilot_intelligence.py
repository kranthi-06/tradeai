"""
Institutional AI copilot response builder.

This layer turns the live backend intelligence stack into a compact structured
response that the UI can render as trading cards, meters, badges, and reasoning
panels. It deliberately avoids generic chatbot output.
"""
from __future__ import annotations

import asyncio
import re
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from app.core.database import get_collection
from app.services.opportunity_scanner import DEFAULT_SCAN_LIST, opportunity_scanner
from app.services.signal_fusion import signal_fusion_service


RESERVED_SYMBOL_WORDS = {
    "AI",
    "BUY",
    "SELL",
    "HOLD",
    "LOW",
    "HIGH",
    "RISK",
    "BEST",
    "TODAY",
    "MARKET",
    "OUTLOOK",
    "SECTOR",
    "STOCK",
    "STOCKS",
    "SCALPING",
    "SWING",
    "STRATEGY",
    "OPPORTUNITY",
    "OPPORTUNITIES",
    "RELIABILITY",
    "CONFIDENCE",
}


class CopilotIntelligenceService:
    """Build structured market intelligence responses for assistant queries."""

    async def build_response(self, message: str, context: Optional[Dict[str, Any]] = None) -> Dict[str, Any]:
        context = context or {}
        message = (message or "").strip()
        started = datetime.now(timezone.utc)
        intent = self._detect_intent(message)
        symbol = self._extract_symbol(message, context, intent)
        timeframe = self._timeframe_from_context(context)

        context_signal = self._context_signal(context, symbol)
        context_opportunities = self._context_opportunities(context)

        latest_signals_task = asyncio.create_task(
            self._safe(self._latest_signal_snapshots(symbol), timeout_seconds=2, fallback=[])
        )
        fused_task = None
        scan_task = None

        if symbol and (intent == "symbol_analysis" or not context_signal):
            fused_task = asyncio.create_task(
                self._safe(
                    signal_fusion_service.generate_unified_signal(symbol, timeframe=timeframe, source="copilot"),
                    timeout_seconds=8,
                    fallback=None,
                )
            )

        if self._needs_market_scan(intent, context_opportunities):
            scan_task = asyncio.create_task(
                self._safe(opportunity_scanner.scan_all(), timeout_seconds=10, fallback=None)
            )
        elif symbol and not self._find_opportunity(context_opportunities, symbol):
            scan_task = asyncio.create_task(
                self._safe(opportunity_scanner.scan_all([symbol]), timeout_seconds=7, fallback=None)
            )

        latest_signals = await latest_signals_task
        fused = await fused_task if fused_task else None
        scan = await scan_task if scan_task else None

        scanned_opportunities = self._opportunities_from_scan(scan)
        opportunities = self._dedupe_opportunities(context_opportunities + scanned_opportunities)

        if intent == "symbol_analysis" or (symbol and not opportunities and fused):
            response = self._build_symbol_response(
                message=message,
                symbol=symbol,
                fused=fused,
                context_signal=context_signal,
                opportunity=self._find_opportunity(opportunities, symbol),
                latest_signals=latest_signals,
            )
        elif intent == "risk_intelligence":
            response = self._build_opportunity_response(
                message=message,
                intent=intent,
                opportunities=opportunities,
                latest_signals=latest_signals,
                ranking_mode="risk",
            )
        elif intent == "strategy_intelligence":
            response = self._build_opportunity_response(
                message=message,
                intent=intent,
                opportunities=opportunities,
                latest_signals=latest_signals,
                ranking_mode="strategy",
            )
        elif intent == "portfolio_intelligence":
            response = self._build_opportunity_response(
                message=message,
                intent=intent,
                opportunities=opportunities,
                latest_signals=latest_signals,
                ranking_mode="portfolio",
            )
        elif intent == "forecast_intelligence":
            response = self._build_market_outlook_response(message, opportunities, latest_signals, context)
        else:
            response = self._build_opportunity_response(
                message=message,
                intent="market_opportunities",
                opportunities=opportunities,
                latest_signals=latest_signals,
                ranking_mode="opportunity",
            )

        latency_ms = round((datetime.now(timezone.utc) - started).total_seconds() * 1000)
        response["latency_ms"] = latency_ms
        response["generated_at"] = datetime.now(timezone.utc).isoformat()
        response["query"] = message
        response["intent"] = response.get("intent") or intent
        response["version"] = "institutional-copilot-v1"
        response["data_sources"] = self._unique(response.get("data_sources", []) + self._context_sources(context, fused, scan, latest_signals))
        return response

    async def _safe(self, coro, timeout_seconds: int, fallback: Any):
        try:
            return await asyncio.wait_for(coro, timeout=timeout_seconds)
        except Exception:
            return fallback

    async def _latest_signal_snapshots(self, symbol: Optional[str]) -> List[Dict[str, Any]]:
        try:
            signals = get_collection("signals")
            query = {}
            if symbol:
                query["symbol"] = {"$in": [symbol, self._clean_symbol(symbol)]}
            cursor = signals.find(query).sort("created_at", -1).limit(5)
            rows = await cursor.to_list(length=5)
        except Exception:
            return []

        snapshots = []
        for row in rows:
            created_at = row.get("created_at")
            snapshots.append({
                "symbol": row.get("symbol"),
                "signal": row.get("signal"),
                "confidence": self._num(row.get("confidence")),
                "trend": row.get("trend"),
                "risk": row.get("risk_level"),
                "created_at": created_at.isoformat() if hasattr(created_at, "isoformat") else str(created_at or ""),
                "quality": row.get("quality", {}),
            })
        return snapshots

    def _detect_intent(self, message: str) -> str:
        text = message.lower()
        if any(word in text for word in ["portfolio", "diversified", "allocation", "basket"]):
            return "portfolio_intelligence"
        if self._explicit_symbol(message):
            return "symbol_analysis"
        if any(word in text for word in ["outlook", "forecast", "sector", "sectors", "market state", "today's market"]):
            return "forecast_intelligence"
        if any(word in text for word in ["scalp", "scalping", "swing", "strategy", "setup"]):
            return "strategy_intelligence"
        if any(word in text for word in ["lowest risk", "low-risk", "stable", "safest", "high probability", "risk"]):
            return "risk_intelligence"
        if any(word in text for word in ["opportunity", "opportunities", "best", "strongest", "bullish", "breakout"]):
            return "market_opportunities"
        if self._explicit_symbol(message):
            return "symbol_analysis"
        return "market_opportunities"

    def _extract_symbol(self, message: str, context: Dict[str, Any], intent: str) -> Optional[str]:
        explicit = self._explicit_symbol(message)
        if explicit:
            return self._full_symbol(explicit)

        if intent in {"symbol_analysis", "risk_intelligence"}:
            active = context.get("activeSymbol") or context.get("symbol")
            if active:
                return self._full_symbol(str(active))

            signal = context.get("currentSignal") or {}
            signal_symbol = signal.get("symbol") or signal.get("detectedSymbol") or signal.get("detected_symbol")
            if signal_symbol:
                return self._full_symbol(str(signal_symbol))

        return None

    def _explicit_symbol(self, message: str) -> Optional[str]:
        text = message or ""
        exchange_match = re.search(r"\b([A-Z][A-Z0-9&-]{1,14}\.(?:NS|BO))\b", text, flags=re.IGNORECASE)
        if exchange_match:
            return exchange_match.group(1).upper()

        known = {self._clean_symbol(symbol): symbol for symbol in DEFAULT_SCAN_LIST}
        tokens = re.findall(r"\b[A-Z][A-Z0-9&-]{2,14}\b", text.upper())
        for token in tokens:
            if token in RESERVED_SYMBOL_WORDS:
                continue
            if token in known:
                return known[token]
            if len(token) >= 3:
                return token
        return None

    def _timeframe_from_context(self, context: Dict[str, Any]) -> str:
        timeframe = str(context.get("activeTimeframe") or context.get("timeframe") or "1d")
        return timeframe if timeframe in {"1m", "5m", "15m", "1h", "4h", "1d"} else "1d"

    def _context_signal(self, context: Dict[str, Any], symbol: Optional[str]) -> Dict[str, Any]:
        signal = context.get("currentSignal") or context.get("signal") or {}
        if not isinstance(signal, dict) or not signal:
            return {}
        signal_symbol = signal.get("symbol") or signal.get("detectedSymbol") or signal.get("detected_symbol")
        if symbol and signal_symbol and self._clean_symbol(symbol) != self._clean_symbol(str(signal_symbol)):
            return {}
        return signal

    def _context_opportunities(self, context: Dict[str, Any]) -> List[Dict[str, Any]]:
        opportunities = context.get("opportunities") or context.get("trendingStocks") or []
        if not isinstance(opportunities, list):
            return []
        return [self._normalize_opportunity(item) for item in opportunities if isinstance(item, dict)]

    def _opportunities_from_scan(self, scan: Optional[Dict[str, Any]]) -> List[Dict[str, Any]]:
        if not scan:
            return []
        groups = [
            scan.get("trending", []),
            scan.get("safest", []),
            scan.get("breakout", []),
            scan.get("momentum", []),
            scan.get("all_scanned", []),
        ]
        return [self._normalize_opportunity(item) for group in groups for item in group if isinstance(item, dict)]

    def _normalize_opportunity(self, stock: Dict[str, Any]) -> Dict[str, Any]:
        symbol = stock.get("full_symbol") or stock.get("fullSymbol") or stock.get("symbol") or stock.get("name") or ""
        clean = self._clean_symbol(str(symbol))
        indicators = stock.get("indicators") or {}
        return {
            "symbol": clean,
            "full_symbol": self._full_symbol(str(symbol)) if symbol else clean,
            "name": stock.get("name") or clean,
            "price": self._num(stock.get("price")),
            "change_percent": self._num(stock.get("change_percent", stock.get("changePercent", stock.get("change")))),
            "score": self._num(stock.get("score"), 50),
            "signal": self._action(stock.get("signal") or stock.get("recommendation") or "HOLD"),
            "recommendation": stock.get("recommendation") or stock.get("signal") or "HOLD",
            "risk": self._risk_label(stock.get("risk") or stock.get("risk_level")),
            "category": stock.get("category") or "Active",
            "momentum": stock.get("momentum") or "MEDIUM",
            "momentum_score": self._num(stock.get("momentum_score", stock.get("momentumScore")), 50),
            "trend": stock.get("trend") or indicators.get("trend") or indicators.get("trend_direction"),
            "rsi": self._num(stock.get("rsi") or indicators.get("rsi"), 50),
            "volume_ratio": self._num(indicators.get("volume_ratio", stock.get("volume_ratio")), 1),
            "breakout_potential": bool(stock.get("breakout_potential") or stock.get("breakoutPotential")),
            "ai_analysis": stock.get("ai_analysis") or stock.get("aiAnalysis") or "",
        }

    def _dedupe_opportunities(self, opportunities: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        seen = {}
        for item in opportunities:
            key = self._clean_symbol(item.get("symbol") or item.get("full_symbol") or "")
            if not key:
                continue
            current = seen.get(key)
            if not current or item.get("score", 0) > current.get("score", 0):
                seen[key] = item
        return sorted(seen.values(), key=lambda item: item.get("score", 0), reverse=True)

    def _find_opportunity(self, opportunities: List[Dict[str, Any]], symbol: Optional[str]) -> Optional[Dict[str, Any]]:
        if not symbol:
            return None
        clean = self._clean_symbol(symbol)
        for item in opportunities:
            if self._clean_symbol(item.get("symbol") or item.get("full_symbol") or "") == clean:
                return item
        return None

    def _needs_market_scan(self, intent: str, opportunities: List[Dict[str, Any]]) -> bool:
        if len(opportunities) >= 5:
            return False
        return intent in {
            "market_opportunities",
            "risk_intelligence",
            "strategy_intelligence",
            "forecast_intelligence",
            "portfolio_intelligence",
        }

    def _build_symbol_response(
        self,
        message: str,
        symbol: str,
        fused: Optional[Dict[str, Any]],
        context_signal: Dict[str, Any],
        opportunity: Optional[Dict[str, Any]],
        latest_signals: List[Dict[str, Any]],
    ) -> Dict[str, Any]:
        signal = {}
        indicators = {}
        quality = {}
        sentiment = {}
        if fused:
            signal = fused.get("signal_payload") or fused.get("signal") or {}
            indicators = fused.get("indicators") or {}
            quality = fused.get("quality") or {}
            sentiment = fused.get("sentiment") or {}

        if context_signal:
            signal = {**context_signal, **signal}

        opportunity = opportunity or {}
        display_symbol = self._clean_symbol(symbol)
        action = self._action(signal.get("signal") or opportunity.get("signal") or "HOLD")
        confidence = self._bounded(self._num(signal.get("confidence"), opportunity.get("score", 50)))
        trend = str(signal.get("trend") or opportunity.get("trend") or indicators.get("trend_direction") or "NEUTRAL").upper()
        risk = self._risk_label(signal.get("risk_level") or signal.get("riskLevel") or opportunity.get("risk"))
        reliability_value = self._bounded(self._num(signal.get("reliability"), quality.get("quality_score", confidence)))
        reliability = self._reliability_label(reliability_value, confidence, risk)
        volatility = str(indicators.get("volatility") or signal.get("volatility") or "MEDIUM").upper()
        volatility_value = self._volatility_value(volatility, signal)
        volume_ratio = self._num(indicators.get("volume_ratio") or opportunity.get("volume_ratio"), 1)
        regime = self._regime_label(action, trend, volatility)
        liquidity = self._liquidity_label(volume_ratio)
        forecast = self._forecast(signal, confidence, trend, volatility, risk)
        reasons = self._reasons(signal, indicators, opportunity)
        trade = self._trade_intelligence(signal, action, confidence, risk)

        summary = (
            f"{display_symbol} shows {regime.lower()} with {action} AI bias, "
            f"{round(confidence)}% confidence, {reliability.lower()} reliability, and {risk.lower()} risk. "
            f"The strongest evidence is {reasons[0].lower() if reasons else 'mixed market evidence'}."
        )

        response = {
            "type": "symbol_analysis",
            "intent": "symbol_analysis",
            "title": "SYMBOL ANALYSIS",
            "symbol": display_symbol,
            "action": action,
            "tone": self._tone_for_action(action),
            "summary": summary,
            "market_state": [
                {"label": "Regime", "value": regime, "tone": self._tone_for_trend(trend, action)},
                {"label": "Volatility", "value": volatility, "tone": self._tone_for_volatility(volatility)},
                {"label": "Liquidity", "value": liquidity, "tone": "bullish" if volume_ratio >= 1.25 else "neutral"},
            ],
            "consensus": {
                "bias": action,
                "confidence": round(confidence),
                "reliability": reliability,
                "risk": risk,
                "alignment": self._consensus_alignment(signal, trend, confidence),
            },
            "meters": [
                {"label": "AI Consensus", "value": round(confidence), "tone": self._tone_for_action(action)},
                {"label": "Reliability", "value": round(reliability_value), "tone": "bullish" if reliability_value >= 72 else "neutral"},
                {"label": "Risk Pressure", "value": round(self._risk_value(risk, signal)), "tone": self._tone_for_risk(risk)},
                {"label": "Volatility", "value": round(volatility_value), "tone": self._tone_for_volatility(volatility)},
            ],
            "key_signals": self._key_signal_cards(signal, indicators, opportunity, reasons),
            "trade_intelligence": trade,
            "forecast": forecast,
            "reasoning": self._reasoning_panels(signal, indicators, opportunity, sentiment, latest_signals),
            "data_sources": ["live_signal_engine", "signal_fusion", "technical_indicators"],
        }
        if opportunity:
            response["data_sources"].append("opportunity_ranking_engine")
        if sentiment:
            response["data_sources"].append("sentiment_consensus")
        return response

    def _build_opportunity_response(
        self,
        message: str,
        intent: str,
        opportunities: List[Dict[str, Any]],
        latest_signals: List[Dict[str, Any]],
        ranking_mode: str,
    ) -> Dict[str, Any]:
        ranked = self._rank_opportunities(opportunities, ranking_mode)
        breadth = self._market_breadth(opportunities)
        title_map = {
            "risk": "RISK INTELLIGENCE",
            "strategy": "STRATEGY INTELLIGENCE",
            "portfolio": "PORTFOLIO INTELLIGENCE",
            "opportunity": "MARKET OPPORTUNITIES",
        }
        top = ranked[0] if ranked else None
        action = top.get("signal", "HOLD") if top else "HOLD"
        confidence = round(top.get("score", 50)) if top else 50

        if not ranked:
            return self._empty_response(
                title=title_map.get(ranking_mode, "MARKET INTELLIGENCE"),
                intent=intent,
                summary="Live opportunity intelligence is waiting for backend market scans or websocket signal context.",
            )

        summary = (
            f"{top['symbol']} ranks highest for {ranking_mode} selection with {confidence}% AI score, "
            f"{top['risk'].lower()} risk, {top['momentum'].lower()} momentum, and {top['signal']} bias. "
            f"Market breadth is {breadth['regime'].lower()} across {breadth['count']} active symbols."
        )

        return {
            "type": "opportunity_ranking",
            "intent": intent,
            "title": title_map.get(ranking_mode, "MARKET OPPORTUNITIES"),
            "symbol": top["symbol"],
            "action": action,
            "tone": self._tone_for_action(action),
            "summary": summary,
            "market_state": [
                {"label": "Market Regime", "value": breadth["regime"], "tone": breadth["tone"]},
                {"label": "Buy Breadth", "value": f"{breadth['buy_count']}/{breadth['count']}", "tone": "bullish" if breadth["buy_count"] else "neutral"},
                {"label": "Low Risk Pool", "value": f"{breadth['low_risk_count']} symbols", "tone": "bullish" if breadth["low_risk_count"] else "warning"},
            ],
            "consensus": {
                "bias": action,
                "confidence": confidence,
                "reliability": self._reliability_label(confidence, confidence, top.get("risk")),
                "risk": top.get("risk"),
                "alignment": self._ranking_alignment(ranking_mode, top),
            },
            "meters": [
                {"label": "Opportunity Quality", "value": confidence, "tone": self._tone_for_action(action)},
                {"label": "Market Breadth", "value": breadth["breadth_score"], "tone": breadth["tone"]},
                {"label": "Low Risk Supply", "value": min(100, breadth["low_risk_count"] * 18), "tone": "bullish"},
                {"label": "Momentum Supply", "value": breadth["momentum_score"], "tone": "neutral"},
            ],
            "ranked_opportunities": ranked[:6],
            "key_signals": self._market_signal_cards(ranked, breadth, ranking_mode),
            "forecast": self._market_forecast(breadth, top),
            "reasoning": self._ranking_reasoning(ranking_mode, ranked, breadth, latest_signals),
            "data_sources": ["opportunity_ranking_engine", "risk_engine", "volatility_engine"],
        }

    def _build_market_outlook_response(
        self,
        message: str,
        opportunities: List[Dict[str, Any]],
        latest_signals: List[Dict[str, Any]],
        context: Dict[str, Any],
    ) -> Dict[str, Any]:
        ranked = self._rank_opportunities(opportunities, "opportunity")
        breadth = self._market_breadth(opportunities)
        sentiment = context.get("overallSentiment") or context.get("sentiment") or "NEUTRAL"
        top = ranked[0] if ranked else None
        action = top.get("signal", "HOLD") if top else "HOLD"
        confidence = round(breadth["breadth_score"] or (top.get("score", 50) if top else 50))

        if not ranked:
            return self._empty_response(
                title="FORECAST INTELLIGENCE",
                intent="forecast_intelligence",
                summary="Market outlook needs a fresh opportunity scan, active signal stream, or sentiment snapshot before issuing a structured view.",
            )

        summary = (
            f"Current market outlook is {breadth['regime'].lower()} with {sentiment} sentiment and "
            f"{breadth['buy_count']} bullish candidates from {breadth['count']} scanned symbols. "
            f"{top['symbol']} is the strongest active opportunity."
        )

        return {
            "type": "market_outlook",
            "intent": "forecast_intelligence",
            "title": "FORECAST INTELLIGENCE",
            "symbol": top["symbol"],
            "action": action,
            "tone": breadth["tone"],
            "summary": summary,
            "market_state": [
                {"label": "Market Regime", "value": breadth["regime"], "tone": breadth["tone"]},
                {"label": "Sentiment", "value": str(sentiment).upper(), "tone": self._tone_for_sentiment(sentiment)},
                {"label": "Volatility", "value": breadth["volatility"], "tone": self._tone_for_volatility(breadth["volatility"])},
            ],
            "consensus": {
                "bias": action,
                "confidence": confidence,
                "reliability": self._reliability_label(confidence, confidence, "MODERATE"),
                "risk": breadth["risk"],
                "alignment": "Breadth, opportunity ranking, and latest signal memory are being combined.",
            },
            "meters": [
                {"label": "Bullish Breadth", "value": breadth["breadth_score"], "tone": breadth["tone"]},
                {"label": "Opportunity Density", "value": min(100, len(ranked) * 12), "tone": "bullish"},
                {"label": "Risk Pressure", "value": breadth["risk_pressure"], "tone": self._tone_for_risk(breadth["risk"])},
                {"label": "Momentum Supply", "value": breadth["momentum_score"], "tone": "neutral"},
            ],
            "ranked_opportunities": ranked[:5],
            "key_signals": self._market_signal_cards(ranked, breadth, "forecast"),
            "forecast": self._market_forecast(breadth, top),
            "reasoning": self._ranking_reasoning("forecast", ranked, breadth, latest_signals),
            "data_sources": ["opportunity_ranking_engine", "market_regime_intelligence", "predictive_simulation"],
        }

    def _empty_response(self, title: str, intent: str, summary: str) -> Dict[str, Any]:
        return {
            "type": "awaiting_live_context",
            "intent": intent,
            "title": title,
            "action": "HOLD",
            "tone": "neutral",
            "summary": summary,
            "market_state": [
                {"label": "Backend Context", "value": "WAITING", "tone": "warning"},
                {"label": "Signal Stream", "value": "NO FRESH FRAME", "tone": "warning"},
                {"label": "Opportunity Scan", "value": "PENDING", "tone": "neutral"},
            ],
            "consensus": {
                "bias": "HOLD",
                "confidence": 0,
                "reliability": "Low",
                "risk": "UNKNOWN",
                "alignment": "No live market stack payload was available inside the latency window.",
            },
            "meters": [
                {"label": "AI Consensus", "value": 0, "tone": "neutral"},
                {"label": "Data Freshness", "value": 0, "tone": "warning"},
            ],
            "key_signals": [],
            "forecast": [],
            "reasoning": [
                {
                    "title": "Why no trade view was produced",
                    "text": "The copilot only produces market intelligence when live signals, scanner output, or workspace context is available.",
                }
            ],
            "data_sources": [],
        }

    def _rank_opportunities(self, opportunities: List[Dict[str, Any]], mode: str) -> List[Dict[str, Any]]:
        if mode == "risk":
            ranked = sorted(
                opportunities,
                key=lambda item: (
                    self._risk_sort(item.get("risk")),
                    -item.get("score", 0),
                    -item.get("momentum_score", 0),
                ),
            )
        elif mode == "strategy":
            ranked = sorted(
                opportunities,
                key=lambda item: -(
                    item.get("score", 0) * 0.45
                    + item.get("momentum_score", 0) * 0.35
                    + min(item.get("volume_ratio", 1) * 12, 20)
                ),
            )
        elif mode == "portfolio":
            ranked = self._portfolio_rank(opportunities)
        else:
            ranked = sorted(
                opportunities,
                key=lambda item: -(
                    item.get("score", 0)
                    + (8 if item.get("signal") == "BUY" else 0)
                    + (5 if item.get("breakout_potential") else 0)
                    - (6 if item.get("risk") == "HIGH" else 0)
                ),
            )

        cards = []
        for index, item in enumerate(ranked[:8], start=1):
            cards.append({
                "rank": index,
                "symbol": item.get("symbol"),
                "name": item.get("name"),
                "signal": item.get("signal"),
                "score": round(item.get("score", 0)),
                "risk": item.get("risk"),
                "momentum": item.get("momentum"),
                "trend": item.get("trend") or "MIXED",
                "price": item.get("price"),
                "change_percent": item.get("change_percent"),
                "category": item.get("category"),
                "entry_quality": self._entry_quality(item.get("score", 0), item.get("risk")),
                "reason": self._opportunity_reason(item, mode),
                "tone": self._tone_for_action(item.get("signal")),
            })
        return cards

    def _portfolio_rank(self, opportunities: List[Dict[str, Any]]) -> List[Dict[str, Any]]:
        ranked = sorted(opportunities, key=lambda item: -(item.get("score", 0) - (8 if item.get("risk") == "HIGH" else 0)))
        selected = []
        seen_categories = set()
        for item in ranked:
            category = item.get("category") or item.get("risk") or "Active"
            if category in seen_categories and len(selected) < 3:
                continue
            selected.append(item)
            seen_categories.add(category)
            if len(selected) >= 8:
                break
        return selected or ranked

    def _market_breadth(self, opportunities: List[Dict[str, Any]]) -> Dict[str, Any]:
        count = len(opportunities)
        if count == 0:
            return {
                "count": 0,
                "buy_count": 0,
                "low_risk_count": 0,
                "breadth_score": 0,
                "momentum_score": 0,
                "risk_pressure": 0,
                "regime": "Awaiting Live Scan",
                "tone": "neutral",
                "risk": "UNKNOWN",
                "volatility": "UNKNOWN",
            }

        buy_count = sum(1 for item in opportunities if item.get("signal") == "BUY")
        sell_count = sum(1 for item in opportunities if item.get("signal") == "SELL")
        low_risk_count = sum(1 for item in opportunities if item.get("risk") == "LOW")
        high_risk_count = sum(1 for item in opportunities if item.get("risk") == "HIGH")
        avg_score = sum(item.get("score", 0) for item in opportunities) / count
        avg_momentum = sum(item.get("momentum_score", 0) for item in opportunities) / count
        breadth_score = round((buy_count / count) * 100)
        risk_pressure = round((high_risk_count / count) * 100)

        if buy_count > sell_count and avg_score >= 58:
            regime = "Bullish Opportunity Expansion"
            tone = "bullish"
        elif sell_count > buy_count:
            regime = "Bearish Risk Rotation"
            tone = "bearish"
        else:
            regime = "Selective Range Market"
            tone = "neutral"

        return {
            "count": count,
            "buy_count": buy_count,
            "low_risk_count": low_risk_count,
            "breadth_score": breadth_score,
            "momentum_score": round(avg_momentum),
            "risk_pressure": risk_pressure,
            "regime": regime,
            "tone": tone,
            "risk": "HIGH" if risk_pressure >= 40 else "LOW" if low_risk_count >= max(2, count // 3) else "MODERATE",
            "volatility": "HIGH" if risk_pressure >= 40 else "LOW" if low_risk_count >= max(2, count // 3) else "MEDIUM",
        }

    def _forecast(self, signal: Dict[str, Any], confidence: float, trend: str, volatility: str, risk: str) -> List[Dict[str, Any]]:
        probabilities = signal.get("probabilities") if isinstance(signal.get("probabilities"), dict) else {}
        continuation = self._num(probabilities.get("continuation"), None)
        reversal = self._num(probabilities.get("reversal"), None)
        vol_expansion = self._num(probabilities.get("volatility_expansion"), None)

        trend_bonus = 8 if trend in {"UP", "BULLISH"} else -4 if trend in {"DOWN", "BEARISH"} else 0
        if continuation is None:
            continuation = self._bounded((confidence * 0.74) + trend_bonus + (4 if risk == "LOW" else -6 if risk == "HIGH" else 0), 35, 92)
        if reversal is None:
            reversal = self._bounded(100 - continuation - (6 if risk == "LOW" else 0), 8, 58)
        if vol_expansion is None:
            vol_expansion = self._volatility_value(volatility, signal)

        return [
            {"label": "Continuation", "value": round(continuation), "suffix": "%", "tone": "bullish" if continuation >= 60 else "neutral"},
            {"label": "Reversal", "value": round(reversal), "suffix": "%", "tone": "warning" if reversal >= 35 else "neutral"},
            {"label": "Volatility Expansion", "value": round(vol_expansion), "suffix": "%", "tone": self._tone_for_volatility(volatility)},
        ]

    def _market_forecast(self, breadth: Dict[str, Any], top: Optional[Dict[str, Any]]) -> List[Dict[str, Any]]:
        continuation = self._bounded((breadth.get("breadth_score", 0) * 0.55) + (breadth.get("momentum_score", 0) * 0.35), 20, 88)
        reversal = self._bounded(breadth.get("risk_pressure", 0) + (15 if breadth.get("tone") == "bearish" else 8), 8, 70)
        return [
            {"label": "Opportunity Continuation", "value": round(continuation), "suffix": "%", "tone": breadth.get("tone", "neutral")},
            {"label": "Rotation/Reversal", "value": round(reversal), "suffix": "%", "tone": "warning" if reversal >= 35 else "neutral"},
            {"label": "Top Setup Confidence", "value": round(top.get("score", 0) if top else 0), "suffix": "%", "tone": self._tone_for_action(top.get("signal") if top else "HOLD")},
        ]

    def _key_signal_cards(
        self,
        signal: Dict[str, Any],
        indicators: Dict[str, Any],
        opportunity: Dict[str, Any],
        reasons: List[str],
    ) -> List[Dict[str, Any]]:
        cards = []
        for reason in reasons[:4]:
            cards.append({"label": reason, "detail": self._reason_detail(reason), "tone": self._tone_for_text(reason)})

        breakout = signal.get("breakout_alert") or signal.get("breakoutAlert")
        if breakout and "no confirmed" not in str(breakout).lower():
            cards.append({"label": "Breakout pressure detected", "detail": str(breakout), "tone": "bullish"})

        volume_ratio = self._num(indicators.get("volume_ratio") or opportunity.get("volume_ratio"), 1)
        if volume_ratio >= 1.25:
            cards.append({"label": "Liquidity participation above baseline", "detail": f"Volume ratio {volume_ratio:.2f}x", "tone": "bullish"})

        return cards[:6]

    def _market_signal_cards(self, ranked: List[Dict[str, Any]], breadth: Dict[str, Any], mode: str) -> List[Dict[str, Any]]:
        cards = []
        if ranked:
            top = ranked[0]
            cards.append({
                "label": f"{top['symbol']} leads the stack",
                "detail": f"{top['score']} score, {top['risk']} risk, {top['momentum']} momentum",
                "tone": top.get("tone", "neutral"),
            })
        cards.append({
            "label": "Breadth confirms selectivity" if breadth["breadth_score"] < 50 else "Bullish breadth is expanding",
            "detail": f"{breadth['buy_count']} BUY candidates across {breadth['count']} symbols",
            "tone": breadth["tone"],
        })
        cards.append({
            "label": "Risk engine favors filtered exposure" if mode == "risk" else "Ranking engine is prioritizing clean setups",
            "detail": f"{breadth['low_risk_count']} low-risk symbols, {breadth['risk_pressure']}% high-risk pressure",
            "tone": "bullish" if breadth["risk_pressure"] < 35 else "warning",
        })
        return cards

    def _trade_intelligence(self, signal: Dict[str, Any], action: str, confidence: float, risk: str) -> Dict[str, Any]:
        alignment = signal.get("timeframe_alignment") or signal.get("timeframeAlignment") or {}
        if isinstance(alignment, dict):
            timeframe_alignment = alignment.get("label") or alignment.get("state") or alignment.get("alignment") or "Primary timeframe aligned"
        else:
            timeframe_alignment = str(alignment or "Primary timeframe aligned")

        return {
            "suggested_action": action,
            "entry_quality": self._entry_quality(confidence, risk),
            "risk_window": "Controlled" if risk in {"LOW", "MODERATE"} else "Elevated",
            "timeframe_alignment": timeframe_alignment,
            "entry_price": signal.get("entry_price") or signal.get("entryPrice"),
            "stop_loss": signal.get("stop_loss") or signal.get("stopLoss"),
            "take_profit": signal.get("take_profit") or signal.get("takeProfit"),
        }

    def _reasoning_panels(
        self,
        signal: Dict[str, Any],
        indicators: Dict[str, Any],
        opportunity: Dict[str, Any],
        sentiment: Dict[str, Any],
        latest_signals: List[Dict[str, Any]],
    ) -> List[Dict[str, Any]]:
        reasons = self._reasons(signal, indicators, opportunity)
        panels = [
            {
                "title": "Why this signal exists",
                "text": " ".join(reasons[:3]) if reasons else "The engine is waiting for stronger technical, flow, or sentiment confirmation.",
            },
            {
                "title": "Why risk is classified this way",
                "text": self._risk_reason(signal, indicators),
            },
            {
                "title": "Why confidence moved here",
                "text": self._confidence_reason(signal, indicators, opportunity),
            },
        ]
        if sentiment:
            panels.append({
                "title": "Sentiment layer",
                "text": f"News sentiment is {sentiment.get('overall', 'NEUTRAL')} with score {sentiment.get('score', 50)} and sample size {sentiment.get('sample_size', 0)}.",
            })
        if latest_signals:
            last = latest_signals[0]
            panels.append({
                "title": "Active signal memory",
                "text": f"Latest stored signal was {last.get('signal', 'HOLD')} at {round(last.get('confidence') or 0)}% confidence with {last.get('risk') or 'unknown'} risk.",
            })
        return panels

    def _ranking_reasoning(
        self,
        mode: str,
        ranked: List[Dict[str, Any]],
        breadth: Dict[str, Any],
        latest_signals: List[Dict[str, Any]],
    ) -> List[Dict[str, Any]]:
        top = ranked[0] if ranked else {}
        panels = [
            {
                "title": "Why these names rank highest",
                "text": f"The ranking blends AI score, signal bias, trend, risk classification, momentum, and live volume participation. {top.get('symbol', 'No symbol')} leads because {top.get('reason', 'it has the cleanest current evidence stack')}.",
            },
            {
                "title": "Risk interpretation",
                "text": f"The risk engine sees {breadth['risk_pressure']}% high-risk pressure and {breadth['low_risk_count']} low-risk symbols, so exposure should stay {'selective' if breadth['risk_pressure'] >= 25 else 'constructive'}.",
            },
            {
                "title": "Forecast logic",
                "text": f"The predictive layer is using market breadth ({breadth['breadth_score']}%), average momentum ({breadth['momentum_score']}%), and top setup quality to estimate continuation versus rotation.",
            },
        ]
        if latest_signals:
            panels.append({
                "title": "Signal database context",
                "text": f"{len(latest_signals)} recent stored signals were included as active memory for consistency checks.",
            })
        return panels

    def _reasons(self, signal: Dict[str, Any], indicators: Dict[str, Any], opportunity: Dict[str, Any]) -> List[str]:
        raw = signal.get("reasons") or signal.get("reason") or []
        if isinstance(raw, str):
            reasons = [raw]
        elif isinstance(raw, list):
            reasons = [str(item) for item in raw if item]
        else:
            reasons = []

        trend = signal.get("trend") or indicators.get("trend_direction") or opportunity.get("trend")
        rsi = self._num(indicators.get("rsi") or opportunity.get("rsi"), None)
        macd_hist = self._num((indicators.get("macd") or {}).get("histogram"), None)
        volume_ratio = self._num(indicators.get("volume_ratio") or opportunity.get("volume_ratio"), 1)

        if trend and not any("trend" in item.lower() for item in reasons):
            reasons.append(f"Trend structure is {str(trend).upper()}")
        if rsi is not None and not any("rsi" in item.lower() for item in reasons):
            reasons.append(f"RSI at {rsi:.1f} defines the momentum zone")
        if macd_hist is not None and not any("macd" in item.lower() for item in reasons):
            reasons.append("MACD histogram is positive" if macd_hist > 0 else "MACD histogram is negative")
        if volume_ratio >= 1.25:
            reasons.append(f"Volume participation is {volume_ratio:.2f}x normal")
        if opportunity.get("breakout_potential"):
            reasons.append("Opportunity scanner detects breakout proximity")
        return reasons[:6]

    @staticmethod
    def _reason_detail(reason: str) -> str:
        lower = reason.lower()
        if "macd" in lower:
            return "Momentum confirmation layer"
        if "rsi" in lower:
            return "Mean-reversion and momentum filter"
        if "volume" in lower or "liquidity" in lower:
            return "Participation and liquidity filter"
        if "trend" in lower:
            return "Directional structure filter"
        if "breakout" in lower:
            return "Price-location and resistance filter"
        return "Signal fusion evidence"

    def _risk_reason(self, signal: Dict[str, Any], indicators: Dict[str, Any]) -> str:
        risk = self._risk_label(signal.get("risk_level") or signal.get("riskLevel"))
        volatility = indicators.get("volatility") or "MEDIUM"
        rsi = self._num(indicators.get("rsi"), 50)
        return f"Risk is {risk.lower()} because volatility is {str(volatility).lower()}, RSI is {rsi:.1f}, and confidence is {round(self._num(signal.get('confidence'), 0))}%."

    def _confidence_reason(self, signal: Dict[str, Any], indicators: Dict[str, Any], opportunity: Dict[str, Any]) -> str:
        components = signal.get("component_scores") or {}
        if components:
            strongest = sorted(components.items(), key=lambda item: item[1], reverse=True)[:2]
            labels = ", ".join(f"{key.replace('_', ' ')} {round(value)}" for key, value in strongest)
            return f"Confidence is being supported by {labels}, with opportunity score {round(opportunity.get('score', 0)) if opportunity else 'not scanned'}."
        return f"Confidence is derived from AI score {round(opportunity.get('score', self._num(signal.get('confidence'), 50)))} plus trend, risk, and volatility confirmation."

    def _opportunity_reason(self, item: Dict[str, Any], mode: str) -> str:
        if mode == "risk":
            return f"{item.get('risk')} risk with {round(item.get('score', 0))}% AI quality"
        if mode == "strategy":
            return f"{item.get('momentum')} momentum and {item.get('volume_ratio', 1):.2f}x volume participation"
        if mode == "portfolio":
            return f"{item.get('category')} exposure with {item.get('risk')} risk"
        return f"{item.get('signal')} bias, {item.get('trend') or 'mixed'} trend, {round(item.get('score', 0))}% score"

    @staticmethod
    def _context_sources(context: Dict[str, Any], fused, scan, latest_signals) -> List[str]:
        sources = []
        if context:
            sources.append("workspace_context")
        if context.get("currentSignal"):
            sources.append("websocket_signal_stream")
        if context.get("opportunities") or context.get("trendingStocks"):
            sources.append("active_opportunity_store")
        if context.get("latestNews"):
            sources.append("news_intelligence")
        if fused:
            sources.append("ai_consensus_engine")
        if scan:
            sources.append("live_market_scan")
        if latest_signals:
            sources.append("active_signal_database")
        return sources

    @staticmethod
    def _unique(items: List[str]) -> List[str]:
        seen = set()
        result = []
        for item in items:
            if item and item not in seen:
                seen.add(item)
                result.append(item)
        return result

    @staticmethod
    def _clean_symbol(symbol: str) -> str:
        return str(symbol or "").upper().replace(".NS", "").replace(".BO", "").strip()

    def _full_symbol(self, symbol: str) -> str:
        symbol = str(symbol or "").upper().strip()
        if not symbol:
            return symbol
        if "." in symbol or symbol.startswith("^"):
            return symbol
        return f"{self._clean_symbol(symbol)}.NS"

    @staticmethod
    def _num(value: Any, fallback: Optional[float] = 0) -> Optional[float]:
        try:
            if value is None or value == "":
                return fallback
            return float(value)
        except (TypeError, ValueError):
            return fallback

    @staticmethod
    def _bounded(value: Any, low: float = 0, high: float = 100) -> float:
        try:
            number = float(value)
        except (TypeError, ValueError):
            number = low
        return max(low, min(high, number))

    @staticmethod
    def _action(value: Any) -> str:
        text = str(value or "HOLD").upper()
        if "SELL" in text:
            return "SELL"
        if "BUY" in text:
            return "BUY"
        return "HOLD"

    @staticmethod
    def _risk_label(value: Any) -> str:
        text = str(value or "MODERATE").upper()
        if text in {"LOW", "MEDIUM", "MODERATE", "HIGH"}:
            return "MODERATE" if text == "MEDIUM" else text
        return "MODERATE"

    @staticmethod
    def _risk_sort(risk: Any) -> int:
        return {"LOW": 0, "MODERATE": 1, "HIGH": 2}.get(str(risk).upper(), 1)

    def _risk_value(self, risk: str, signal: Dict[str, Any]) -> float:
        explicit = self._num(signal.get("risk_score") or signal.get("riskScore"), None)
        if explicit is not None:
            return self._bounded(explicit)
        return {"LOW": 26, "MODERATE": 52, "HIGH": 82}.get(risk, 50)

    def _volatility_value(self, volatility: str, signal: Dict[str, Any]) -> float:
        explicit = self._num(signal.get("volatility_score") or signal.get("volatilityScore"), None)
        if explicit is not None:
            return self._bounded(explicit)
        return {"LOW": 24, "MEDIUM": 52, "MODERATE": 52, "HIGH": 82}.get(str(volatility).upper(), 52)

    @staticmethod
    def _reliability_label(value: float, confidence: float, risk: str) -> str:
        score = max(value, confidence * 0.92)
        if risk == "HIGH":
            score -= 8
        if score >= 75:
            return "High"
        if score >= 58:
            return "Medium"
        return "Low"

    @staticmethod
    def _entry_quality(score: float, risk: str) -> str:
        if score >= 72 and risk in {"LOW", "MODERATE"}:
            return "Strong"
        if score >= 58 and risk != "HIGH":
            return "Selective"
        if risk == "HIGH":
            return "Weak until risk compresses"
        return "Neutral"

    @staticmethod
    def _regime_label(action: str, trend: str, volatility: str) -> str:
        if action == "BUY" and trend in {"UP", "BULLISH"}:
            return "Bullish Continuation" if volatility != "HIGH" else "Bullish But Volatile"
        if action == "SELL" and trend in {"DOWN", "BEARISH"}:
            return "Bearish Continuation"
        if trend in {"UP", "BULLISH"}:
            return "Constructive Pullback"
        if trend in {"DOWN", "BEARISH"}:
            return "Defensive Rotation"
        return "Range Consolidation"

    @staticmethod
    def _liquidity_label(volume_ratio: float) -> str:
        if volume_ratio >= 1.8:
            return "Strong liquidity support"
        if volume_ratio >= 1.2:
            return "Moderate liquidity support"
        if volume_ratio <= 0.7:
            return "Thin participation"
        return "Normal participation"

    @staticmethod
    def _consensus_alignment(signal: Dict[str, Any], trend: str, confidence: float) -> str:
        consensus = signal.get("consensus") if isinstance(signal.get("consensus"), dict) else {}
        if consensus.get("label"):
            return str(consensus["label"])
        if confidence >= 75 and trend in {"UP", "BULLISH", "DOWN", "BEARISH"}:
            return "Trend, momentum, and risk filters are aligned."
        if confidence >= 60:
            return "Consensus is constructive but still selective."
        return "Consensus is mixed; the engine is avoiding overconfidence."

    @staticmethod
    def _ranking_alignment(mode: str, top: Dict[str, Any]) -> str:
        if mode == "risk":
            return "Risk engine prioritized low drawdown pressure before upside."
        if mode == "strategy":
            return "Strategy engine prioritized momentum, volume, and setup cleanliness."
        if mode == "portfolio":
            return "Portfolio engine prioritized diversified clean opportunities."
        return f"{top.get('symbol')} has the strongest combined opportunity score right now."

    @staticmethod
    def _tone_for_action(action: Any) -> str:
        action = str(action or "HOLD").upper()
        if action == "BUY":
            return "bullish"
        if action == "SELL":
            return "bearish"
        return "neutral"

    @staticmethod
    def _tone_for_trend(trend: str, action: str) -> str:
        trend = str(trend).upper()
        if trend in {"UP", "BULLISH"} or action == "BUY":
            return "bullish"
        if trend in {"DOWN", "BEARISH"} or action == "SELL":
            return "bearish"
        return "neutral"

    @staticmethod
    def _tone_for_risk(risk: str) -> str:
        if risk == "LOW":
            return "bullish"
        if risk == "HIGH":
            return "bearish"
        return "warning"

    @staticmethod
    def _tone_for_volatility(volatility: str) -> str:
        volatility = str(volatility).upper()
        if volatility == "LOW":
            return "bullish"
        if volatility == "HIGH":
            return "warning"
        return "neutral"

    @staticmethod
    def _tone_for_sentiment(sentiment: Any) -> str:
        text = str(sentiment or "").upper()
        if "BULL" in text or "POS" in text:
            return "bullish"
        if "BEAR" in text or "NEG" in text:
            return "bearish"
        return "neutral"

    @staticmethod
    def _tone_for_text(text: str) -> str:
        lower = str(text).lower()
        if any(word in lower for word in ["positive", "bullish", "support", "up", "breakout", "above"]):
            return "bullish"
        if any(word in lower for word in ["negative", "bearish", "down", "risk", "overbought", "below"]):
            return "warning"
        return "neutral"


copilot_intelligence_service = CopilotIntelligenceService()
