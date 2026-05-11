import { useMemo } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import {
  Activity,
  BarChart3,
  BrainCircuit,
  Flame,
  Gauge,
  Radio,
  ShieldCheck,
  Sparkles,
  TrendingUp,
  Waves,
  Zap,
} from 'lucide-react'
import { useLiveSignalStream } from '../../../hooks/useLiveSignalStream'
import { useSignalStore } from '../../../store'
import { formatPrice, isNumber } from '../../LiveDataStates'

const spring = { type: 'spring', stiffness: 280, damping: 28 }

const CATEGORY_DEFS = [
  {
    id: 'stable',
    title: 'STABLE PROFIT STOCKS',
    pulse: 'Low Volatility',
    accent: 'cyan',
    icon: ShieldCheck,
    filter: (stock) => stock.stability >= 78 && stock.volatility <= 34,
    score: (stock) => stabilityScore(stock),
  },
  {
    id: 'momentum',
    title: 'HIGH MOMENTUM STOCKS',
    pulse: 'Breakout Velocity',
    accent: 'green',
    icon: Flame,
    filter: (stock) => stock.momentum >= 55 || stock.volumeSpike >= 2,
    score: (stock) => stock.momentum * 0.42 + stock.volumeSpike * 8 + stock.confidence * 0.28,
  },
  {
    id: 'low-risk',
    title: 'LOW RISK AI PICKS',
    pulse: 'Safer Entries',
    accent: 'blue',
    icon: Gauge,
    filter: (stock) => stock.riskLevel === 'Low' && stock.confidence >= 78,
    score: (stock) => stock.confidence * 0.38 + stock.stability * 0.4 + (100 - stock.volatility) * 0.22,
  },
  {
    id: 'high-risk',
    title: 'HIGH RISK / HIGH REWARD',
    pulse: 'Volatility Active',
    accent: 'orange',
    icon: Zap,
    filter: (stock) => stock.riskLevel === 'High' || stock.volatility >= 55,
    score: (stock) => stock.confidence * 0.45 + stock.momentum * 0.35 + stock.volumeSpike * 7,
  },
  {
    id: 'continuation',
    title: 'AI TREND CONTINUATION',
    pulse: 'Trend Following',
    accent: 'purple',
    icon: TrendingUp,
    filter: (stock) => stock.trend === 'BULLISH' && stock.confidence >= 74,
    score: (stock) => continuationProbability(stock),
  },
  {
    id: 'flow',
    title: 'INSTITUTIONAL FLOW',
    pulse: 'Visible Momentum',
    accent: 'teal',
    icon: Waves,
    filter: (stock) => stock.volumeSpike >= 1.6 || stock.momentum >= 55,
    score: (stock) => stock.volumeSpike * 12 + stock.momentum * 0.42 + stock.stability * 0.2,
  },
  {
    id: 'crypto',
    title: 'CRYPTO OPPORTUNITIES',
    pulse: 'Detected Pair',
    accent: 'violet',
    icon: Sparkles,
    filter: (stock) => stock.symbol.includes('USDT') || stock.symbol.includes('/USD'),
    score: (stock) => stock.momentum * 0.38 + stock.confidence * 0.34 + stock.profitProbability * 0.28,
  },
  {
    id: 'scalping',
    title: 'SCALPING ZONE',
    pulse: 'Low-Timeframe Speed',
    accent: 'red',
    icon: Activity,
    filter: (stock) => ['1M', '3M', '5M', '15M', 'LIVE'].includes(stock.timeframe) && stock.momentum >= 50,
    score: (stock) => stock.momentum * 0.5 + stock.volumeSpike * 9 + (100 - stock.volatility) * 0.12,
  },
]

function clamp(value, min = 0, max = 100) {
  return Math.max(min, Math.min(max, value))
}

function stabilityScore(stock) {
  return clamp(stock.confidence * 0.28 + stock.stability * 0.36 + (100 - stock.volatility) * 0.2 + stock.momentum * 0.16)
}

function continuationProbability(stock) {
  return clamp(stock.confidence * 0.34 + stock.stability * 0.26 + stock.momentum * 0.22 + stock.profitProbability * 0.18)
}

