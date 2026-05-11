import { useEffect, useMemo, useState, useCallback, useRef } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  AlertTriangle,
  Brain,
  ChevronDown,
  ChevronUp,
  Clock,
  Eye,
  EyeOff,
  Gauge,
  GripHorizontal,
  Layers,
  Minus,
  Pause,
  Pin,
  Play,
  Radar,
  Shield,
  Square,
  Target,
  Timer,
  TrendingDown,
  TrendingUp,
  Wallet,
  X,
  Zap,
} from 'lucide-react'
import { useLiveSignalStream } from './hooks/useLiveSignalStream'
import { apiRequest } from './services/api'
import { useSignalStore } from './store'
import { isNumber } from './components/LiveDataStates'

/* ─────────── Demo Signal for Preview ─────────── */
const DEMO_SIGNAL = {
  signal: 'BUY',
  confidence: 82,
  trend: 'BULLISH',
  trendStrength: 74,
  reasons: [
    'Bullish Engulfing detected by chart vision',
    'MACD histogram is positive, confirming bullish momentum',
    'RSI at 42.3 indicates oversold recovery zone',
    'Trend direction is UP with strong volume confirmation',
  ],
  riskLevel: 'MODERATE',
  stopLoss: 2438.50,
  takeProfit: 2612.80,
  entryPrice: 2528.15,
  support: [2438.50, 2395.20],
  resistance: [2612.80, 2680.00],
  breakoutAlert: 'Bullish breakout pressure',
  candlePatterns: ['Bullish Engulfing', 'Higher Low', 'Breakout Zone', 'RSI Recovery'],
  momentumStrength: 68,
  buyScore: 78,
  sellScore: 22,
  symbol: 'BTCUSDT',
  detectedSymbol: 'BTCUSDT',
  source: 'demo',
  updatedAt: new Date().toISOString(),
}

/* ─────────── Helpers ─────────── */
function signalColor(signal) {
  if (signal === 'BUY') return '#10b981'
  if (signal === 'SELL') return '#ef4444'
  if (signal === 'HOLD') return '#f59e0b'
  return '#00f0ff'
}

function riskColor(risk) {
  const r = String(risk).toUpperCase()
  if (r === 'LOW') return '#10b981'
  if (r === 'MODERATE' || r === 'MEDIUM') return '#f59e0b'
  if (r === 'HIGH') return '#ef4444'
  return '#66748a'
}

function riskLabel(risk) {
  const r = String(risk || '').toUpperCase()
  if (r === 'LOW') return 'LOW'
  if (r === 'MODERATE' || r === 'MEDIUM') return 'MEDIUM'
  if (r === 'HIGH') return 'HIGH'
  return '-'
}

function estimateTradeDuration(signal) {
  const confidence = signal.confidence || 50
  const momentum = signal.momentumStrength || 50
  const trend = String(signal.trendStrength || 50)
  const trendNum = parseFloat(trend) || 50

  if (confidence >= 85 && momentum >= 70) return { label: '30 Seconds', seconds: 30 }
  if (confidence >= 78 && trendNum >= 65) return { label: '1 Minute', seconds: 60 }
  if (confidence >= 65 && momentum >= 55) return { label: '2 Minutes', seconds: 120 }
  if (confidence >= 55) return { label: '5 Minutes', seconds: 300 }
  if (confidence >= 45) return { label: '15 Minutes', seconds: 900 }
  return { label: '30 Minutes', seconds: 1800 }
}

function estimateSafeAmount(confidence, riskLevel) {
  const r = String(riskLevel).toUpperCase()
  if (r === 'LOW' && confidence >= 80) return { percent: '3-5%', range: 'Rs 150 - Rs 250' }
  if (r === 'LOW') return { percent: '2-4%', range: 'Rs 100 - Rs 200' }
  if (r === 'MODERATE' || r === 'MEDIUM') return { percent: '1-2%', range: 'Rs 50 - Rs 100' }
  if (r === 'HIGH') return { percent: '0.5-1%', range: 'Rs 25 - Rs 50' }
  return { percent: '1-2%', range: 'Rs 50 - Rs 100' }
}

function signalStrength(signal) {
  const c = signal.confidence || 0
  if (c >= 85) return 'STRONG'
  if (c >= 70) return 'MODERATE'
  if (c >= 55) return 'WEAK'
  return 'NEUTRAL'
}

