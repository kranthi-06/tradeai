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
import { useMarketStore, useSentimentStore, useSignalStore } from '../../../store'
import { formatPrice, isNumber } from '../../LiveDataStates'

const spring = { type: 'spring', stiffness: 280, damping: 28 }

const CATEGORY_DEFS = [
  {
    id: 'stable',
    title: 'STABLE PROFIT STOCKS',
    pulse: 'Low Volatility',
    accent: 'cyan',
    icon: ShieldCheck,
    filter: (stock) => stock.stability >= 72 && stock.volatility <= 42,
    score: (stock) => stabilityScore(stock),
  },
  {
    id: 'momentum',
    title: 'HIGH MOMENTUM STOCKS',
    pulse: 'Breakout Velocity',
    accent: 'green',
    icon: Flame,
    filter: (stock) => stock.momentum >= 55 || Math.abs(stock.changePercent) >= 1,
    score: (stock) => stock.momentum * 0.42 + Math.abs(stock.changePercent) * 12 + stock.confidence * 0.28,
  },
  {
    id: 'low-risk',
    title: 'LOW RISK AI PICKS',
    pulse: 'Safer Entries',
    accent: 'blue',
    icon: Gauge,
    filter: (stock) => stock.riskLevel === 'Low' && stock.confidence >= 68,
    score: (stock) => stock.confidence * 0.38 + stock.stability * 0.4 + (100 - stock.volatility) * 0.22,
  },
  {
    id: 'high-risk',
    title: 'HIGH RISK / HIGH REWARD',
    pulse: 'Volatility Active',
    accent: 'orange',
    icon: Zap,
    filter: (stock) => stock.riskLevel === 'High' || stock.volatility >= 55,
    score: (stock) => stock.confidence * 0.45 + stock.momentum * 0.35 + Math.abs(stock.changePercent) * 9,
  },
  {
    id: 'continuation',
    title: 'AI TREND CONTINUATION',
    pulse: 'Trend Following',
    accent: 'purple',
    icon: TrendingUp,
    filter: (stock) => stock.trend === 'BULLISH' && stock.confidence >= 64,
    score: (stock) => continuationProbability(stock),
  },
  {
    id: 'flow',
    title: 'INSTITUTIONAL FLOW',
    pulse: 'Volume + Sentiment',
    accent: 'teal',
    icon: Waves,
    filter: (stock) => stock.volumeScore >= 55 || stock.sentimentScore >= 65,
    score: (stock) => stock.volumeScore * 0.32 + stock.sentimentScore * 0.42 + stock.stability * 0.2,
  },
  {
    id: 'crypto',
    title: 'CRYPTO OPPORTUNITIES',
    pulse: '24/7 Market',
    accent: 'violet',
    icon: Sparkles,
    filter: (stock) => stock.symbol.includes('USDT') || stock.symbol.includes('BTC') || stock.symbol.includes('ETH'),
    score: (stock) => stock.momentum * 0.38 + stock.confidence * 0.34 + stock.profitProbability * 0.28,
  },
  {
    id: 'scalping',
    title: 'SCALPING ZONE',
    pulse: 'Fast Movers',
    accent: 'red',
    icon: Activity,
    filter: (stock) => stock.momentum >= 62 && stock.volatility >= 35,
    score: (stock) => stock.momentum * 0.5 + Math.abs(stock.changePercent) * 10 + (100 - stock.volatility) * 0.12,
  },
]

function clamp(value, min = 0, max = 100) {
  return Math.max(min, Math.min(max, Number(value) || 0))
}

function cleanSymbol(symbol = '') {
  return String(symbol).replace('.NS', '').replace('.BO', '')
}

function numberOr(value, fallback = 0) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : fallback
}

function stabilityScore(stock) {
  return clamp(stock.confidence * 0.28 + stock.stability * 0.36 + (100 - stock.volatility) * 0.2 + stock.sentimentScore * 0.16)
}

function continuationProbability(stock) {
  return clamp(stock.confidence * 0.34 + stock.stability * 0.26 + stock.momentum * 0.22 + stock.sentimentScore * 0.18)
}

function riskClass(risk = '') {
  const value = risk.toLowerCase()
  if (value.includes('low')) return 'low'
  if (value.includes('high')) return 'high'
  return 'medium'
}

function riskFromChange(changePercent, confidence) {
  if (Math.abs(changePercent) >= 2.4 || confidence < 58) return 'High'
  if (Math.abs(changePercent) <= 0.8 && confidence >= 68) return 'Low'
  return 'Medium'
}

