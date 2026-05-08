import { motion } from 'framer-motion'
import { TrendingUp, TrendingDown, Minus, AlertTriangle, Shield, Target, ChevronRight, Brain, Sparkles } from 'lucide-react'
import { useSignalStore, useMarketStore } from '../store'

function ConfidenceRing({ value, size = 80, strokeWidth = 6 }) {
  const radius = (size - strokeWidth) / 2
  const circumference = 2 * Math.PI * radius
  const offset = circumference - (value / 100) * circumference
  const color = value >= 70 ? '#10b981' : value >= 50 ? '#f59e0b' : '#ef4444'

  return (
    <div className="confidence-ring" style={{ width: size, height: size }}>
      <svg width={size} height={size}>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="rgba(255,255,255,0.06)" strokeWidth={strokeWidth} />
        <motion.circle
          cx={size / 2} cy={size / 2} r={radius} fill="none" stroke={color}
          strokeWidth={strokeWidth} strokeLinecap="round"
          strokeDasharray={circumference}
          initial={{ strokeDashoffset: circumference }}
          animate={{ strokeDashoffset: offset }}
          transition={{ duration: 1.5, ease: 'easeOut' }}
          style={{ filter: `drop-shadow(0 0 6px ${color}60)` }}
        />
      </svg>
      <div className="value" style={{ color }}>{value}%</div>
    </div>
  )
}

