import { motion } from 'framer-motion'
import { Activity, TrendingUp, TrendingDown, BarChart3, Gauge } from 'lucide-react'
import { useSignalStore } from '../store'

function IndicatorRow({ label, value, min = 0, max = 100, color, status }) {
  const pct = Math.min(100, Math.max(0, ((value - min) / (max - min)) * 100))
  return (
    <div className="flex items-center gap-3 py-2" style={{ borderBottom: '1px solid rgba(255,255,255,0.04)' }}>
      <span className="text-[11px] text-text-muted w-20">{label}</span>
      <div className="flex-1 h-1.5 rounded-full bg-white/5 overflow-hidden">
        <motion.div
          className="h-full rounded-full"
          style={{ background: color }}
          initial={{ width: 0 }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 1 }}
        />
      </div>
      <span className="text-xs font-semibold mono w-14 text-right" style={{ color }}>{typeof value === 'number' ? value.toFixed(1) : value}</span>
      {status && (
        <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold mono ${
          status === 'bullish' ? 'bg-neon-green/10 text-neon-green' :
          status === 'bearish' ? 'bg-neon-red/10 text-neon-red' :
          'bg-neon-orange/10 text-neon-orange'
        }`}>
          {status.toUpperCase()}
        </span>
      )}
    </div>
  )
}

export default function TechnicalPanel() {
  const { indicators } = useSignalStore()

  const overallScore = 74

  return (
    <div className="card p-4 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-text-secondary">Technical Analysis</h3>
        <div className="flex items-center gap-1.5 px-2 py-1 rounded-md" style={{ background: 'rgba(16,185,129,0.1)' }}>
          <Activity size={10} className="text-neon-green" />
          <span className="text-[10px] text-neon-green mono font-bold">SCORE: {overallScore}/100</span>
        </div>
      </div>

      {/* Trend summary */}
      <div className="flex gap-2">
        <div className="flex-1 card-compact p-3 text-center">
          <p className="text-[10px] text-text-muted mb-1">Trend</p>
          <div className="flex items-center justify-center gap-1">
            <TrendingUp size={14} className="text-neon-green" />
            <span className="text-sm font-bold text-neon-green display">{indicators.trendDirection}</span>
          </div>
        </div>
        <div className="flex-1 card-compact p-3 text-center">
          <p className="text-[10px] text-text-muted mb-1">Volatility</p>
          <span className="text-sm font-bold text-neon-orange display">{indicators.volatility}</span>
        </div>
        <div className="flex-1 card-compact p-3 text-center">
          <p className="text-[10px] text-text-muted mb-1">Momentum</p>
          <span className="text-sm font-bold text-neon-cyan display">{indicators.momentum.toFixed(1)}</span>
        </div>
      </div>

      {/* Indicators */}
      <div>
        <IndicatorRow label="RSI (14)" value={indicators.rsi} color={indicators.rsi > 70 ? '#ef4444' : indicators.rsi < 30 ? '#10b981' : '#00f0ff'} status={indicators.rsi > 70 ? 'overbought' : indicators.rsi < 30 ? 'oversold' : 'neutral'} />
        <IndicatorRow label="Stoch RSI" value={indicators.stochasticRsi} color="#8b5cf6" status={indicators.stochasticRsi > 80 ? 'overbought' : 'neutral'} />
        <IndicatorRow label="MACD Hist" value={indicators.macd.histogram} min={-10} max={10} color={indicators.macd.histogram > 0 ? '#10b981' : '#ef4444'} status={indicators.macd.histogram > 0 ? 'bullish' : 'bearish'} />
        <IndicatorRow label="Momentum" value={indicators.momentum} min={-50} max={50} color="#00f0ff" />
      </div>

      {/* Key levels */}
      <div>
        <h4 className="text-xs font-semibold text-text-secondary mb-2">Key Levels</h4>
        <div className="grid grid-cols-2 gap-2">
          <div className="card-compact px-3 py-2">
            <span className="text-[10px] text-text-muted">EMA 20</span>
            <p className="text-xs font-semibold mono text-neon-cyan">₹{indicators.ema20.toFixed(2)}</p>
          </div>
          <div className="card-compact px-3 py-2">
            <span className="text-[10px] text-text-muted">EMA 50</span>
            <p className="text-xs font-semibold mono text-neon-purple">₹{indicators.ema50.toFixed(2)}</p>
          </div>
          <div className="card-compact px-3 py-2">
            <span className="text-[10px] text-text-muted">VWAP</span>
            <p className="text-xs font-semibold mono text-text-primary">₹{indicators.vwap.toFixed(2)}</p>
          </div>
          <div className="card-compact px-3 py-2">
            <span className="text-[10px] text-text-muted">ATR</span>
            <p className="text-xs font-semibold mono text-neon-orange">₹{indicators.atr.toFixed(2)}</p>
          </div>
        </div>
      </div>

      {/* Bollinger Bands */}
      <div>
        <h4 className="text-xs font-semibold text-text-secondary mb-2">Bollinger Bands</h4>
        <div className="relative h-8 rounded-lg overflow-hidden" style={{ background: 'rgba(255,255,255,0.03)' }}>
          <div className="absolute inset-y-0" style={{ left: '20%', right: '20%', background: 'rgba(139,92,246,0.1)', borderLeft: '1px dashed rgba(139,92,246,0.3)', borderRight: '1px dashed rgba(139,92,246,0.3)' }} />
          <motion.div
            className="absolute top-1/2 -translate-y-1/2 w-2 h-2 rounded-full bg-neon-cyan"
            style={{ boxShadow: '0 0 8px rgba(0,240,255,0.5)' }}
            initial={{ left: '40%' }}
            animate={{ left: '55%' }}
            transition={{ duration: 2, repeat: Infinity, repeatType: 'reverse' }}
          />
          <div className="absolute inset-0 flex items-center justify-between px-3">
            <span className="text-[9px] mono text-text-muted">₹{indicators.bollingerBands.lower}</span>
            <span className="text-[9px] mono text-neon-purple">₹{indicators.bollingerBands.middle}</span>
            <span className="text-[9px] mono text-text-muted">₹{indicators.bollingerBands.upper}</span>
          </div>
        </div>
      </div>
    </div>
  )
}
