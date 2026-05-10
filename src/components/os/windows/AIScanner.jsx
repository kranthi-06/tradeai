import { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Target, Zap, TrendingUp, TrendingDown, AlertTriangle,
  Filter, RefreshCw, ChevronRight, ShieldCheck, BarChart3,
  Activity, Cpu, Eye, ArrowUpRight, ArrowDownRight, Clock
} from 'lucide-react'
import { useOSStore, useSentimentStore } from '../../../store'

const SCAN_TYPES = [
  { id: 'all', label: 'ALL SCANS' },
  { id: 'breakout', label: 'BREAKOUTS' },
  { id: 'volume', label: 'VOLUME' },
  { id: 'momentum', label: 'MOMENTUM' },
  { id: 'reversal', label: 'REVERSALS' },
  { id: 'accumulation', label: 'ACCUMULATION' },
]

const MOCK_PATTERNS = [
  { id: 1, symbol: 'RELIANCE.NS', pattern: 'Bullish Breakout', type: 'breakout', confidence: 94, risk: 'Low', price: '2945.20', change: 3.2, reasoning: 'Price broke above resistance at ₹2920 with 2.8x avg volume. RSI at 62 with bullish divergence. MACD crossover confirmed on 4H timeframe.', indicators: { rsi: 62, macd: 'Bullish Cross', volume: '2.8x Avg', ema20: 'Above' }, timeframe: '4H', impact: 'High' },
  { id: 2, symbol: 'TCS.NS', pattern: 'RSI Divergence', type: 'momentum', confidence: 87, risk: 'Medium', price: '3950.25', change: -1.1, reasoning: 'Bearish RSI divergence on daily — price made higher high but RSI made lower high. Volume declining. Potential reversal zone.', indicators: { rsi: 71, macd: 'Weakening', volume: '0.7x Avg', ema20: 'Testing' }, timeframe: '1D', impact: 'Medium' },
  { id: 3, symbol: 'HDFCBANK.NS', pattern: 'Institutional Accumulation', type: 'accumulation', confidence: 91, risk: 'Low', price: '1640.45', change: 1.8, reasoning: 'Unusual large block orders detected. OBV increasing while price consolidates — classic smart money accumulation at support.', indicators: { rsi: 48, macd: 'Neutral', volume: '3.1x Avg', ema20: 'Support' }, timeframe: '1D', impact: 'High' },
  { id: 4, symbol: 'ICICIBANK.NS', pattern: 'Bull Flag', type: 'breakout', confidence: 82, risk: 'Low', price: '1120.30', change: 2.4, reasoning: 'Forming bull flag pattern after strong impulse move. Consolidation on decreasing volume. Breakout target at ₹1180.', indicators: { rsi: 55, macd: 'Bullish', volume: '1.2x Avg', ema20: 'Above' }, timeframe: '4H', impact: 'Medium' },
  { id: 5, symbol: 'INFY.NS', pattern: 'Momentum Shift', type: 'momentum', confidence: 78, risk: 'Medium', price: '1480.90', change: -0.5, reasoning: 'Stochastic RSI crossed below 80 while price tests 50 EMA. Momentum weakening but trend still intact.', indicators: { rsi: 52, macd: 'Neutral', volume: '0.9x Avg', ema20: 'Testing' }, timeframe: '1D', impact: 'Low' },
  { id: 6, symbol: 'SBIN.NS', pattern: 'Trend Reversal', type: 'reversal', confidence: 85, risk: 'High', price: '820.15', change: 4.1, reasoning: 'Double bottom formation completed with neckline break. Volume confirmation present. Target: ₹880.', indicators: { rsi: 58, macd: 'Bullish Cross', volume: '2.2x Avg', ema20: 'Above' }, timeframe: '1D', impact: 'High' },
  { id: 7, symbol: 'WIPRO.NS', pattern: 'Unusual Volume', type: 'volume', confidence: 89, risk: 'Medium', price: '460.50', change: 5.2, reasoning: 'Volume surge 4.5x average with price holding above VWAP. Potential block deal activity. Smart money entering.', indicators: { rsi: 64, macd: 'Bullish', volume: '4.5x Avg', ema20: 'Above' }, timeframe: '15m', impact: 'High' },
  { id: 8, symbol: 'BHARTIARTL.NS', pattern: 'Bullish Engulfing', type: 'reversal', confidence: 76, risk: 'Low', price: '1540.80', change: 2.8, reasoning: 'Bullish engulfing candle at key support zone. Previous bearish trend showing exhaustion signals.', indicators: { rsi: 44, macd: 'Crossing', volume: '1.8x Avg', ema20: 'Below' }, timeframe: '1D', impact: 'Medium' },
]

function ConfidenceBar({ value }) {
  const color = value >= 85 ? 'var(--positive)' : value >= 70 ? 'var(--accent-primary)' : 'var(--color-neon-orange)'
  return (
    <div className="scanner-confidence-bar">
      <div className="scanner-confidence-fill" style={{ width: `${value}%`, background: color }} />
    </div>
  )
}