function riskClass(risk = '') {
  const value = risk.toLowerCase()
  if (value.includes('low')) return 'low'
  if (value.includes('high')) return 'high'
  return 'medium'
}

function normalizeRisk(value) {
  const risk = String(value || 'Medium')
  if (risk.toLowerCase().includes('low')) return 'Low'
  if (risk.toLowerCase().includes('high')) return 'High'
  return 'Medium'
}

function normalizeLiveSignal(signal) {
  const hasLiveFrame = signal?.source !== 'initializing' && (
    signal?.signal ||
    signal?.chartDetected ||
    isNumber(signal?.confidence) ||
    signal?.updatedAt
  )
  if (!hasLiveFrame) return null

  const confidence = isNumber(signal.confidence) ? signal.confidence : 50
  const riskLevel = normalizeRisk(signal.riskLevel)
  const trend = signal.trend || (signal.signal === 'SELL' ? 'BEARISH' : signal.signal === 'BUY' ? 'BULLISH' : 'NEUTRAL')
  const momentum = clamp(signal.momentumStrength ?? signal.trendStrength ?? confidence - 8)
  const symbol = (signal.detectedSymbol || signal.symbol || 'ACTIVE SCREEN').replace('.NS', '').replace('.BO', '')

  return {
    symbol,
    price: signal.entryPrice || 0,
    confidence,
    riskLevel,
    trend,
    profitProbability: clamp(confidence + (signal.signal === 'BUY' ? 6 : signal.signal === 'SELL' ? -6 : 0)),
    momentum,
    volumeSpike: signal.chartDetected ? 1.8 : 1,
    volatility: riskLevel === 'High' ? 62 : riskLevel === 'Low' ? 24 : 40,
    stability: riskLevel === 'Low' ? 86 : riskLevel === 'High' ? 48 : 68,
    timeframe: (signal.detectedTimeframe || 'LIVE').toUpperCase(),
    reason: signal.aiExplanation || signal.reasons?.[0] || 'Live screen-vision signal entered the ranking model.',
    live: true,
  }
}

function buildRankedUniverse(currentSignal, signalHistory) {
  const live = normalizeLiveSignal(currentSignal)
  const history = signalHistory
    .slice(-5)
    .map((item) => normalizeLiveSignal({ ...item, updatedAt: item.updatedAt || item.time }))
    .filter(Boolean)

  const deduped = []
  const seen = new Set()
  const combined = [...(live ? [live] : []), ...history]

  combined.forEach((stock) => {
    if (seen.has(stock.symbol)) return
    seen.add(stock.symbol)
    deduped.push(stock)
  })

  return deduped
}

function MiniTrend({ stock }) {
  const points = useMemo(() => {
    const base = stock.trend === 'BEARISH' ? [28, 25, 22, 24, 18, 16] : [14, 18, 17, 24, 28, 34]
    return base.map((point, index) => `${index * 18},${40 - clamp(point + stock.momentum * 0.12, 8, 38)}`).join(' ')
  }, [stock])

  const segments = points.split(' ')
  const lastY = segments[segments.length - 1]?.split(',')[1] || 12

  return (
    <svg className="ai-mini-trend" viewBox="0 0 90 42" aria-hidden="true">
      <polyline points={points} />
      <circle cx="90" cy={lastY} r="2.2" />
    </svg>
  )
}

function OpportunityCard({ stock, accent }) {
  const positive = stock.trend !== 'BEARISH'

  return (
    <motion.article
      layout
      className={`ai-opportunity-card accent-${accent} risk-${riskClass(stock.riskLevel)}`}
      initial={{ opacity: 0, y: 16, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -10, scale: 0.96 }}
      transition={spring}
    >
      <div className="ai-card-orbit" />
      <header className="ai-card-head">
        <div>
          <strong>{stock.symbol}</strong>
          <span>{stock.timeframe} AI window</span>
        </div>
        <div className={`trend-pill ${positive ? 'up' : 'down'}`}>
          <TrendingUp size={11} />
          {stock.trend}
        </div>
      </header>

      <div className="ai-card-price-row">
        <span className="ai-live-price">{formatPrice(stock.price) || 'Screen'}</span>
        <span className="ai-confidence">{Math.round(stock.confidence)}% AI</span>
      </div>

      <MiniTrend stock={stock} />

      <div className="ai-card-metrics">
        <span><ShieldCheck size={10} /> {stock.riskLevel}</span>
        <span><Gauge size={10} /> {Math.round(stock.profitProbability)}% profit</span>
        <span><BarChart3 size={10} /> {Math.round(stock.momentum)}% mom</span>
        <span><Radio size={10} /> {stock.volumeSpike.toFixed(1)}x visual</span>
      </div>

      <p>{stock.reason}</p>
    </motion.article>
  )
}

