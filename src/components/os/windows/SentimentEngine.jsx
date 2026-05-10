import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import {
  Gauge, TrendingUp, TrendingDown, BarChart3, Activity,
  Thermometer, Brain, Shield, Zap, Globe, AlertTriangle
} from 'lucide-react'
import { useSentimentStore } from '../../../store'

function FearGreedGauge({ value }) {
  const label = value >= 75 ? 'EXTREME GREED' : value >= 55 ? 'GREED' : value >= 45 ? 'NEUTRAL' : value >= 25 ? 'FEAR' : 'EXTREME FEAR'
  const color = value >= 75 ? '#ef4444' : value >= 55 ? '#f59e0b' : value >= 45 ? '#a6b3c6' : value >= 25 ? '#3b82f6' : '#22c55e'
  const rotation = (value / 100) * 180 - 90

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
        <span className="gauge-number mono">{value}</span>
        <span className="gauge-label">{label}</span>
      </div>
    </div>
  )
}

function SectorHeatMap() {
  const sectors = [
    { name: 'Technology', strength: 78, change: 2.4 },
    { name: 'Financials', strength: 65, change: 1.1 },
    { name: 'Energy', strength: 45, change: -1.8 },
    { name: 'Healthcare', strength: 71, change: 0.9 },
    { name: 'Consumer', strength: 52, change: -0.5 },
    { name: 'Industrials', strength: 60, change: 0.3 },
    { name: 'Real Estate', strength: 38, change: -2.1 },
    { name: 'Materials', strength: 55, change: 1.4 },
  ]

  return (
    <div className="sector-heat-grid">
      {sectors.map(sector => {
        const isUp = sector.change > 0
        const intensity = Math.min(sector.strength / 100, 1)
        const bgColor = isUp
          ? `rgba(34, 197, 94, ${intensity * 0.25})`
          : `rgba(239, 68, 68, ${intensity * 0.25})`
        const borderColor = isUp
          ? `rgba(34, 197, 94, ${intensity * 0.35})`
          : `rgba(239, 68, 68, ${intensity * 0.35})`

        return (
          <div key={sector.name} className="sector-cell" style={{ background: bgColor, borderColor }}>
            <span className="sector-name">{sector.name}</span>
            <span className={`sector-change mono ${isUp ? 'up' : 'down'}`}>
              {isUp ? '+' : ''}{sector.change}%
            </span>
            <div className="sector-strength-bar">
              <div style={{ width: `${sector.strength}%` }} />
            </div>
          </div>
        )
      })}
    </div>
  )
}

function VolatilityPulse() {
  const [vix, setVix] = useState(18.5)

  useEffect(() => {
    const interval = setInterval(() => {
      setVix(prev => Math.max(10, Math.min(45, prev + (Math.random() - 0.5) * 2)))
    }, 5000)
    return () => clearInterval(interval)
  }, [])

  const level = vix > 30 ? 'EXTREME' : vix > 20 ? 'ELEVATED' : 'NORMAL'
  const color = vix > 30 ? '#ef4444' : vix > 20 ? '#f59e0b' : '#22c55e'

  return (
    <div className="volatility-pulse">
      <div className="vol-header">
        <Thermometer size={14} style={{ color }} />
        <span>VOLATILITY INDEX</span>
      </div>
      <div className="vol-value mono" style={{ color }}>{vix.toFixed(1)}</div>
      <span className="vol-level mono" style={{ color }}>{level}</span>
      <div className="vol-bar-track">
        <motion.div
          className="vol-bar-fill"
          style={{ background: color }}
          animate={{ width: `${(vix / 45) * 100}%` }}
          transition={{ type: 'spring', stiffness: 200, damping: 25 }}
        />
      </div>
    </div>
  )
}

function MarketConfidence() {
  const [confidence, setConfidence] = useState(72)

  useEffect(() => {
    const interval = setInterval(() => {
      setConfidence(prev => Math.max(30, Math.min(95, prev + (Math.random() - 0.48) * 3)))
    }, 4000)
    return () => clearInterval(interval)
  }, [])

  return (
    <div className="market-confidence">
      <div className="mc-header">
        <Brain size={14} className="text-neon-cyan" />
        <span>AI MARKET CONFIDENCE</span>
      </div>
      <div className="mc-value mono">{Math.round(confidence)}%</div>
      <div className="mc-bar-track">
        <motion.div
          className="mc-bar-fill"
          animate={{ width: `${confidence}%` }}
          transition={{ type: 'spring', stiffness: 200, damping: 25 }}
        />
      </div>
      <p className="mc-desc">Overall AI consensus across all monitored patterns and sentiment signals.</p>
    </div>
  )
}

export default function SentimentEngine() {
  const { fearGreedIndex, overallSentiment, sentimentScore, fetchNews } = useSentimentStore()
  const fgValue = fearGreedIndex ?? 58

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
          <span className="mono">LIVE STREAM</span>
        </div>
      </div>

      <div className="sentiment-grid">
        <div className="sentiment-main-gauge">
          <h3>FEAR & GREED INDEX</h3>
          <FearGreedGauge value={fgValue} />
        </div>

        <div className="sentiment-side-metrics">
          <MarketConfidence />
          <VolatilityPulse />
        </div>
      </div>

      <div className="sentiment-section">
        <h3><BarChart3 size={14} /> SECTOR HEAT MAP</h3>
        <SectorHeatMap />
      </div>
    </section>
  )
}
