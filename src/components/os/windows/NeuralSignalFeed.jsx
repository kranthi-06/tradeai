import { useMemo, useState, useEffect } from 'react'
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

const MARKET_UNIVERSE = [
  {
    symbol: 'RELIANCE',
    price: 2945.2,
    confidence: 91,
    riskLevel: 'Low',
    trend: 'BULLISH',
    profitProbability: 84,
    momentum: 38,
    volumeSpike: 1.4,
    volatility: 22,
    stability: 92,
    sentiment: 82,
    timeframe: '1D',
    reason: 'Stable trend structure with controlled pullbacks and strong institutional demand.',
  },
  {
    symbol: 'TCS',
    price: 3950.25,
    confidence: 88,
    riskLevel: 'Low',
    trend: 'BULLISH',
    profitProbability: 79,
    momentum: 26,
    volumeSpike: 1.1,
    volatility: 18,
    stability: 90,
    sentiment: 78,
    timeframe: '1D',
    reason: 'Low-noise trend continuation with steady buyer absorption near support.',
  },
  {
    symbol: 'HDFCBANK',
    price: 1640.45,
    confidence: 89,
    riskLevel: 'Low',
    trend: 'BULLISH',
    profitProbability: 81,
    momentum: 34,
    volumeSpike: 1.6,
    volatility: 24,
    stability: 88,
    sentiment: 80,
    timeframe: '4H',
    reason: 'Higher-low formation with improving flow and clean risk placement.',
  },
  {
    symbol: 'ICICIBANK',
    price: 1120.3,
    confidence: 84,
    riskLevel: 'Low',
    trend: 'BULLISH',
    profitProbability: 77,
    momentum: 57,
    volumeSpike: 2.1,
    volatility: 31,
    stability: 78,
    sentiment: 75,
    timeframe: '4H',
    reason: 'Breakout compression resolving upward with reliable bank-sector strength.',
  },
  {
    symbol: 'INFY',
    price: 1480.9,
    confidence: 76,
    riskLevel: 'Medium',
    trend: 'NEUTRAL',
    profitProbability: 64,
    momentum: 45,
    volumeSpike: 1.3,
    volatility: 36,
    stability: 72,
    sentiment: 62,
    timeframe: '1D',
    reason: 'Momentum reset near average value; waiting for stronger continuation evidence.',
  },
  {
    symbol: 'SBIN',
    price: 820.15,
    confidence: 86,
    riskLevel: 'High',
    trend: 'BULLISH',
    profitProbability: 82,
    momentum: 76,
    volumeSpike: 2.7,
    volatility: 58,
    stability: 59,
    sentiment: 70,
    timeframe: '15M',
    reason: 'Fast impulse from reversal base, but spread and volatility remain elevated.',
  },
  {
    symbol: 'WIPRO',
    price: 460.5,
    confidence: 83,
    riskLevel: 'Medium',
    trend: 'BULLISH',
    profitProbability: 74,
    momentum: 69,
    volumeSpike: 4.5,
    volatility: 44,
    stability: 65,
    sentiment: 72,
    timeframe: '15M',
    reason: 'Unusual participation with price holding above VWAP; flow profile is improving.',
  },
  {
    symbol: 'BHARTIARTL',
    price: 1540.8,
    confidence: 80,
    riskLevel: 'Low',
    trend: 'BULLISH',
    profitProbability: 73,
    momentum: 52,
    volumeSpike: 1.8,
    volatility: 29,
    stability: 83,
    sentiment: 76,
    timeframe: '4H',
    reason: 'Trend remains intact after controlled retest of the prior breakout shelf.',
  },
  {
    symbol: 'BTCUSDT',
    price: 68240,
    confidence: 78,
    riskLevel: 'High',
    trend: 'BULLISH',
    profitProbability: 72,
    momentum: 81,
    volumeSpike: 3.2,
    volatility: 66,
    stability: 54,
    sentiment: 68,
    timeframe: '5M',
    reason: 'Crypto liquidity expansion with strong momentum, best handled as tactical exposure.',
  },
  {
    symbol: 'ETHUSDT',
    price: 3525,
    confidence: 74,
    riskLevel: 'High',
    trend: 'BULLISH',
    profitProbability: 69,
    momentum: 72,
    volumeSpike: 2.8,
    volatility: 61,
    stability: 56,
    sentiment: 66,
    timeframe: '5M',
    reason: 'Rotation follows BTC strength; continuation needs volume confirmation.',
  },
  {
    symbol: 'SOLUSDT',
    price: 158.4,
    confidence: 71,
    riskLevel: 'High',
    trend: 'BULLISH',
    profitProbability: 67,
    momentum: 87,
    volumeSpike: 3.8,
    volatility: 74,
    stability: 44,
    sentiment: 63,
    timeframe: '1M',
    reason: 'High-beta crypto move with excellent speed but fragile invalidation.',
  },
  {
    symbol: 'NIFTYBANK',
    price: 48210,
    confidence: 82,
    riskLevel: 'Medium',
    trend: 'BULLISH',
    profitProbability: 76,
    momentum: 63,
    volumeSpike: 2.2,
    volatility: 41,
    stability: 70,
    sentiment: 73,
    timeframe: '5M',
    reason: 'Index breadth supports fast continuation while market pulse remains positive.',
  },
]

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
    score: (stock) => stock.profitProbability * 0.45 + stock.momentum * 0.35 + stock.volumeSpike * 7,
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
    pulse: 'Smart Money',
    accent: 'teal',
    icon: Waves,
    filter: (stock) => stock.volumeSpike >= 1.6 || stock.sentiment >= 78,
    score: (stock) => stock.volumeSpike * 12 + stock.sentiment * 0.42 + stock.stability * 0.2,
  },
  {
    id: 'crypto',
    title: 'CRYPTO OPPORTUNITIES',
    pulse: '24/7 Market',
    accent: 'violet',
    icon: Sparkles,
    filter: (stock) => stock.symbol.includes('USDT'),
    score: (stock) => stock.momentum * 0.38 + stock.confidence * 0.34 + stock.profitProbability * 0.28,
  },
  {
    id: 'scalping',
    title: 'SCALPING ZONE',
    pulse: '1M / 5M Speed',
    accent: 'red',
    icon: Activity,
    filter: (stock) => ['1M', '5M', '15M'].includes(stock.timeframe) && stock.momentum >= 60,
    score: (stock) => stock.momentum * 0.5 + stock.volumeSpike * 9 + (100 - stock.volatility) * 0.12,
  },
]

