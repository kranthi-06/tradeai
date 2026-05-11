import { useState, useCallback, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Target, RefreshCw, ChevronRight, ShieldCheck, BarChart3,
  Activity, Cpu, Eye, ArrowUpRight, ArrowDownRight, Clock
} from 'lucide-react'
import { useOSStore, useSentimentStore, useSignalStore } from '../../../store'

const SCAN_TYPES = [
  { id: 'all', label: 'ALL SCANS' },
  { id: 'breakout', label: 'BREAKOUTS' },
  { id: 'volume', label: 'VOLUME' },
  { id: 'momentum', label: 'MOMENTUM' },
  { id: 'reversal', label: 'REVERSALS' },
  { id: 'accumulation', label: 'ACCUMULATION' },
]

function isNumber(value) {
  return typeof value === 'number' && Number.isFinite(value)
}

function numberOr(value, fallback = 0) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

function inferType(value = '') {
  const text = String(value).toLowerCase()
  if (text.includes('break')) return 'breakout'
  if (text.includes('volume') || text.includes('flow')) return 'volume'
  if (text.includes('reversal') || text.includes('engulf')) return 'reversal'
  if (text.includes('accum')) return 'accumulation'
  return 'momentum'
}

function formatPrice(value) {
  if (!isNumber(value)) return 'Live'
  return Math.abs(value) >= 1000 ? value.toLocaleString(undefined, { maximumFractionDigits: 2 }) : value.toFixed(4)
}

function riskLabel(value) {
  const text = String(value || 'Medium')
  if (text.toLowerCase().includes('low')) return 'Low'
  if (text.toLowerCase().includes('high')) return 'High'
  return 'Medium'
}

function opportunityFromVision(signal) {
  const desktopVisionAvailable = typeof window !== 'undefined' && Boolean(window.neuroTrade)
  if (!desktopVisionAvailable) return null
  const symbol = signal.detectedSymbol || signal.symbol
  const hasVision = signal?.source !== 'initializing' && (signal.chartDetected || signal.signal || isNumber(signal.confidence))
  if (!hasVision) return null
  const pattern = signal.candlePatterns?.[0] || signal.breakoutAlert || signal.signal || 'Visible chart scan'
  return {
    id: `vision-${signal.updatedAt || signal.lastProcessedFrameTimestamp || 'live'}`,
    symbol: symbol || 'LIVE CHART',
    pattern,
    type: inferType(pattern),
    confidence: numberOr(signal.confidence, 0),
    risk: riskLabel(signal.riskLevel),
    price: formatPrice(signal.entryPrice),
    change: 0,
    reasoning: signal.reasons?.[0] || signal.aiExplanation || `${signal.candleCount || 0} visible candles detected from the active chart.`,
    indicators: {
      trend: signal.trend || 'Pending',
      candles: signal.candleCount ?? '--',
      fps: isNumber(signal.captureFps) ? signal.captureFps.toFixed(1) : '--',
      source: signal.sourceKind || 'screen',
    },
    timeframe: signal.detectedTimeframe || 'LIVE',
  }
}

function opportunityFromBackend(stock, index) {
  const symbol = stock.symbol || stock.fullSymbol
  if (!symbol) return null
  const pattern = stock.category || stock.recommendation || stock.signal || stock.momentum || 'Live opportunity'
  return {
    id: `${symbol}-${pattern}-${index}`,
    symbol,
    pattern,
    type: inferType(pattern),
    confidence: numberOr(stock.score ?? stock.momentumScore, 0),
    risk: riskLabel(stock.risk),
    price: formatPrice(stock.price),
    change: numberOr(stock.change_percent ?? stock.change, 0),
    reasoning: stock.aiAnalysis || [stock.recommendation, stock.sentiment, stock.trend].filter(Boolean).join(' / ') || 'Backend opportunity scan returned this symbol.',
    indicators: stock.indicators || {
      trend: stock.trend || '--',
      sentiment: stock.sentiment || '--',
      rsi: stock.rsi ?? '--',
      score: stock.score ?? '--',
    },
    timeframe: stock.timeframe || 'LIVE',
  }
}

function ConfidenceBar({ value }) {
  const color = value >= 85 ? 'var(--positive)' : value >= 70 ? 'var(--accent-primary)' : 'var(--color-neon-orange)'
  return (
    <div className="scanner-confidence-bar">
      <div className="scanner-confidence-fill" style={{ width: `${Math.max(0, Math.min(100, value))}%`, background: color }} />
    </div>
  )
}

function ScannerCard({ signal, onAnalyze, onOpenChart }) {
  const [expanded, setExpanded] = useState(false)
  const isUp = signal.change >= 0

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
            <h4>{signal.symbol.replace('.NS', '').replace('.BO', '')}</h4>
            <span className="scanner-price mono">{signal.price}</span>
          </div>
        </div>

        <div className="scanner-card-pattern">
          <span className="scanner-pattern-name">{signal.pattern}</span>
          <span className={`scanner-change mono ${isUp ? 'up' : 'down'}`}>
            {isUp ? '+' : ''}{signal.change.toFixed(2)}%
          </span>
        </div>

        <div className="scanner-card-metrics">
          <div className="scanner-metric">
            <Cpu size={11} />
            <span className="mono">{Math.round(signal.confidence)}%</span>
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
                  <span className="scanner-indicator-value mono">{String(val)}</span>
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
  const { spawnWindow } = useOSStore()
  const { trendingStocks, fetchOpportunities, opportunitySummary } = useSentimentStore()
  const currentSignal = useSignalStore((state) => state.currentSignal)

  const signals = useMemo(() => {
    return [
      opportunityFromVision(currentSignal),
      ...trendingStocks.map(opportunityFromBackend),
    ].filter(Boolean)
  }, [currentSignal, trendingStocks])

  const handleScan = useCallback(async () => {
    setScanning(true)
    await fetchOpportunities()
    setScanning(false)
  }, [fetchOpportunities])

  const handleOpenChart = (signal) => {
    if (signal.symbol === 'LIVE CHART') return
    spawnWindow('chart', { symbol: signal.symbol })
  }

  const handleAnalyze = (signal) => {
    spawnWindow('signals', { symbol: signal.symbol, title: `AI Analysis: ${signal.symbol}` })
  }

  const filteredSignals = signals.filter(
    (signal) => activeFilter === 'all' || signal.type === activeFilter
  )
  const scanCount = opportunitySummary?.totalScanned || signals.length || currentSignal.candleCount || 0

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
          {filteredSignals.length === 0 && (
            <motion.div className="scanner-card" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <div className="scanner-card-header">
                <div className="scanner-card-symbol">
                  <div className="scanner-direction-icon"><Eye size={16} /></div>
                  <div>
                    <h4>NO LIVE SCANS</h4>
                    <span className="scanner-price mono">Waiting for online opportunity data</span>
                  </div>
                </div>
              </div>
            </motion.div>
          )}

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
