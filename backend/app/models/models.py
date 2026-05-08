"""
NeuroTrade AI — MongoDB Document Models (Pydantic schemas)
These are NOT SQLAlchemy models — they define the document structure for MongoDB.
"""
from datetime import datetime, timezone
from typing import Optional, List, Dict
from pydantic import BaseModel, Field


class UserDoc(BaseModel):
    """User document schema for MongoDB."""
    email: str
    username: str
    hashed_password: str
    full_name: str = ""
    is_active: bool = True
    is_admin: bool = False
    watchlist: List[str] = []
    settings: Dict = {"theme": "dark", "notifications": True}
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
    updated_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class SignalDoc(BaseModel):
    """AI Signal document schema."""
    symbol: str
    signal: str  # BUY / SELL / HOLD
    confidence: float
    trend: str
    trend_strength: float = 0
    reasons: List[str] = []
    entry_price: float = 0
    stop_loss: float = 0
    take_profit: float = 0
    risk_level: str = "MODERATE"
    timeframe: str = "1d"
    indicators_snapshot: Dict = {}
    ai_explanation: str = ""
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class SentimentDoc(BaseModel):
    """Sentiment analysis document schema."""
    symbol: Optional[str] = None
    source: str
    title: str
    description: str = ""
    sentiment: str  # POSITIVE / NEGATIVE / NEUTRAL
    score: float
    impact: str = "MEDIUM"
    url: str = ""
    analyzed_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class PredictionDoc(BaseModel):
    """AI prediction document schema."""
    symbol: str
    user_id: Optional[str] = None
    signal: str
    confidence: float
    trend: str
    reasons: List[str] = []
    entry_price: float = 0
    stop_loss: float = 0
    take_profit: float = 0
    risk_level: str = "MODERATE"
    model_version: str = "v2.0"
    features_used: Dict = {}
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class NewsDoc(BaseModel):
    """News article document schema."""
    title: str
    description: str = ""
    source: str
    url: str = ""
    image_url: str = ""
    sentiment: str = "NEUTRAL"
    sentiment_score: float = 0.5
    impact: str = "MEDIUM"
    published_at: str = ""
    fetched_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class ChartAnalysisDoc(BaseModel):
    """Chart analysis document schema."""
    symbol: str = ""
    source: str = "upload"
    patterns_detected: List[str] = []
    support_levels: List[float] = []
    resistance_levels: List[float] = []
    overall_analysis: Dict = {}
    confidence: float = 0
    processed_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))


class AILogDoc(BaseModel):
    """AI operation log document."""
    model_name: str
    action: str
    input_summary: str = ""
    output_summary: str = ""
    processing_time_ms: float = 0
    success: bool = True
    error_message: str = ""
    created_at: datetime = Field(default_factory=lambda: datetime.now(timezone.utc))
