import { useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { ArrowUpRight, ArrowDownRight, Activity, Cpu, ShieldAlert, Zap, Target } from 'lucide-react'
import { useSignalStore, useOSStore } from '../../store'

function isNumber(value) {
  return typeof value === 'number' && Number.isFinite(value)
}

function formatPrice(value) {
  if (!isNumber(value)) return 'SCREEN'
  return Math.abs(value) >= 1000 ? value.toLocaleString(undefined, { maximumFractionDigits: 2 }) : value.toFixed(4)
}

function formatTime(value) {
  if (!value) return 'Live'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return value
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

function signalType(signal) {
  const value = String(signal || '').toUpperCase()
  if (value === 'BUY') return 'bullish'
  if (value === 'SELL') return 'bearish'
  return 'neutral'
}

function streamItemFromSignal(signal, index = 0) {
  const symbol = signal.detectedSymbol || signal.symbol || null
  const type = signalType(signal.signal)
  const confidence = isNumber(signal.confidence) ? Math.round(signal.confidence) : null
  const candleText = isNumber(signal.candleCount) ? `${signal.candleCount} candles detected` : 'Visible chart scan'
  const reason = signal.reasons?.[0] || signal.aiExplanation || candleText

  return {
    id: `${signal.updatedAt || signal.lastProcessedFrameTimestamp || index}-${symbol || 'screen'}`,
    type,
    symbol: symbol || 'ACTIVE SCREEN',
    confidence,
    msg: reason,
    time: formatTime(signal.updatedAt || signal.lastProcessedFrameTimestamp),
    price: formatPrice(signal.entryPrice),
    risk: signal.riskLevel || 'Pending',
    target: isNumber(signal.takeProfit) ? formatPrice(signal.takeProfit) : 'Pending',
  }
}

export default function CentralSignalStream() {
  const { signalHistory, currentSignal } = useSignalStore()
  const { spawnWindow } = useOSStore()

  const stream = useMemo(() => {
    const hasCurrentFrame = currentSignal?.source !== 'initializing' && (
      currentSignal?.signal ||
      isNumber(currentSignal?.confidence) ||
      currentSignal?.chartDetected ||
      currentSignal?.lastProcessedFrameTimestamp
    )
    const current = hasCurrentFrame ? [streamItemFromSignal(currentSignal)] : []
    const history = signalHistory
      .slice(-12)
      .reverse()
      .map((item, index) => streamItemFromSignal({
        ...item,
        updatedAt: item.updatedAt || item.time,
        detectedSymbol: item.detectedSymbol,
      }, index + 1))

    const seen = new Set()
    return [...current, ...history].filter((item) => {
      if (seen.has(item.id)) return false
      seen.add(item.id)
      return true
    }).slice(0, 20)
  }, [currentSignal, signalHistory])

  const handleSignalClick = (signal) => {
    if (!signal.symbol || signal.symbol === 'ACTIVE SCREEN') return
    spawnWindow('chart', { symbol: signal.symbol })
    spawnWindow('signals', { symbol: signal.symbol })
  }

  const fps = isNumber(currentSignal.captureFps) ? `${currentSignal.captureFps.toFixed(1)} FPS` : 'WAITING'
  const scanned = isNumber(currentSignal.candleCount) ? `${currentSignal.candleCount} CANDLES` : 'NO FRAME'

  return (
    <div className="central-signal-stream">
      <div className="stream-header">
        <div className="stream-title">
          <Activity className="text-neon-cyan animate-pulse" size={20} />
          <h2>LIVE NEURAL INTELLIGENCE STREAM</h2>
        </div>
        <div className="stream-stats">
          <span className="mono text-neon-green">{scanned}</span>
          <span className="mono text-neon-blue">CAPTURE: {fps}</span>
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
                  <h3>ACTIVE SCREEN</h3>
                  <span className="mono">WAITING</span>
                </div>
              </div>
              <div className="intel-main">
                <p>Live events appear after the screen reader publishes a real chart frame.</p>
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
