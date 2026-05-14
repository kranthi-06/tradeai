"""
NeuroTrade AI — AI Chat & Explanation API Routes
"""
from fastapi import APIRouter
from pydantic import BaseModel
from typing import Optional, Dict
from app.services.copilot_intelligence import copilot_intelligence_service
from app.services.groq_service import groq_service

router = APIRouter(prefix="/ai", tags=["AI Intelligence"])


class ChatRequest(BaseModel):
    message: str
    context: Optional[Dict] = None


class ExplainRequest(BaseModel):
    signal: str
    confidence: float = 0
    trend: str = "NEUTRAL"
    rsi: float = 50
    macd_histogram: float = 0
    candle_patterns: list = []
    reasons: list = []
    risk_level: str = "MODERATE"


@router.post("/chat")
async def ai_chat(request: ChatRequest):
    """Institutional structured AI trading assistant endpoint."""
    intelligence = await copilot_intelligence_service.build_response(request.message, request.context)
    return {
        "response": intelligence.get("summary", ""),
        "intelligence": intelligence,
        "structured": True,
        "model": "market-intelligence-stack-v1",
    }


@router.post("/explain")
async def explain_signal(request: ExplainRequest):
    """Get AI explanation for a trading signal."""
    explanation = await groq_service.explain_signal(request.model_dump())
    return {"explanation": explanation}
