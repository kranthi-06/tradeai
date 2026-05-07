function numberOr(value, fallback = 0) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

export function normalizeIndicators(indicators = {}) {
  return {
    rsi: numberOr(indicators.rsi, 50),
    macd: indicators.macd || { value: 0, signal: 0, histogram: 0 },
    ema20: numberOr(indicators.ema20 ?? indicators.ema_20, 0),
    ema50: numberOr(indicators.ema50 ?? indicators.ema_50, 0),
    sma200: numberOr(indicators.sma200 ?? indicators.sma_200, 0),
    atr: numberOr(indicators.atr, 0),
    vwap: numberOr(indicators.vwap, 0),
    obv: numberOr(indicators.obv, 0),
    bollingerBands: indicators.bollingerBands || indicators.bollinger_bands || { upper: 0, middle: 0, lower: 0 },
    stochasticRsi: numberOr(indicators.stochasticRsi ?? indicators.stochastic_rsi, 50),
    momentum: numberOr(indicators.momentum, 0),
    trendDirection: indicators.trendDirection || indicators.trend_direction || 'SIDEWAYS',
    volatility: indicators.volatility || 'MEDIUM',
    overallScore: numberOr(indicators.overallScore ?? indicators.overall_score, 50),
  }
}

export function normalizeSignalPayload(payload = {}) {
  const source = payload.analysis || payload.signal_payload || payload.signal || payload
  const rawSignal = typeof source === 'string' ? { signal: source } : source

  return {
    signal: rawSignal.signal || 'HOLD',
    confidence: Math.round(numberOr(rawSignal.confidence, 50)),
    trend: rawSignal.trend || 'NEUTRAL',
    trendStrength: Math.round(numberOr(rawSignal.trendStrength ?? rawSignal.trend_strength, 50)),
    reasons: rawSignal.reasons || rawSignal.reason || [],
    riskLevel: rawSignal.riskLevel || rawSignal.risk_level || 'MODERATE',
    entryPrice: numberOr(rawSignal.entryPrice ?? rawSignal.entry_price, 0),
    stopLoss: numberOr(rawSignal.stopLoss ?? rawSignal.stop_loss, 0),
    takeProfit: numberOr(rawSignal.takeProfit ?? rawSignal.take_profit, 0),
    support: rawSignal.support || rawSignal.support_levels || [],
    resistance: rawSignal.resistance || rawSignal.resistance_levels || [],
    breakoutAlert: rawSignal.breakoutAlert || rawSignal.breakout_alert || 'No breakout detected',
    candlePatterns: rawSignal.candlePatterns || rawSignal.candle_patterns || rawSignal.patterns || [],
    momentumStrength: Math.round(numberOr(rawSignal.momentumStrength ?? rawSignal.momentum_strength, 50)),
    source: payload.source || rawSignal.source || 'stream',
    updatedAt: payload.timestamp || rawSignal.updatedAt || rawSignal.updated_at || new Date().toISOString(),
  }
}