function clamp(value, min = 0, max = 100) {
  return Math.max(min, Math.min(max, value))
}

function stabilityScore(stock) {
  return clamp(stock.confidence * 0.28 + stock.stability * 0.36 + (100 - stock.volatility) * 0.2 + stock.sentiment * 0.16)
}

function continuationProbability(stock) {
  return clamp(stock.confidence * 0.34 + stock.stability * 0.26 + stock.momentum * 0.22 + stock.sentiment * 0.18)
}

function riskClass(risk = '') {
  const value = risk.toLowerCase()
  if (value.includes('low')) return 'low'
  if (value.includes('high')) return 'high'
  return 'medium'
}

function normalizeLiveSignal(signal) {
  if (!signal?.updatedAt && !signal?.signal) return null
  const confidence = isNumber(signal.confidence) ? signal.confidence : 72
  const risk = signal.riskLevel || 'Medium'
  const trend = signal.trend || (signal.signal === 'SELL' ? 'BEARISH' : 'BULLISH')

  return {
    symbol: (signal.detectedSymbol || signal.symbol || 'LIVEAI').replace('.NS', '').replace('.BO', ''),
    price: signal.entryPrice || signal.livePrice || 0,
    confidence,
    riskLevel: risk,
    trend,
    profitProbability: clamp(confidence + (signal.signal === 'BUY' ? 6 : -4)),
    momentum: clamp(signal.momentumStrength ?? confidence - 8),
    volumeSpike: 2.4,
    volatility: risk === 'High' ? 62 : risk === 'Low' ? 24 : 40,
    stability: risk === 'Low' ? 86 : risk === 'High' ? 48 : 68,
    sentiment: clamp(confidence - 2),
    timeframe: signal.detectedTimeframe || 'LIVE',
    reason: signal.aiExplanation || signal.reasons?.[0] || 'Live AI signal entered the ranking model.',
    live: true,
  }
}