function CategoryRail({ category, stocks }) {
  const Icon = category.icon
  const averageConfidence = stocks.length
    ? Math.round(stocks.reduce((sum, stock) => sum + stock.confidence, 0) / stocks.length)
    : 0

  return (
    <motion.section
      layout
      className={`ai-category-module accent-${category.accent}`}
      initial={{ opacity: 0, y: 18 }}
      animate={{ opacity: 1, y: 0 }}
      transition={spring}
    >
      <div className="ai-category-header">
        <div className="ai-category-title">
          <span className="ai-category-icon"><Icon size={16} /></span>
          <div>
            <h3>{category.title}</h3>
            <p>{stocks.length} Active / Avg Confidence {averageConfidence}% / {category.pulse}</p>
          </div>
        </div>
        <div className="ai-market-pulse">
          <span />
          Vision stream
        </div>
      </div>

      <div className="ai-stock-rail">
        <AnimatePresence mode="popLayout" initial={false}>
          {stocks.length === 0 && (
            <motion.article className={`ai-opportunity-card accent-${category.accent}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <header className="ai-card-head">
                <div>
                  <strong>WAITING</strong>
                  <span>Live screen frame required</span>
                </div>
              </header>
              <p>No real signal has qualified for this category yet.</p>
            </motion.article>
          )}
          {stocks.map((stock) => (
            <OpportunityCard key={`${category.id}-${stock.symbol}`} stock={stock} accent={category.accent} />
          ))}
        </AnimatePresence>
      </div>
    </motion.section>
  )
}

export default function NeuralSignalFeed() {
  useLiveSignalStream('signals', true)
  const { currentSignal, signalHistory, streamStatus } = useSignalStore()

  const rankedCategories = useMemo(() => {
    const universe = buildRankedUniverse(currentSignal, signalHistory)

    return CATEGORY_DEFS.map((category) => ({
      ...category,
      stocks: universe
        .filter(category.filter)
        .map((stock) => ({ ...stock, rankScore: category.score(stock) }))
        .sort((a, b) => b.rankScore - a.rankScore)
        .slice(0, 6),
    }))
  }, [currentSignal, signalHistory])

  const totalActive = rankedCategories.reduce((sum, category) => sum + category.stocks.length, 0)
  const connected = streamStatus === 'connected'

  return (
    <section className="neural-feed-window ai-signal-workspace">
      <div className="os-panel-heading ai-workspace-heading">
        <div>
          <p className="panel-eyebrow">Live Neural Intelligence Stream</p>
          <h2>Category-Based AI Signal Workspace</h2>
          <span>{totalActive} live entries organized by stability, risk, trend, and visible flow.</span>
        </div>
        <span className={`live-badge ${connected ? 'border-neon-green/25 bg-neon-green/10 text-neon-green' : 'border-neon-orange/25 bg-neon-orange/10 text-neon-orange'}`}>
          {streamStatus}
        </span>
      </div>

      <div className="ai-workspace-command">
        <div><BrainCircuit size={16} /> Screen-vision ranking engine online</div>
        <div><Activity size={16} /> Reorders when real frames arrive</div>
        <div><Sparkles size={16} /> Idle categories stay empty until detected</div>
      </div>

      <div className="ai-category-stack">
        {rankedCategories.map((category) => (
          <CategoryRail key={category.id} category={category} stocks={category.stocks} />
        ))}
      </div>
    </section>
  )
}
