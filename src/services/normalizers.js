function numberOr(value, fallback = null) {
  if (value === null || value === undefined || value === '') return fallback
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

function listOrEmpty(value) {
  if (Array.isArray(value)) return value.filter(Boolean)
  if (typeof value === 'string' && value.trim()) return [value.trim()]
  return []
}

export function normalizeIndicators(indicators = {}) {
  return {
    rsi: numberOr(indicators.rsi),
    macd: indicators.macd || null,
    ema20: numberOr(indicators.ema20 ?? indicators.ema_20),
    ema50: numberOr(indicators.ema50 ?? indicators.ema_50),
    sma200: numberOr(indicators.sma200 ?? indicators.sma_200),
    atr: numberOr(indicators.atr),
    vwap: numberOr(indicators.vwap),
    obv: numberOr(indicators.obv),
    bollingerBands: indicators.bollingerBands || indicators.bollinger_bands || null,
    stochasticRsi: numberOr(indicators.stochasticRsi ?? indicators.stochastic_rsi),
    momentum: numberOr(indicators.momentum),
    trendDirection: indicators.trendDirection || indicators.trend_direction || null,
    volatility: indicators.volatility || null,
    overallScore: numberOr(indicators.overallScore ?? indicators.overall_score),
  }
}

export function normalizeSignalPayload(payload = {}) {
  const source = payload.analysis || payload.signal_payload || payload.signal || payload
  const rawSignal = typeof source === 'string' ? { signal: source } : source || {}
  const vision = payload.vision || {}

  return {
    signal: rawSignal.signal || null,
    confidence: numberOr(rawSignal.confidence),
    trend: rawSignal.trend || null,
    trendStrength: numberOr(rawSignal.trendStrength ?? rawSignal.trend_strength),
    reasons: listOrEmpty(rawSignal.reasons ?? rawSignal.reason),
    riskLevel: rawSignal.riskLevel || rawSignal.risk_level || null,
    entryPrice: numberOr(rawSignal.entryPrice ?? rawSignal.entry_price),
    stopLoss: numberOr(rawSignal.stopLoss ?? rawSignal.stop_loss),
    takeProfit: numberOr(rawSignal.takeProfit ?? rawSignal.take_profit),
    support: Array.isArray(rawSignal.support) ? rawSignal.support : rawSignal.support_levels || [],
    resistance: Array.isArray(rawSignal.resistance) ? rawSignal.resistance : rawSignal.resistance_levels || [],
    breakoutAlert: rawSignal.breakoutAlert || rawSignal.breakout_alert || null,
    candlePatterns: rawSignal.candlePatterns || rawSignal.candle_patterns || rawSignal.patterns || vision.patterns || [],
    momentumStrength: numberOr(rawSignal.momentumStrength ?? rawSignal.momentum_strength),
    aiExplanation: rawSignal.aiExplanation || rawSignal.ai_explanation || '',
    // Enhanced vision fields for Ghost Vision overlay
    buyScore: numberOr(rawSignal.buy_score ?? rawSignal.buyScore),
    sellScore: numberOr(rawSignal.sell_score ?? rawSignal.sellScore),
    symbol: payload.symbol || rawSignal.symbol || vision.active_symbol || vision.detected_symbol || null,
    detectedSymbol: vision.detected_symbol || vision.active_symbol || null,
    detectedAmount: vision.detected_amount || null,
    detectedTimeframe: vision.timeframe || payload.timeframe || null,
    source: payload.source || rawSignal.source || 'stream',
    updatedAt: payload.timestamp || rawSignal.updatedAt || rawSignal.updated_at || new Date().toISOString(),
  }
}