function useMarketPulse() {
  const [tick, setTick] = useState(0)

  useEffect(() => {
    const interval = window.setInterval(() => setTick((value) => value + 1), 3500)
    return () => window.clearInterval(interval)
  }, [])

  return tick
}

function buildRankedUniverse(currentSignal, signalHistory, tick) {
  const live = normalizeLiveSignal(currentSignal)
  const history = signalHistory
    .slice(-5)
    .map((item, index) => normalizeLiveSignal({ ...item, updatedAt: item.time, symbol: item.symbol || `AI-${index + 1}` }))
    .filter(Boolean)

  const deduped = []
  const seen = new Set()
  const combined = [...(live ? [live] : []), ...history, ...MARKET_UNIVERSE]

  combined.forEach((stock) => {
    if (seen.has(stock.symbol)) return
    seen.add(stock.symbol)
    deduped.push(stock)
  })

  return deduped.map((stock, index) => {
    const wave = Math.sin((tick + index) * 0.7)
    const drift = Math.round(wave * 2)
    return {
      ...stock,
      confidence: clamp(stock.confidence + drift),
      profitProbability: clamp(stock.profitProbability + drift),
      momentum: clamp(stock.momentum + Math.round(wave * 4)),
      volumeSpike: Math.max(0.7, Number((stock.volumeSpike + wave * 0.08).toFixed(1))),
      rankScore: stabilityScore(stock),
    }
  })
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
        <span className="ai-live-price">{formatPrice(stock.price) || 'Live'}</span>
        <span className="ai-confidence">{Math.round(stock.confidence)}% AI</span>
      </div>

      <MiniTrend stock={stock} />

      <div className="ai-card-metrics">
        <span><ShieldCheck size={10} /> {stock.riskLevel}</span>
        <span><Gauge size={10} /> {Math.round(stock.profitProbability)}% profit</span>
        <span><BarChart3 size={10} /> {Math.round(stock.momentum)}% mom</span>
        <span><Radio size={10} /> {stock.volumeSpike.toFixed(1)}x vol</span>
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
          Market pulse live
        </div>
      </div>

      <div className="ai-stock-rail">
        <AnimatePresence mode="popLayout" initial={false}>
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
  const tick = useMarketPulse()

  const rankedCategories = useMemo(() => {
    const universe = buildRankedUniverse(currentSignal, signalHistory, tick)

    return CATEGORY_DEFS.map((category) => ({
      ...category,
      stocks: universe
        .filter(category.filter)
        .map((stock) => ({ ...stock, rankScore: category.score(stock) }))
        .sort((a, b) => b.rankScore - a.rankScore)
        .slice(0, 6),
    }))
  }, [currentSignal, signalHistory, tick])

  const totalActive = rankedCategories.reduce((sum, category) => sum + category.stocks.length, 0)
  const connected = streamStatus === 'connected'

  return (
    <section className="neural-feed-window ai-signal-workspace">
      <div className="os-panel-heading ai-workspace-heading">
        <div>
          <p className="panel-eyebrow">Live Neural Intelligence Stream</p>
          <h2>Category-Based AI Signal Workspace</h2>
          <span>{totalActive} ranked opportunities organized by stability, risk, trend, and flow.</span>
        </div>
        <span className={`live-badge ${connected ? 'border-neon-green/25 bg-neon-green/10 text-neon-green' : 'border-neon-orange/25 bg-neon-orange/10 text-neon-orange'}`}>
          {streamStatus}
        </span>
      </div>

      <div className="ai-workspace-command">
        <div><BrainCircuit size={16} /> Stability ranking engine online</div>
        <div><Activity size={16} /> Auto-reordering every live pulse</div>
        <div><Sparkles size={16} /> Weak signals filtered from rails</div>
      </div>

      <div className="ai-category-stack">
        {rankedCategories.map((category) => (
          <CategoryRail key={category.id} category={category} stocks={category.stocks} />
        ))}
      </div>
    </section>
  )
}
