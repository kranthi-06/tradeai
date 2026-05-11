import { useEffect } from 'react'
import { motion } from 'framer-motion'
import {
  Gauge, BarChart3, Thermometer, Brain, Globe
} from 'lucide-react'
import { useSentimentStore } from '../../../store'

function isNumber(value) {
  return typeof value === 'number' && Number.isFinite(value)
}

function FearGreedGauge({ value }) {
  const safeValue = isNumber(value) ? Math.max(0, Math.min(100, value)) : 0
  const label = !isNumber(value) ? 'WAITING' : safeValue >= 75 ? 'EXTREME GREED' : safeValue >= 55 ? 'GREED' : safeValue >= 45 ? 'NEUTRAL' : safeValue >= 25 ? 'FEAR' : 'EXTREME FEAR'
  const color = !isNumber(value) ? '#a6b3c6' : safeValue >= 75 ? '#ef4444' : safeValue >= 55 ? '#f59e0b' : safeValue >= 45 ? '#a6b3c6' : safeValue >= 25 ? '#3b82f6' : '#22c55e'
  const rotation = (safeValue / 100) * 180 - 90

  return (
    <div className="fear-greed-gauge">
      <svg viewBox="0 0 200 120" className="gauge-svg">
        <defs>
          <linearGradient id="gaugeGrad" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#22c55e" />
            <stop offset="25%" stopColor="#3b82f6" />
            <stop offset="50%" stopColor="#a6b3c6" />
            <stop offset="75%" stopColor="#f59e0b" />
            <stop offset="100%" stopColor="#ef4444" />
          </linearGradient>
        </defs>
        <path d="M 20 100 A 80 80 0 0 1 180 100" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="12" strokeLinecap="round" />
        <path d="M 20 100 A 80 80 0 0 1 180 100" fill="none" stroke="url(#gaugeGrad)" strokeWidth="12" strokeLinecap="round" opacity="0.5" />
        <line
          x1="100" y1="100" x2="100" y2="30"
          stroke={color}
          strokeWidth="3"
          strokeLinecap="round"
          transform={`rotate(${rotation}, 100, 100)`}
          style={{ filter: `drop-shadow(0 0 8px ${color})`, transition: 'transform 1s ease' }}
        />
        <circle cx="100" cy="100" r="6" fill={color} style={{ filter: `drop-shadow(0 0 12px ${color})` }} />
      </svg>
      <div className="gauge-value" style={{ color }}>
        <span className="gauge-number mono">{isNumber(value) ? Math.round(safeValue) : '--'}</span>
        <span className="gauge-label">{label}</span>
      </div>
    </div>
  )
}

function MarketConfidence({ value }) {
  const confidence = isNumber(value) ? Math.max(0, Math.min(100, value)) : 0

  return (
    <div className="market-confidence">
      <div className="mc-header">
        <Brain size={14} className="text-neon-cyan" />
        <span>AI MARKET CONFIDENCE</span>
      </div>
      <div className="mc-value mono">{isNumber(value) ? `${Math.round(confidence)}%` : '--'}</div>
      <div className="mc-bar-track">
        <motion.div
          className="mc-bar-fill"
          animate={{ width: `${confidence}%` }}
          transition={{ type: 'spring', stiffness: 200, damping: 25 }}
        />
      </div>
      <p className="mc-desc">Derived from the live backend sentiment payload.</p>
    </div>
  )
}

function VolatilityPulse() {
  return (
    <div className="volatility-pulse">
      <div className="vol-header">
        <Thermometer size={14} />
        <span>VOLATILITY INDEX</span>
      </div>
      <div className="vol-value mono">--</div>
      <span className="vol-level mono">WAITING</span>
      <div className="vol-bar-track">
        <motion.div
          className="vol-bar-fill"
          animate={{ width: '0%' }}
          transition={{ type: 'spring', stiffness: 200, damping: 25 }}
        />
      </div>
    </div>
  )
}

export default function SentimentEngine() {
  const { fearGreedIndex, overallSentiment, sentimentScore, fetchNews, news } = useSentimentStore()

  useEffect(() => {
    fetchNews()
  }, [fetchNews])

  return (
    <section className="sentiment-engine">
      <div className="sentiment-header">
        <div className="sentiment-title-group">
          <Gauge size={20} className="text-neon-cyan" />
          <div>
            <h2>SENTIMENT ENGINE</h2>
            <p className="mono">GLOBAL MARKET PULSE INTELLIGENCE</p>
          </div>
        </div>
        <div className="sentiment-live-indicator">
          <div className="pulse-dot" />
          <span className="mono">{news.length ? 'LIVE STREAM' : 'WAITING'}</span>
        </div>
      </div>

      <div className="sentiment-grid">
        <div className="sentiment-main-gauge">
          <h3>FEAR & GREED INDEX</h3>
          <FearGreedGauge value={fearGreedIndex} />
        </div>

        <div className="sentiment-side-metrics">
          <MarketConfidence value={sentimentScore} />
          <VolatilityPulse />
        </div>
      </div>

      <div className="sentiment-section">
        <h3><BarChart3 size={14} /> LIVE SUMMARY</h3>
        <div className="market-confidence">
          <div className="mc-header">
            <Globe size={14} className="text-neon-cyan" />
            <span>OVERALL SENTIMENT</span>
          </div>
          <div className="mc-value mono">{overallSentiment || 'WAITING'}</div>
          <p className="mc-desc">{news.length ? `${news.length} live articles loaded from the backend.` : 'No live sentiment payload is available yet.'}</p>
        </div>
      </div>
    </section>
  )
}