/* ─────────── SemiCircular Gauge ─────────── */
function SemiGauge({ value = 0, label, color = '#00f0ff', size = 80 }) {
  const clampedValue = Math.max(0, Math.min(100, value))
  const radius = (size - 10) / 2
  const circumference = Math.PI * radius
  const offset = circumference - (clampedValue / 100) * circumference
  const cx = size / 2
  const cy = size / 2 + 4

  return (
    <div className="ov-gauge">
      <svg width={size} height={size / 2 + 12} viewBox={`0 0 ${size} ${size / 2 + 12}`}>
        {/* Background arc */}
        <path
          d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`}
          fill="none"
          stroke="rgba(255,255,255,0.06)"
          strokeWidth="5"
          strokeLinecap="round"
        />
        {/* Glow filter */}
        <defs>
          <filter id={`glow-${label}`} x="-50%" y="-50%" width="200%" height="200%">
            <feGaussianBlur stdDeviation="3" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>
        {/* Active arc */}
        <path
          d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`}
          fill="none"
          stroke={color}
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          filter={`url(#glow-${label})`}
          style={{ transition: 'stroke-dashoffset 1.2s cubic-bezier(.4,0,.2,1)' }}
        />
        {/* Center value */}
        <text
          x={cx}
          y={cy - 6}
          textAnchor="middle"
          fill={color}
          fontSize="15"
          fontWeight="800"
          fontFamily="'JetBrains Mono', monospace"
          style={{ filter: `drop-shadow(0 0 6px ${color}55)` }}
        >
          {Math.round(clampedValue)}%
        </text>
      </svg>
      <p className="ov-gauge-label" style={{ color }}>{label}</p>
    </div>
  )
}

/* ─────────── Scanning Animation ─────────── */
function ScanPulse({ active }) {
  if (!active) return null
  return (
    <div className="ov-scan-pulse">
      <span className="ov-scan-ring" />
      <span className="ov-scan-ring delay-1" />
      <span className="ov-scan-ring delay-2" />
      <Radar size={12} className="ov-scan-icon" />
    </div>
  )
}

/* ─────────── Pattern Chip ─────────── */
function PatternChip({ name }) {
  return (
    <span className="ov-pattern-chip">
      <Layers size={9} />
      {name}
    </span>
  )
}

/* ─────────── Risk Badge ─────────── */
function RiskBadge({ risk }) {
  const color = riskColor(risk)
  const label = riskLabel(risk)
  return (
    <span className="ov-risk-badge" style={{ color, borderColor: `${color}44`, background: `${color}15` }}>
      <Shield size={9} />
      {label} RISK
    </span>
  )
}

/* ─────────── Idle Scanner Visual ─────────── */
function IdleScanner() {
  return (
    <div className="ov-idle-scanner">
      <div className="ov-idle-grid">
        {Array.from({ length: 12 }).map((_, i) => (
          <div key={i} className="ov-idle-bar" style={{ animationDelay: `${i * 0.12}s`, height: `${18 + Math.sin(i * 0.8) * 14}px` }} />
        ))}
      </div>
      <div className="ov-idle-text">
        <Radar size={14} className="ov-idle-radar" />
        <span>Scanning for active charts...</span>
      </div>
    </div>
  )
}

