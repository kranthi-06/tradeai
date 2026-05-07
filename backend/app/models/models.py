"""
NeuroTrade AI — Database Models
All SQLAlchemy ORM models for the trading platform.
"""
from datetime import datetime, timezone
from sqlalchemy import (
    Column, Integer, String, Float, Boolean, DateTime, Text,
    ForeignKey, JSON, Enum, Index, UniqueConstraint
)
from sqlalchemy.orm import relationship
from app.core.database import Base
import enum


# ===== ENUMS =====
class SignalType(str, enum.Enum):
    BUY = "BUY"
    SELL = "SELL"
    HOLD = "HOLD"


class SentimentType(str, enum.Enum):
    POSITIVE = "POSITIVE"
    NEGATIVE = "NEGATIVE"
    NEUTRAL = "NEUTRAL"


class TimeframeType(str, enum.Enum):
    M1 = "1m"
    M5 = "5m"
    M15 = "15m"
    H1 = "1h"
    H4 = "4h"
    D1 = "1d"


# ===== MODELS =====

class User(Base):
    __tablename__ = "users"

    id = Column(Integer, primary_key=True, index=True)
    email = Column(String(255), unique=True, nullable=False, index=True)
    username = Column(String(100), unique=True, nullable=False)
    hashed_password = Column(String(255), nullable=False)
    full_name = Column(String(255))
    is_active = Column(Boolean, default=True)
    is_admin = Column(Boolean, default=False)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    updated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc), onupdate=lambda: datetime.now(timezone.utc))

    # Relationships
    predictions = relationship("AIPrediction", back_populates="user")
    backtest_results = relationship("BacktestResult", back_populates="user")


class Stock(Base):
    __tablename__ = "stocks"

    id = Column(Integer, primary_key=True, index=True)
    symbol = Column(String(20), unique=True, nullable=False, index=True)
    name = Column(String(255), nullable=False)
    exchange = Column(String(20), default="NSE")
    sector = Column(String(100))
    industry = Column(String(100))
    market_cap = Column(Float)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    # Relationships
    market_data = relationship("MarketData", back_populates="stock")
    predictions = relationship("AIPrediction", back_populates="stock")
    signals = relationship("Signal", back_populates="stock")
    sentiment_scores = relationship("SentimentScore", back_populates="stock")
    technical_indicators = relationship("TechnicalIndicator", back_populates="stock")


class MarketData(Base):
    __tablename__ = "market_data"
    __table_args__ = (
        UniqueConstraint("stock_id", "timeframe", "timestamp", name="uq_market_data"),
        Index("ix_market_data_lookup", "stock_id", "timeframe", "timestamp"),
    )

    id = Column(Integer, primary_key=True, index=True)
    stock_id = Column(Integer, ForeignKey("stocks.id"), nullable=False)
    timeframe = Column(String(10), nullable=False)
    timestamp = Column(DateTime, nullable=False)
    open = Column(Float, nullable=False)
    high = Column(Float, nullable=False)
    low = Column(Float, nullable=False)
    close = Column(Float, nullable=False)
    volume = Column(Float, default=0)
    vwap = Column(Float)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    stock = relationship("Stock", back_populates="market_data")


class AIPrediction(Base):
    __tablename__ = "ai_predictions"

    id = Column(Integer, primary_key=True, index=True)
    stock_id = Column(Integer, ForeignKey("stocks.id"), nullable=False)
    user_id = Column(Integer, ForeignKey("users.id"))
    signal = Column(String(10), nullable=False)  # BUY/SELL/HOLD
    confidence = Column(Float, nullable=False)
    trend = Column(String(20))
    trend_strength = Column(Float)
    reasons = Column(JSON)
    entry_price = Column(Float)
    stop_loss = Column(Float)
    take_profit = Column(Float)
    risk_level = Column(String(20))
    timeframe = Column(String(10))
    model_version = Column(String(50))
    features_used = Column(JSON)
    shap_values = Column(JSON)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    stock = relationship("Stock", back_populates="predictions")
    user = relationship("User", back_populates="predictions")