function stockFromQuote(stock) {
  const symbol = stock.symbol || stock.fullSymbol
  const price = numberOr(stock.price, null)
  if (!symbol || !isNumber(price)) return null

  const changePercent = numberOr(stock.change_percent ?? stock.change)
  const absChange = Math.abs(changePercent)
  const confidence = clamp(stock.score ?? 58 + absChange * 9)
  const momentum = clamp(45 + absChange * 14)
  const volatility = clamp(20 + absChange * 16)
  const riskLevel = stock.risk || riskFromChange(changePercent, confidence)
  const trend = changePercent >= 0 ? 'BULLISH' : 'BEARISH'

  return {
    symbol: cleanSymbol(symbol),
    fullSymbol: symbol,
    price,
    confidence,
    riskLevel,
    trend,
    profitProbability: clamp(confidence + (changePercent >= 0 ? 4 : -4)),
    momentum,
    volumeScore: clamp(numberOr(stock.volume, 0) > 0 ? 58 + Math.log10(numberOr(stock.volume, 1)) * 4 : momentum),
    volatility,
    stability: clamp(92 - volatility + confidence * 0.18),
    sentimentScore: clamp(stock.sentiment === 'POSITIVE' ? 72 : stock.sentiment === 'CAUTIOUS' ? 52 : 58 + changePercent * 4),
    changePercent,
    timeframe: stock.timeframe || '1D',
    reason: stock.aiAnalysis || stock.ai_analysis || `${cleanSymbol(symbol)} is ranked from live online quote movement, volume, and signal confidence.`,
  }
}

function stockFromSignal(signal) {
  if (signal?.source !== 'live-api' || (!signal.signal && !isNumber(signal.confidence))) return null
  const symbol = signal.symbol || signal.detectedSymbol
  const price = numberOr(signal.entryPrice, null)
  if (!symbol || !isNumber(price)) return null

  const confidence = clamp(signal.confidence)
  const riskLevel = signal.riskLevel?.toLowerCase().includes('controlled') ? 'Low' : 'Medium'
  const trend = signal.signal === 'SELL' ? 'BEARISH' : signal.signal === 'BUY' ? 'BULLISH' : 'NEUTRAL'

  return {
    symbol: cleanSymbol(symbol),
    fullSymbol: symbol,
    price,
    confidence,
    riskLevel,
    trend,
    profitProbability: clamp(confidence + (signal.signal === 'BUY' ? 6 : signal.signal === 'SELL' ? -6 : 0)),
    momentum: clamp(signal.momentumStrength ?? signal.trendStrength ?? confidence - 8),
    volumeScore: clamp(signal.trendStrength ?? confidence),
    volatility: riskLevel === 'Low' ? 24 : 40,
    stability: riskLevel === 'Low' ? 86 : 68,
    sentimentScore: clamp(confidence - 2),
    changePercent: 0,
    timeframe: 'LIVE',
    reason: signal.aiExplanation || signal.reasons?.[0] || 'Live market signal from online quote and technical indicators.',
  }
}

function buildRankedUniverse(currentSignal, signalHistory, watchlist, opportunities) {
  const combined = [
    stockFromSignal(currentSignal),
    ...signalHistory.slice(-4).map((item) => stockFromSignal({ ...item, source: item.source || 'live-api' })),
    ...opportunities.map(stockFromQuote),
    ...watchlist.map(stockFromQuote),
  ].filter(Boolean)

  const deduped = []
  const seen = new Set()
  combined.forEach((stock) => {
    if (seen.has(stock.fullSymbol)) return
    seen.add(stock.fullSymbol)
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
          <span>{stock.timeframe} market window</span>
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
        <span><Radio size={10} /> {stock.changePercent >= 0 ? '+' : ''}{stock.changePercent.toFixed(2)}%</span>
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
          Online market data
        </div>
      </div>

      <div className="ai-stock-rail">
        <AnimatePresence mode="popLayout" initial={false}>
          {stocks.length === 0 && (
            <motion.article className={`ai-opportunity-card accent-${category.accent}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <header className="ai-card-head">
                <div>
                  <strong>SYNCING</strong>
                  <span>Waiting for qualifying live stocks</span>
                </div>
              </header>
              <p>This category fills only when the online market scan returns matching live data.</p>
            </motion.article>
          )}
          {stocks.map((stock) => (
            <OpportunityCard key={`${category.id}-${stock.fullSymbol}`} stock={stock} accent={category.accent} />
          ))}
        </AnimatePresence>
      </div>
    </motion.section>
  )
}

export default function NeuralSignalFeed() {
  useLiveSignalStream('signals', true)
  const { currentSignal, signalHistory, streamStatus } = useSignalStore()
  const { watchlist } = useMarketStore()
  const { trendingStocks } = useSentimentStore()

  const rankedCategories = useMemo(() => {
    const universe = buildRankedUniverse(currentSignal, signalHistory, watchlist, trendingStocks)

    return CATEGORY_DEFS.map((category) => ({
      ...category,
      stocks: universe
        .filter(category.filter)
        .map((stock) => ({ ...stock, rankScore: category.score(stock) }))
        .sort((a, b) => b.rankScore - a.rankScore)
        .slice(0, 6),
    }))
  }, [currentSignal, signalHistory, watchlist, trendingStocks])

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
        <div><BrainCircuit size={16} /> Online quote ranking engine active</div>
        <div><Activity size={16} /> Opportunity rails update from live API scans</div>
        <div><Sparkles size={16} /> Empty rails wait for qualifying real symbols</div>
      </div>

      <div className="ai-category-stack">
        {rankedCategories.map((category) => (
          <CategoryRail key={category.id} category={category} stocks={category.stocks} />
        ))}
      </div>
    </section>
  )
}