/* ─────────── Main Overlay App ─────────── */
export default function OverlayApp() {
  const [isReading, setIsReading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('READY')
  const [compact, setCompact] = useState(true)
  const [scanCount, setScanCount] = useState(0)
  const [useDemo, setUseDemo] = useState(false)
  const [clickThrough, setClickThrough] = useState(false)
  const scanInterval = useRef(null)
  const clickThroughTimer = useRef(null)

  const realSignal = useSignalStore((state) => state.currentSignal)
  const indicators = useSignalStore((state) => state.indicators)
  const streamStatus = useSignalStore((state) => state.streamStatus)

  // Use demo data when backend is offline and no real signal exists
  const hasRealSignal = Boolean(realSignal.signal) || isNumber(realSignal.confidence)
  const currentSignal = (!hasRealSignal && useDemo) ? DEMO_SIGNAL : realSignal
  const color = signalColor(currentSignal.signal)

  useLiveSignalStream('vision', isReading)

  useEffect(() => {
    document.body.classList.add('overlay-mode')
    return () => {
      document.body.classList.remove('overlay-mode')
      window.clearTimeout(clickThroughTimer.current)
      window.neuroTrade?.setClickThrough?.(false)
    }
  }, [])

  useEffect(() => {
    window.neuroTrade?.setOverlayCompact?.(compact)
  }, [compact])

  useEffect(() => {
    let disposed = false
    apiRequest('/api/v1/vision/status')
      .then((status) => {
        if (disposed) return
        setIsReading(Boolean(status.active))
        setMessage(status.active ? 'LIVE' : 'READY')
      })
      .catch(() => {
        if (!disposed) {
          setMessage('OFFLINE')
        }
      })

    const unsubscribe = window.neuroTrade?.onLiveReadingState?.((payload) => {
      setIsReading(Boolean(payload?.isReading))
      setMessage(payload?.isReading ? 'LIVE' : 'PAUSED')
      if (payload?.isReading) setUseDemo(false)
    })

    return () => {
      disposed = true
      unsubscribe?.()
    }
  }, [])

  // Scan counter
  useEffect(() => {
    if (isReading || useDemo) {
      scanInterval.current = setInterval(() => setScanCount((c) => c + 1), 1200)
    } else {
      clearInterval(scanInterval.current)
    }
    return () => clearInterval(scanInterval.current)
  }, [isReading, useDemo])

  const hasSignal = Boolean(currentSignal.signal) || isNumber(currentSignal.confidence)

  const tradeDuration = useMemo(() => estimateTradeDuration(currentSignal), [currentSignal])
  const betAnalysis = useMemo(
    () => estimateSafeAmount(currentSignal.confidence || 0, currentSignal.riskLevel),
    [currentSignal.confidence, currentSignal.riskLevel]
  )
  const strength = useMemo(() => signalStrength(currentSignal), [currentSignal])

  const buyConf = useMemo(() => {
    if (!hasSignal) return 0
    const bs = currentSignal.buyScore
    if (isNumber(bs)) return bs
    const raw = currentSignal.signal === 'BUY' ? (currentSignal.confidence || 50) : (100 - (currentSignal.confidence || 50))
    return Math.max(0, Math.min(100, raw))
  }, [currentSignal, hasSignal])

  const sellPressure = useMemo(() => {
    if (!hasSignal) return 0
    const ss = currentSignal.sellScore
    if (isNumber(ss)) return ss
    const raw = currentSignal.signal === 'SELL' ? (currentSignal.confidence || 50) : (100 - (currentSignal.confidence || 50))
    return Math.max(0, Math.min(100, raw))
  }, [currentSignal, hasSignal])

  const holdStrength = useMemo(() => {
    if (!hasSignal) return 0
    if (currentSignal.signal === 'HOLD') return currentSignal.confidence || 55
    return Math.max(0, 100 - (currentSignal.confidence || 50))
  }, [currentSignal, hasSignal])

  const detectedPair = useMemo(() => {
    if (currentSignal.detectedSymbol) return currentSignal.detectedSymbol
    if (currentSignal.symbol) return currentSignal.symbol
    return 'RELIANCE.NS'
  }, [currentSignal])

  const trendLabel = useMemo(() => {
    const t = currentSignal.trend
    if (t === 'BULLISH') return 'Bullish Momentum Detected'
    if (t === 'BEARISH') return 'Bearish Reversal Detected'
    return 'Analyzing Market Structure...'
  }, [currentSignal.trend])

  const patterns = useMemo(() => {
    return (currentSignal.candlePatterns || []).slice(0, 4)
  }, [currentSignal.candlePatterns])

  async function startReading() {
    setBusy(true)
    setMessage('ARMING')
    try {
      if (window.neuroTrade?.startLiveReading) {
        await window.neuroTrade.startLiveReading()
      } else {
        await apiRequest('/api/v1/vision/start', {
          method: 'POST',
          body: JSON.stringify({ mode: 'screen' }),
        })
      }
      setIsReading(true)
      setMessage('LIVE')
      setScanCount(0)
    } catch {
      setIsReading(false)
      setMessage('BACKEND OFFLINE')
    } finally {
      setBusy(false)
    }
  }

  async function stopReading() {
    setBusy(true)
    try {
      if (window.neuroTrade?.stopLiveReading) {
        await window.neuroTrade.stopLiveReading()
      } else {
        await apiRequest('/api/v1/vision/stop', { method: 'POST' })
      }
    } catch {
      /* UI can still stop */
    } finally {
      setIsReading(false)
      setMessage('PAUSED')
      setBusy(false)
    }
  }

  async function toggleClickThrough() {
    const nextValue = !clickThrough
    setClickThrough(nextValue)
    await window.neuroTrade?.setClickThrough?.(nextValue)
    window.clearTimeout(clickThroughTimer.current)
    if (nextValue) {
      clickThroughTimer.current = window.setTimeout(() => {
        setClickThrough(false)
        window.neuroTrade?.setClickThrough?.(false)
      }, 8000)
    }
  }

  return (
    <div className="ov-root">
      <motion.section
        initial={{ opacity: 0, scale: 0.94, y: 16 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
        className="ov-panel"
      >
        {/* ═══ HEADER ═══ */}
        <header className="ov-header overlay-drag">
          <div className="ov-header-left">
            <div className="ov-brand-icon">
              <Brain size={14} />
              <ScanPulse active={isReading} />
            </div>
            <div className="ov-brand-text">
              <span className="ov-brand-title">
                GHOST VISION AI
                {useDemo && <span className="ov-demo-badge">PREVIEW</span>}
              </span>
              <div className="ov-status-row">
                <span className={`ov-status-dot ${isReading ? 'active' : 'idle'}`} />
                <span className="ov-status-text">
                  {isReading ? 'AI VISION ACTIVE' : message} / {streamStatus.toUpperCase()}
                </span>
              </div>
            </div>
          </div>
          <div className="ov-header-right overlay-no-drag">
            <button
              className={`ov-ctrl-btn ${isReading ? 'active' : ''}`}
              title="Start AI Vision"
              disabled={busy || isReading}
              onClick={startReading}
            >
              <Play size={12} />
            </button>
            <button
              className="ov-ctrl-btn"
              title="Pause AI Vision"
              disabled={busy || !isReading}
              onClick={stopReading}
            >
              <Pause size={12} />
            </button>
            <button
              className="ov-ctrl-btn"
              title={compact ? 'Expand' : 'Compact'}
              onClick={() => setCompact(!compact)}
            >
              {compact ? <ChevronDown size={12} /> : <ChevronUp size={12} />}
            </button>
            <button
              className="ov-ctrl-btn"
              title="Always on top"
              onClick={() => window.neuroTrade?.toggleAlwaysOnTop?.()}
            >
              <Pin size={12} />
            </button>
            <button
              className={`ov-ctrl-btn ${clickThrough ? 'active' : ''}`}
              title="Click-through for 8 seconds"
              onClick={toggleClickThrough}
            >
              <EyeOff size={12} />
            </button>
            <button
              className="ov-ctrl-btn"
              title="Minimize"
              onClick={() => window.neuroTrade?.minimize?.()}
            >
              <Minus size={12} />
            </button>
            <button
              className="ov-ctrl-btn danger"
              title="Close"
              onClick={() => window.neuroTrade?.close?.()}
            >
              <X size={12} />
            </button>
          </div>
        </header>

        {/* ═══ DRAG INDICATOR ═══ */}
        <div className="ov-drag-indicator overlay-drag">
          <GripHorizontal size={14} />
        </div>

        {/* ═══ BODY ═══ */}
        <AnimatePresence mode="wait">
          {!compact && (
            <motion.div
              key="body"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.35, ease: [0.4, 0, 0.2, 1] }}
              className="ov-body"
            >
              {/* ─── DETECTED PAIR ─── */}
              <div className="ov-pair-section">
                <div className="ov-pair-info">
                  <span className="ov-pair-name">{detectedPair.replace('.NS', '').replace('.BO', '')}</span>
                  <span className="ov-pair-trend" style={{ color }}>
                    {hasSignal ? trendLabel : 'Waiting for screen data...'}
                  </span>
                </div>
                {hasSignal && <RiskBadge risk={currentSignal.riskLevel} />}
              </div>

              {/* ─── IDLE SCANNER ─── */}
              {!hasSignal && <IdleScanner />}

              {/* ─── AI SIGNAL BANNER ─── */}
              {hasSignal && (
                <motion.div
                  className="ov-signal-banner"
                  style={{
                    background: `linear-gradient(135deg, ${color}18, ${color}08)`,
                    borderColor: `${color}55`,
                    boxShadow: `0 0 32px ${color}18, inset 0 1px 0 ${color}22`,
                  }}
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                >
                  <div className="ov-signal-left">
                    <div className="ov-signal-icon" style={{ color }}>
                      {currentSignal.signal === 'BUY' ? (
                        <TrendingUp size={22} />
                      ) : currentSignal.signal === 'SELL' ? (
                        <TrendingDown size={22} />
                      ) : (
                        <Minus size={22} />
                      )}
                    </div>
                    <div>
                      <div className="ov-signal-label">AI SIGNAL</div>
                      <div className="ov-signal-value" style={{ color }}>
                        {strength} {currentSignal.signal}
                      </div>
                    </div>
                  </div>
                  {isNumber(currentSignal.confidence) && (
                    <div className="ov-signal-confidence">
                      <span className="ov-conf-number" style={{ color }}>
                        {currentSignal.confidence}%
                      </span>
                      <span className="ov-conf-label">CONFIDENCE</span>
                    </div>
                  )}
                </motion.div>
              )}

              {/* ─── SEMI-CIRCULAR GAUGES ─── */}
              {hasSignal && (
                <div className="ov-gauges-row">
                  <SemiGauge value={buyConf} label="BUY" color="#10b981" size={78} />
                  <SemiGauge value={sellPressure} label="SELL" color="#ef4444" size={78} />
                  <SemiGauge value={holdStrength} label="HOLD" color="#f59e0b" size={78} />
                </div>
              )}

              {/* ─── TRADE TIMING + BET ANALYSIS ─── */}
              {hasSignal && (
                <div className="ov-metrics-row">
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon">
                      <Timer size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">TRADE DURATION</span>
                      <span className="ov-metric-value">{tradeDuration.label}</span>
                      {currentSignal.detectedTimeframe && <span className="ov-metric-sub">TF {currentSignal.detectedTimeframe}</span>}
                    </div>
                  </div>
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon wallet">
                      <Wallet size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">SAFE ENTRY</span>
                      <span className="ov-metric-value">{betAnalysis.percent} of wallet</span>
                      <span className="ov-metric-sub">
                        {currentSignal.detectedAmount ? `Seen ${currentSignal.detectedAmount} / ` : ''}{betAnalysis.range}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {/* ─── TECHNICAL METRICS ─── */}
              {hasSignal && (
                <div className="ov-tech-grid">
                  <TechMetric
                    icon={Gauge}
                    label="Momentum"
                    value={isNumber(currentSignal.momentumStrength) ? `${currentSignal.momentumStrength}%` : '-'}
                    color="#00f0ff"
                  />
                  <TechMetric
                    icon={AlertTriangle}
                    label="Breakout"
                    value={currentSignal.breakoutAlert?.split(' ').slice(0, 2).join(' ') || '-'}
                    color="#f59e0b"
                  />
                  <TechMetric
                    icon={Shield}
                    label="Support"
                    value={
                      (currentSignal.support?.[0] || currentSignal.stopLoss)
                        ? `Rs ${Number(currentSignal.support?.[0] || currentSignal.stopLoss).toFixed(1)}`
                        : '-'
                    }
                    color="#10b981"
                  />
                  <TechMetric
                    icon={Target}
                    label="Resistance"
                    value={
                      (currentSignal.resistance?.[0] || currentSignal.takeProfit)
                        ? `Rs ${Number(currentSignal.resistance?.[0] || currentSignal.takeProfit).toFixed(1)}`
                        : '-'
                    }
                    color="#ec4899"
                  />
                </div>
              )}

              {/* ─── PATTERN DETECTION ─── */}
              {patterns.length > 0 && (
                <div className="ov-patterns-section">
                  <div className="ov-section-label">
                    <Eye size={10} />
                    DETECTED PATTERNS
                  </div>
                  <div className="ov-patterns-list">
                    {patterns.map((p) => (
                      <PatternChip key={p} name={p} />
                    ))}
                  </div>
                </div>
              )}

              {/* ─── AI REASONING ─── */}
              <div className="ov-reasoning-section">
                <div className="ov-section-label">
                  <Zap size={10} />
                  AI REASONING
                </div>
                <div className="ov-reasoning-list">
                  {(currentSignal.reasons || []).slice(0, 4).map((reason) => (
                    <div key={reason} className="ov-reason-item">
                      <Zap size={9} className="ov-reason-icon" />
                      <span>{reason}</span>
                    </div>
                  ))}
                  {(!currentSignal.reasons || currentSignal.reasons.length === 0) && (
                    <p className="ov-reason-empty">
                      Live reasoning appears when the stream publishes a signal frame.
                    </p>
                  )}
                </div>
              </div>

              {/* ─── SCAN COUNTER ─── */}
              {isReading && (
                <div className="ov-scan-info">
                  <Radar size={10} />
                  <span>{scanCount} frames scanned</span>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* ═══ ACTION BUTTON ═══ */}
        <div className="ov-action-section overlay-no-drag">
          <button
            className={`ov-action-btn ${isReading ? 'active' : ''}`}
            disabled={busy}
            onClick={isReading ? stopReading : startReading}
          >
            <span className="ov-action-icon">
              {isReading ? <Pause size={13} /> : <Play size={13} />}
            </span>
            {isReading ? 'PAUSE AI VISION' : 'START AI VISION'}
            {isReading && <span className="ov-action-live-dot" />}
          </button>
        </div>
      </motion.section>
    </div>
  )
}

/* ─────────── Tech Metric ─────────── */
function TechMetric({ icon: Icon, label, value, color }) {
  return (
    <div className="ov-tech-metric">
      <div className="ov-tech-metric-header">
        <Icon size={10} style={{ color }} />
        <span>{label}</span>
      </div>
      <p className="ov-tech-metric-value">{value}</p>
    </div>
  )
}