class Signal(Base):
    __tablename__ = "signals"

    id = Column(Integer, primary_key=True, index=True)
    stock_id = Column(Integer, ForeignKey("stocks.id"), nullable=False)
    signal_type = Column(String(10), nullable=False)
    confidence = Column(Float, nullable=False)
    price_at_signal = Column(Float, nullable=False)
    timeframe = Column(String(10))
    indicators_snapshot = Column(JSON)
    is_active = Column(Boolean, default=True)
    triggered_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
    expired_at = Column(DateTime)

    stock = relationship("Stock", back_populates="signals")


class SentimentScore(Base):
    __tablename__ = "sentiment_scores"

    id = Column(Integer, primary_key=True, index=True)
    stock_id = Column(Integer, ForeignKey("stocks.id"), nullable=False)
    source = Column(String(50), nullable=False)  # yahoo, reddit, twitter, news
    title = Column(Text)
    content = Column(Text)
    sentiment = Column(String(20), nullable=False)  # POSITIVE/NEGATIVE/NEUTRAL
    score = Column(Float, nullable=False)
    impact = Column(String(20))  # HIGH/MEDIUM/LOW
    url = Column(Text)
    analyzed_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    stock = relationship("Stock", back_populates="sentiment_scores")


class TechnicalIndicator(Base):
    __tablename__ = "technical_indicators"
    __table_args__ = (
        Index("ix_tech_indicator_lookup", "stock_id", "timeframe", "calculated_at"),
    )

    id = Column(Integer, primary_key=True, index=True)
    stock_id = Column(Integer, ForeignKey("stocks.id"), nullable=False)
    timeframe = Column(String(10), nullable=False)
    rsi = Column(Float)
    macd_value = Column(Float)
    macd_signal = Column(Float)
    macd_histogram = Column(Float)
    ema_20 = Column(Float)
    ema_50 = Column(Float)
    sma_200 = Column(Float)
    atr = Column(Float)
    vwap = Column(Float)
    obv = Column(Float)
    bollinger_upper = Column(Float)
    bollinger_middle = Column(Float)
    bollinger_lower = Column(Float)
    stochastic_rsi = Column(Float)
    momentum = Column(Float)
    trend_direction = Column(String(10))
    volatility = Column(String(20))
    overall_score = Column(Float)
    calculated_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    stock = relationship("Stock", back_populates="technical_indicators")


class BacktestResult(Base):
    __tablename__ = "backtesting_results"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id"))
    strategy_name = Column(String(100), nullable=False)
    symbol = Column(String(20), nullable=False)
    timeframe = Column(String(10))
    start_date = Column(DateTime, nullable=False)
    end_date = Column(DateTime, nullable=False)
    initial_capital = Column(Float, default=100000)
    final_capital = Column(Float)
    total_trades = Column(Integer)
    win_rate = Column(Float)
    profit_factor = Column(Float)
    sharpe_ratio = Column(Float)
    max_drawdown = Column(Float)
    roi = Column(Float)
    avg_win = Column(Float)
    avg_loss = Column(Float)
    best_trade = Column(Float)
    worst_trade = Column(Float)
    equity_curve = Column(JSON)
    trade_log = Column(JSON)
    parameters = Column(JSON)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))

    user = relationship("User", back_populates="backtest_results")


class AILog(Base):
    __tablename__ = "ai_logs"

    id = Column(Integer, primary_key=True, index=True)
    model_name = Column(String(100), nullable=False)
    action = Column(String(50), nullable=False)
    input_data = Column(JSON)
    output_data = Column(JSON)
    processing_time_ms = Column(Float)
    success = Column(Boolean, default=True)
    error_message = Column(Text)
    created_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))


class ChartAnalysis(Base):
    __tablename__ = "chart_analysis"

    id = Column(Integer, primary_key=True, index=True)
    symbol = Column(String(20))
    source = Column(String(50))  # screenshot, upload, live
    image_path = Column(Text)
    patterns_detected = Column(JSON)
    support_levels = Column(JSON)
    resistance_levels = Column(JSON)
    trendlines = Column(JSON)
    ocr_text = Column(JSON)
    overall_analysis = Column(JSON)
    confidence = Column(Float)
    processed_at = Column(DateTime, default=lambda: datetime.now(timezone.utc))
