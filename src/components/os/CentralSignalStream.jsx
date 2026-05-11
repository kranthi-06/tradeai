import { useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { ArrowUpRight, ArrowDownRight, Activity, Cpu, ShieldAlert, Zap, Target } from 'lucide-react'
import { useMarketStore, useOSStore, useSentimentStore, useSignalStore } from '../../store'

function isNumber(value) {
  return typeof value === 'number' && Number.isFinite(value)
}

function numberOrNull(value) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

function formatPrice(value) {
  const numeric = numberOrNull(value)
  if (!isNumber(numeric)) return 'Live'
  return Math.abs(numeric) >= 1000 ? numeric.toLocaleString(undefined, { maximumFractionDigits: 2 }) : numeric.toFixed(4)
}

function formatTime(value) {
  if (!value) return 'Live'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

function cleanSymbol(symbol = '') {
  return String(symbol).replace('.NS', '').replace('.BO', '')
}

function signalType(signal, change) {
  const value = String(signal || '').toUpperCase()
  if (value === 'BUY') return 'bullish'
  if (value === 'SELL') return 'bearish'
  if (isNumber(change)) return change >= 0 ? 'bullish' : 'bearish'
  return 'neutral'
}

function fromCurrentSignal(signal) {
  const hasMarketSignal = signal?.source === 'live-api' && (signal.signal || isNumber(signal.confidence) || isNumber(signal.entryPrice))
  if (!hasMarketSignal) return null

  return {
    id: `signal-${signal.updatedAt || signal.symbol || 'live'}`,
    type: signalType(signal.signal),
    rawSymbol: signal.symbol || signal.detectedSymbol,
    symbol: cleanSymbol(signal.symbol || signal.detectedSymbol || 'LIVE'),
    confidence: isNumber(signal.confidence) ? Math.round(signal.confidence) : null,
    msg: signal.reasons?.[0] || signal.aiExplanation || 'Live technical signal calculated from online market data.',
    time: formatTime(signal.updatedAt),
    price: formatPrice(signal.entryPrice),
    risk: signal.riskLevel || 'Market',
    target: isNumber(signal.takeProfit) ? formatPrice(signal.takeProfit) : 'Pending',
  }
}

function fromHistory(item, index = 0) {
  if (!item?.symbol && !item?.detectedSymbol) return null
  return {
    id: `history-${item.updatedAt || item.time || index}-${item.symbol || item.detectedSymbol}`,
    type: signalType(item.signal),
    rawSymbol: item.symbol || item.detectedSymbol,
    symbol: cleanSymbol(item.symbol || item.detectedSymbol),
    confidence: isNumber(item.confidence) ? Math.round(item.confidence) : null,
    msg: item.reason || item.aiExplanation || 'Live signal update from the market engine.',
    time: formatTime(item.updatedAt || item.time),
    price: formatPrice(item.price),
    risk: item.riskLevel || 'Market',
    target: item.takeProfit ? formatPrice(item.takeProfit) : 'Pending',
  }
}

function fromWatchlist(stock, index = 0) {
  if (!stock?.symbol || !isNumber(numberOrNull(stock.price))) return null
  const change = numberOrNull(stock.change_percent ?? stock.change)
  const signal = stock.signal || (isNumber(change) ? (change >= 0.35 ? 'BUY' : change <= -0.35 ? 'SELL' : 'HOLD') : null)

  return {
    id: `quote-${stock.symbol}-${stock.updatedAt || index}`,
    type: signalType(signal, change),
    rawSymbol: stock.symbol,
    symbol: cleanSymbol(stock.symbol),
    confidence: numberOrNull(stock.score),
    msg: `${stock.name || cleanSymbol(stock.symbol)} live quote ${isNumber(change) ? `${change >= 0 ? '+' : ''}${change.toFixed(2)}%` : 'updated'} from the online market feed.`,
    time: formatTime(stock.updatedAt),
    price: formatPrice(stock.price),
    risk: stock.risk || 'Market',
    target: stock.recommendation || signal || 'Watch',
  }
}

function fromOpportunity(stock, index = 0) {
  if (!stock?.symbol) return null
  const change = numberOrNull(stock.change_percent ?? stock.change)
  return {
    id: `opportunity-${stock.symbol}-${stock.score || index}`,
    type: signalType(stock.recommendation || stock.signal, change),
    rawSymbol: stock.fullSymbol || stock.symbol,
    symbol: cleanSymbol(stock.symbol),
    confidence: isNumber(numberOrNull(stock.score)) ? Math.round(numberOrNull(stock.score)) : null,
    msg: stock.aiAnalysis || stock.ai_analysis || `${stock.symbol} ranked by the online opportunity scanner.`,
    time: formatTime(stock.updatedAt || stock.updated_at),
    price: formatPrice(stock.price),
    risk: stock.risk || stock.category || 'Opportunity',
    target: stock.recommendation || 'Analyze',
  }
}

export default function CentralSignalStream() {
  const { signalHistory, currentSignal } = useSignalStore()
  const { watchlist } = useMarketStore()
  const { trendingStocks } = useSentimentStore()
  const { spawnWindow } = useOSStore()

  const stream = useMemo(() => {
    const candidates = [
      fromCurrentSignal(currentSignal),
      ...signalHistory.slice(-8).reverse().map(fromHistory),
      ...trendingStocks.slice(0, 8).map(fromOpportunity),
      ...watchlist.slice(0, 8).map(fromWatchlist),
    ].filter(Boolean)

    const seen = new Set()
    return candidates.filter((item) => {
      const key = `${item.symbol}-${item.msg}`
      if (seen.has(key)) return false
      seen.add(key)
      return true
    }).slice(0, 20)
  }, [currentSignal, signalHistory, trendingStocks, watchlist])

  const handleSignalClick = (signal) => {
    const symbol = signal.rawSymbol || signal.symbol
    if (!symbol) return
    spawnWindow('chart', { symbol })
    spawnWindow('signals', { symbol })
  }

  const latestUpdate = watchlist.find((item) => item.updatedAt || item.updated_at)?.updatedAt || watchlist.find((item) => item.updatedAt || item.updated_at)?.updated_at

  return (
    <div className="central-signal-stream">
      <div className="stream-header">
        <div className="stream-title">
          <Activity className="text-neon-cyan animate-pulse" size={20} />
          <h2>LIVE NEURAL INTELLIGENCE STREAM</h2>
        </div>
        <div className="stream-stats">
          <span className="mono text-neon-green">{watchlist.length} LIVE SYMBOLS</span>
          <span className="mono text-neon-blue">UPDATED: {formatTime(latestUpdate)}</span>
        </div>
      </div>

      <div className="stream-feed">
        <AnimatePresence>
          {stream.length === 0 && (
            <motion.div
              key="empty"
              className="intel-block neutral"
              initial={{ opacity: 0, y: -12 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -12 }}
            >
              <div className="intel-left">
                <div className="intel-icon neutral"><Zap size={24} /></div>
                <div className="intel-meta">
                  <h3>MARKET DATA</h3>
                  <span className="mono">SYNCING</span>
                </div>
              </div>
              <div className="intel-main">
                <p>Connecting to online stock quotes, live signals, market news, and opportunity scans.</p>
              </div>
            </motion.div>
          )}

          {stream.map((item) => (
            <motion.div
              key={item.id}
              className={`intel-block ${item.type}`}
              initial={{ opacity: 0, y: -20, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ type: 'spring', stiffness: 300, damping: 25 }}
              onClick={() => handleSignalClick(item)}
            >
              <div className="intel-glow" />
              <div className="intel-left">
                <div className={`intel-icon ${item.type}`}>
                  {item.type === 'bullish' ? <ArrowUpRight size={24} /> :
                   item.type === 'bearish' ? <ArrowDownRight size={24} /> :
                   <Zap size={24} />}
                </div>
                <div className="intel-meta">
                  <h3>{item.symbol}</h3>
                  <span className="mono">{item.price}</span>
                </div>
              </div>

              <div className="intel-main">
                <p>{item.msg}</p>
                <div className="intel-tags">
                  <span className="intel-tag mono">
                    <Cpu size={12} /> AI CONFIDENCE: <strong className={item.confidence >= 90 ? 'text-neon-cyan' : 'text-neon-green'}>{item.confidence ?? '--'}%</strong>
                  </span>
                  <span className="intel-tag mono">
                    <ShieldAlert size={12} /> RISK: {item.risk}
                  </span>
                  <span className="intel-tag mono">
                    <Target size={12} /> TARGET: {item.target}
                  </span>
                </div>
              </div>

              <div className="intel-right">
                <span className="intel-time mono">{item.time}</span>
                <button className="intel-btn">ANALYZE</button>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  )
}