export default function AISignalPanel() {
  const { currentSignal, indicators } = useSignalStore()
  const { activeSymbol } = useMarketStore()
  const {
    signal, confidence, reasons, trendStrength, riskLevel,
    stopLoss, takeProfit, entryPrice, aiExplanation, source
  } = currentSignal

  const safeNum = (v) => (typeof v === 'number' && isFinite(v) ? v : 0)

  const signalConfig = {
    BUY: { color: '#10b981', bg: 'rgba(16,185,129,0.1)', border: 'rgba(16,185,129,0.25)', icon: TrendingUp, label: 'STRONG BUY' },
    SELL: { color: '#ef4444', bg: 'rgba(239,68,68,0.1)', border: 'rgba(239,68,68,0.25)', icon: TrendingDown, label: 'SELL' },
    HOLD: { color: '#f59e0b', bg: 'rgba(245,158,11,0.1)', border: 'rgba(245,158,11,0.25)', icon: Minus, label: 'HOLD' },
  }
  const cfg = signalConfig[signal] || signalConfig.HOLD
  const Icon = cfg.icon

  return (
    <div className="card p-4 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-text-secondary flex items-center gap-2">
          <Brain size={14} className="text-neon-cyan" />
          AI Signal — {activeSymbol?.replace('.NS', '') || ''}
        </h3>
        <span className={`text-[10px] px-2 py-0.5 rounded mono font-bold ${
          source === 'live-api' ? 'bg-neon-green/10 text-neon-green' : 'bg-neon-orange/10 text-neon-orange'
        }`}>
          {source === 'live-api' ? '● LIVE' : source === 'initializing' ? 'LOADING...' : 'DEMO'}
        </span>
      </div>

      {/* Main Signal */}
      <motion.div
        className="flex items-center gap-4 p-4 rounded-xl"
        style={{ background: cfg.bg, border: `1px solid ${cfg.border}` }}
        initial={{ scale: 0.95, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ duration: 0.5 }}
        key={signal}
      >
        <ConfidenceRing value={safeNum(confidence)} />
        <div className="flex-1">
          <div className="flex items-center gap-2">
            <Icon size={20} style={{ color: cfg.color }} />
            <span className="text-xl font-bold display" style={{ color: cfg.color }}>{cfg.label}</span>
          </div>
          <p className="text-xs text-text-secondary mt-1">AI Confidence: {safeNum(confidence)}%</p>
          <div className="flex items-center gap-2 mt-2">
            <span className="text-[10px] px-2 py-0.5 rounded-md bg-white/5 text-text-secondary mono">
              Trend: {currentSignal.trend || 'N/A'}
            </span>
            <span className="text-[10px] px-2 py-0.5 rounded-md bg-white/5 text-text-secondary mono">
              Strength: {safeNum(trendStrength)}%
            </span>
          </div>
        </div>
      </motion.div>

      {/* Risk Management */}
      <div className="grid grid-cols-3 gap-2">
        <div className="card-compact p-3 text-center">
          <Target size={14} className="mx-auto text-neon-green mb-1" />
          <p className="text-[10px] text-text-muted">Entry</p>
          <p className="text-sm font-bold mono text-text-primary">
            {safeNum(entryPrice) > 0 ? `₹${safeNum(entryPrice).toLocaleString('en-IN')}` : '—'}
          </p>
        </div>
        <div className="card-compact p-3 text-center">
          <Shield size={14} className="mx-auto text-neon-red mb-1" />
          <p className="text-[10px] text-text-muted">Stop Loss</p>
          <p className="text-sm font-bold mono text-neon-red">
            {safeNum(stopLoss) > 0 ? `₹${safeNum(stopLoss).toLocaleString('en-IN')}` : '—'}
          </p>
        </div>
        <div className="card-compact p-3 text-center">
          <TrendingUp size={14} className="mx-auto text-neon-green mb-1" />
          <p className="text-[10px] text-text-muted">Take Profit</p>
          <p className="text-sm font-bold mono text-neon-green">
            {safeNum(takeProfit) > 0 ? `₹${safeNum(takeProfit).toLocaleString('en-IN')}` : '—'}
          </p>
        </div>
      </div>

      {/* AI Explanation from Groq */}
      {aiExplanation && (
        <motion.div
          className="p-3 rounded-lg border border-neon-purple/15"
          style={{ background: 'rgba(139, 92, 246, 0.04)' }}
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <div className="flex items-center gap-1.5 mb-1.5">
            <Sparkles size={12} className="text-neon-purple" />
            <span className="text-[10px] font-semibold text-neon-purple">AI Explanation (Groq LLM)</span>
          </div>
          <p className="text-[11px] text-text-secondary leading-relaxed">{aiExplanation}</p>
        </motion.div>
      )}

      {/* AI Reasoning */}
      <div>
        <h4 className="text-xs font-semibold text-text-secondary mb-2">Signal Reasoning</h4>
        <div className="space-y-1.5">
          {(reasons || []).map((reason, i) => (
            <motion.div
              key={i}
              className="flex items-start gap-2 text-xs text-text-secondary"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.1 }}
            >
              <ChevronRight size={12} className="text-neon-cyan mt-0.5 flex-shrink-0" />
              <span>{reason}</span>
            </motion.div>
          ))}
        </div>
      </div>

      {/* Key Indicators */}
      <div>
        <h4 className="text-xs font-semibold text-text-secondary mb-2">Key Indicators</h4>
        <div className="grid grid-cols-2 gap-2">
          <IndicatorBadge label="RSI" value={safeNum(indicators.rsi).toFixed(1)} status={indicators.rsi > 70 ? 'overbought' : indicators.rsi < 30 ? 'oversold' : 'neutral'} />
          <IndicatorBadge label="MACD" value={indicators.macd?.histogram > 0 ? 'Bullish' : 'Bearish'} status={indicators.macd?.histogram > 0 ? 'bullish' : 'bearish'} />
          <IndicatorBadge label="ATR" value={safeNum(indicators.atr).toFixed(2)} status="neutral" />
          <IndicatorBadge label="StochRSI" value={safeNum(indicators.stochasticRsi).toFixed(1)} status={indicators.stochasticRsi > 80 ? 'overbought' : 'neutral'} />
        </div>
      </div>
    </div>
  )
}

function IndicatorBadge({ label, value, status }) {
  const colors = {
    bullish: 'text-neon-green', bearish: 'text-neon-red',
    overbought: 'text-neon-orange', oversold: 'text-neon-green', neutral: 'text-text-primary',
  }
  return (
    <div className="card-compact px-3 py-2 flex items-center justify-between">
      <span className="text-[10px] text-text-muted mono">{label}</span>
      <span className={`text-xs font-semibold mono ${colors[status]}`}>{value}</span>
    </div>
  )
}
