function round(value, precision = 2) {
  return Number(value.toFixed(precision))
}

export function createDemoTelemetryFrame(channel = 'signals') {
  const now = Date.now()
  const tick = now / 7000
  const wave = Math.sin(tick)
  const momentumWave = Math.cos(tick / 1.4)
  const lastPrice = 2845 + wave * 34
  const confidence = Math.round(68 + Math.abs(wave) * 22)
  const signal = wave > 0.38 ? 'BUY' : wave < -0.38 ? 'SELL' : 'HOLD'
  const trend = signal === 'SELL' ? 'BEARISH' : signal === 'BUY' ? 'BULLISH' : 'NEUTRAL'
  const pattern = signal === 'SELL' ? 'Bearish Engulfing' : signal === 'BUY' ? 'Bullish Engulfing' : 'Doji Compression'
  const atr = 38 + Math.abs(momentumWave) * 12

  const indicators = {
    last_price: round(lastPrice),
    rsi: round(52 + wave * 18),
    macd: {
      value: round(7.4 + wave * 4),
      signal: 7.4,
      histogram: round(wave * 4),
    },
    ema20: round(lastPrice - (trend === 'BULLISH' ? 8 : -8)),
    ema50: round(lastPrice - (trend === 'BULLISH' ? 22 : -22)),
    sma200: round(lastPrice - 120),
    atr: round(atr),
    vwap: round(lastPrice - 4),
    obv: Math.round(15000000 + wave * 600000),
    bollinger_bands: {
      lower: round(lastPrice - atr * 2),
      middle: round(lastPrice),
      upper: round(lastPrice + atr * 2),
    },
    stochastic_rsi: round(55 + momentumWave * 24),
    momentum: round(momentumWave * 35),
    trend_direction: trend === 'BULLISH' ? 'UP' : trend === 'BEARISH' ? 'DOWN' : 'SIDEWAYS',
    volatility: atr > 45 ? 'HIGH' : 'MEDIUM',
    overall_score: round(confidence),
    volume_ratio: round(1.25 + Math.abs(wave) * 1.2),
  }

  const support = [round(lastPrice - atr * 1.4), round(lastPrice - atr * 2.2)]
  const resistance = [round(lastPrice + atr * 1.8), round(lastPrice + atr * 3)]

  return {
    type: 'demo_signal',
    timestamp: new Date(now).toISOString(),
    source: channel === 'vision' ? 'browser-demo-vision' : 'browser-demo',
    indicators,
    vision: {
      chart_detected: true,
      patterns: [pattern],
      support_levels: support,
      resistance_levels: resistance,
      volume_ratio: indicators.volume_ratio,
      last_price: indicators.last_price,
      atr: indicators.atr,
    },
    signal_payload: {
      signal,
      confidence,
      trend,
      trend_strength: Math.round(62 + Math.abs(wave) * 26),
      reason: [
        `${pattern} detected by demo chart vision`,
        trend === 'BEARISH' ? 'Momentum is leaning bearish' : 'Momentum is leaning bullish',
        `RSI at ${indicators.rsi} is inside the active trading band`,
      ],
      risk_level: confidence > 82 ? 'MODERATE' : 'HIGH',
      entry_price: indicators.last_price,
      stop_loss: support[0],
      take_profit: resistance[0],
      support_levels: support,
      resistance_levels: resistance,
      breakout_alert: signal === 'BUY' ? `Bullish pressure near ${resistance[0]}` : signal === 'SELL' ? `Breakdown risk near ${support[0]}` : 'No confirmed breakout',
      candle_patterns: [pattern],
      momentum_strength: Math.round(60 + Math.abs(momentumWave) * 30),
    },
  }
}