function ScannerCard({ signal, onAnalyze, onOpenChart }) {
  const [expanded, setExpanded] = useState(false)
  const isUp = signal.change > 0

  return (
    <motion.div
      className={`scanner-card ${expanded ? 'expanded' : ''}`}
      layout
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 300, damping: 30 }}
    >
      <div className="scanner-card-glow" data-type={signal.type} />

      <div className="scanner-card-header" onClick={() => setExpanded(!expanded)}>
        <div className="scanner-card-symbol">
          <div className={`scanner-direction-icon ${isUp ? 'up' : 'down'}`}>
            {isUp ? <ArrowUpRight size={16} /> : <ArrowDownRight size={16} />}
          </div>
          <div>
            <h4>{signal.symbol.replace('.NS', '')}</h4>
            <span className="scanner-price mono">₹{signal.price}</span>
          </div>
        </div>

        <div className="scanner-card-pattern">
          <span className="scanner-pattern-name">{signal.pattern}</span>
          <span className={`scanner-change mono ${isUp ? 'up' : 'down'}`}>
            {isUp ? '+' : ''}{signal.change}%
          </span>
        </div>

        <div className="scanner-card-metrics">
          <div className="scanner-metric">
            <Cpu size={11} />
            <span className="mono">{signal.confidence}%</span>
            <ConfidenceBar value={signal.confidence} />
          </div>
          <div className="scanner-meta-row">
            <span className={`scanner-risk risk-${signal.risk.toLowerCase()}`}>
              <ShieldCheck size={10} /> {signal.risk}
            </span>
            <span className="scanner-timeframe">
              <Clock size={10} /> {signal.timeframe}
            </span>
          </div>
        </div>

        <ChevronRight size={16} className={`scanner-expand-icon ${expanded ? 'rotated' : ''}`} />
      </div>

      <AnimatePresence>
        {expanded && (
          <motion.div
            className="scanner-card-detail"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 300, damping: 30 }}
          >
            <div className="scanner-reasoning">
              <div className="scanner-reasoning-header">
                <Eye size={12} /> <span>AI REASONING</span>
              </div>
              <p>{signal.reasoning}</p>
            </div>

            <div className="scanner-indicators">
              {Object.entries(signal.indicators).map(([key, val]) => (
                <div key={key} className="scanner-indicator-chip">
                  <span className="scanner-indicator-label">{key.toUpperCase()}</span>
                  <span className="scanner-indicator-value mono">{val}</span>
                </div>
              ))}
            </div>

            <div className="scanner-card-actions">
              <button className="scanner-action-btn primary" onClick={() => onOpenChart(signal)}>
                <BarChart3 size={13} /> Open Chart
              </button>
              <button className="scanner-action-btn" onClick={() => onAnalyze(signal)}>
                <Cpu size={13} /> Deep Analyze
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  )
}

export default function AIScanner() {
  const [activeFilter, setActiveFilter] = useState('all')
  const [scanning, setScanning] = useState(false)
  const [scanCount, setScanCount] = useState(8452)
  const { spawnWindow } = useOSStore()
  const { trendingStocks, fetchOpportunities } = useSentimentStore()

  useEffect(() => {
    const interval = setInterval(() => {
      setScanCount(prev => prev + Math.floor(Math.random() * 12))
    }, 3000)
    return () => clearInterval(interval)
  }, [])

  const handleScan = useCallback(() => {
    setScanning(true)
    fetchOpportunities()
    setTimeout(() => setScanning(false), 2500)
  }, [fetchOpportunities])

  const handleOpenChart = (signal) => {
    spawnWindow('chart', { symbol: signal.symbol })
  }

  const handleAnalyze = (signal) => {
    spawnWindow('signals', { symbol: signal.symbol, title: `AI Analysis: ${signal.symbol}` })
  }

  const filteredSignals = MOCK_PATTERNS.filter(
    s => activeFilter === 'all' || s.type === activeFilter
  )

  return (
    <section className="scanner-window">
      <div className="scanner-header">
        <div className="scanner-header-left">
          <div className="scanner-title-group">
            <Target className="scanner-icon-pulse" size={20} />
            <div>
              <h2>ALPHA HUNTER</h2>
              <p className="mono">AI-POWERED OPPORTUNITY SCANNER</p>
            </div>
          </div>
        </div>
        <div className="scanner-header-right">
          <div className="scanner-stat">
            <Activity size={12} />
            <span className="mono">{scanCount.toLocaleString()} SCANNED</span>
          </div>
          <button className={`scanner-refresh-btn ${scanning ? 'scanning' : ''}`} onClick={handleScan}>
            <RefreshCw size={14} className={scanning ? 'spin' : ''} />
            {scanning ? 'SCANNING...' : 'SCAN NOW'}
          </button>
        </div>
      </div>

      <div className="scanner-filters">
        {SCAN_TYPES.map(type => (
          <button
            key={type.id}
            className={`scanner-filter-btn ${activeFilter === type.id ? 'active' : ''}`}
            onClick={() => setActiveFilter(type.id)}
          >
            {type.label}
          </button>
        ))}
      </div>

      <div className="scanner-results">
        <AnimatePresence mode="popLayout">
          {filteredSignals.map(signal => (
            <ScannerCard
              key={signal.id}
              signal={signal}
              onAnalyze={handleAnalyze}
              onOpenChart={handleOpenChart}
            />
          ))}
        </AnimatePresence>
      </div>
    </section>
  )
}
