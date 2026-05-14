import { Profiler, useEffect, useMemo, useState, useRef, memo, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  AlertTriangle,
  Activity,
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
  Target,
  Timer,
  TrendingDown,
  TrendingUp,
  X,
  Zap,
  Wifi,
} from 'lucide-react'
import { useLiveSignalStream } from './hooks/useLiveSignalStream'
import { apiRequest } from './services/api'
import { useSignalStore } from './store'
import { usePerformanceStore, usePerfConfig, usePerfMode, usePerfStats } from './store/performanceStore'
import { isNumber } from './components/LiveDataStates'

/* â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ Helpers â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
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

function signalStrength(signal) {
  const c = signal.confidence || 0
  if (c >= 85) return 'STRONG'
  if (c >= 70) return 'MODERATE'
  if (c >= 55) return 'WEAK'
  return 'NEUTRAL'
}

function formatTimestamp(value) {
  if (!value) return '-'
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return '-'
  return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
}

function formatNumber(value, digits = 1) {
  return isNumber(value) ? value.toFixed(digits) : '-'
}

function formatLevel(value) {
  if (!isNumber(value)) return '-'
  if (Math.abs(value) >= 1000) return value.toLocaleString(undefined, { maximumFractionDigits: 2 })
  return value.toFixed(value < 10 ? 4 : 2)
}

function compactTitle(value) {
  if (!value) return 'No trading window'
  return String(value).replace(/\s+/g, ' ').trim()
}

function backendRuntimePayload(config) {
  const profile = config.backendProfile || 'balanced'
  const lowLatency = Boolean(config.lowLatencyMode)
  return {
    performance_mode: profile,
    adaptive_frame_skip: true,
    idle_mode_enabled: true,
    stream_interval_seconds: Math.min(1.2, Math.max(0.2, (config.overlayRefreshMs || 300) / 1000)),
    ocr_interval_frames: lowLatency ? 5 : profile === 'intelligence' ? 2 : 3,
    yolo_interval_frames: lowLatency ? 6 : profile === 'intelligence' ? 3 : 4,
    max_processing_latency_ms: lowLatency ? 240 : 320,
    inference_timeout_seconds: lowLatency ? 5 : 8,
  }
}

/* â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ SemiCircular Gauge â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
const SemiGauge = memo(function SemiGauge({ value = 0, label, color = '#00f0ff', size = 80 }) {
  const clampedValue = Math.max(0, Math.min(100, value))
  const radius = (size - 10) / 2
  const circumference = Math.PI * radius
  const offset = circumference - (clampedValue / 100) * circumference
  const cx = size / 2
  const cy = size / 2 + 4

  return (
    <div className="ov-gauge">
      <svg width={size} height={size / 2 + 12} viewBox={`0 0 ${size} ${size / 2 + 12}`}>
        <path
          d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`}
          fill="none"
          stroke="rgba(255,255,255,0.06)"
          strokeWidth="5"
          strokeLinecap="round"
        />
        <path
          d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`}
          fill="none"
          stroke={color}
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 1.2s cubic-bezier(.4,0,.2,1)' }}
        />
        <text
          x={cx}
          y={cy - 6}
          textAnchor="middle"
          fill={color}
          fontSize="15"
          fontWeight="800"
          fontFamily="'JetBrains Mono', monospace"
        >
          {Math.round(clampedValue)}%
        </text>
      </svg>
      <p className="ov-gauge-label" style={{ color }}>{label}</p>
    </div>
  )
})

/* â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ Scanning Animation â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
const ScanPulse = memo(function ScanPulse({ active }) {
  if (!active) return null
  return (
    <div className="ov-scan-pulse">
      <span className="ov-scan-ring" />
      <Radar size={12} className="ov-scan-icon" />
    </div>
  )
})

/* â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ Pattern Chip â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
const PatternChip = memo(function PatternChip({ name }) {
  return (
    <span className="ov-pattern-chip">
      <Layers size={9} />
      {name}
    </span>
  )
})

/* â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ Risk Badge â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
const RiskBadge = memo(function RiskBadge({ risk }) {
  const color = riskColor(risk)
  const label = riskLabel(risk)
  return (
    <span className="ov-risk-badge" style={{ color, borderColor: `${color}44`, background: `${color}15` }}>
      <Shield size={9} />
      {label} RISK
    </span>
  )
})

/* â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ Idle Scanner Visual â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
const IdleScanner = memo(function IdleScanner() {
  return (
    <div className="ov-idle-scanner">
      <div className="ov-idle-text">
        <Radar size={14} className="ov-idle-radar" />
        <span>Scanning for active charts...</span>
      </div>
    </div>
  )
})

/* â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ Main Overlay App â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€â”€ */
function useOverlayRenderFps(enabled) {
  const [fps, setFps] = useState(null)

  useEffect(() => {
    if (!enabled) return undefined
    let frame = null
    let last = performance.now()
    let frames = 0
    let disposed = false

    const tick = (now) => {
      frames += 1
      if (now - last >= 1000) {
        setFps(Math.round((frames * 1000) / (now - last)))
        frames = 0
        last = now
      }
      if (!disposed) frame = window.requestAnimationFrame(tick)
    }

    frame = window.requestAnimationFrame(tick)
    return () => {
      disposed = true
      if (frame) window.cancelAnimationFrame(frame)
    }
  }, [enabled])

  return fps
}

function SourceDebug({ signal, streamStatus, renderFps, showFullDebug }) {
  const title = compactTitle(signal.capturedWindowTitle || signal.activeWindowTitle)
  const monitor = signal.monitorSource || '-'
  const fps = isNumber(signal.captureFps) ? `${signal.captureFps.toFixed(1)} FPS` : '-'
  const processedAt = formatTimestamp(signal.lastProcessedFrameTimestamp || signal.updatedAt)
  const region = signal.chartArea
    ? `${Math.round(signal.chartArea.width || 0)}x${Math.round(signal.chartArea.height || 0)}`
    : '-'
  const latency = isNumber(signal.inferenceLatencyMs)
    ? `${signal.inferenceLatencyMs.toFixed(0)} ms`
    : isNumber(signal.processingLatencyMs)
      ? `${signal.processingLatencyMs.toFixed(0)} ms`
      : '-'
  const wsLatency = isNumber(signal.websocketLatencyMs) ? `${signal.websocketLatencyMs.toFixed(0)} ms` : '-'
  const ocr = isNumber(signal.ocrConfidence) ? `${signal.ocrConfidence.toFixed(0)}% OCR` : 'OCR -'
  const processed = isNumber(signal.processedFrameCount) ? signal.processedFrameCount : '-'
  const adaptive = isNumber(signal.adaptiveIntervalMs) ? `${signal.adaptiveIntervalMs.toFixed(0)} ms` : '-'
  const reliability = isNumber(signal.reliability) ? `${signal.reliability.toFixed(0)}% REL` : 'REL -'
  const risk = isNumber(signal.riskScore) ? `${signal.riskScore.toFixed(0)} RISK` : 'RISK -'
  const regime = signal.marketRegime?.type ? String(signal.marketRegime.type).replace(/_/g, ' ').toUpperCase() : 'REGIME -'
  const alignment = signal.timeframeAlignment?.score
    ? `${signal.timeframeAlignment.score.toFixed(0)}% ALIGN`
    : 'ALIGN -'
  const strategy = signal.strategyName || 'Strategy -'
  const persistence = signal.signalPersistence?.persistence_frames ?? '-'
  const winRate = isNumber(signal.learning?.win_rate) ? `${signal.learning.win_rate.toFixed(0)}% WR` : 'WR -'
  const totalSignals = signal.learning?.total_signals ?? 0
  const tier = signal.qualityTier?.tier || 'Tier -'
  const consensus = isNumber(signal.consensus?.score) ? `${signal.consensus.score.toFixed(0)} CONS` : 'CONS -'
  const lifecycle = signal.tradeLifecycle?.stage ? String(signal.tradeLifecycle.stage).replace(/_/g, ' ').toUpperCase() : 'STAGE -'
  const execution = isNumber(signal.executionQuality?.score) ? `${signal.executionQuality.score.toFixed(0)} EXEC` : 'EXEC -'
  const alert = signal.alertPriority?.priority ? String(signal.alertPriority.priority).replace(/_/g, ' ').toUpperCase() : 'ALERT -'
  const marketState = signal.institutionalMarketState?.state
    ? String(signal.institutionalMarketState.state).replace(/_/g, ' ').toUpperCase()
    : 'MARKET -'
  const plan = signal.strategicPlan?.recommended_stance
    ? String(signal.strategicPlan.recommended_stance).replace(/_/g, ' ').toUpperCase()
    : 'PLAN -'
  const cognitive = signal.cognitiveDiagnostics?.cognitive_state
    ? String(signal.cognitiveDiagnostics.cognitive_state).replace(/_/g, ' ').toUpperCase()
    : 'COGNITION -'
  const uncertainty = signal.uncertaintyIntelligence?.level
    ? String(signal.uncertaintyIntelligence.level).toUpperCase()
    : 'UNCERT -'
  const future = signal.futureStateSimulation?.dominant_path?.world
    ? String(signal.futureStateSimulation.dominant_path.world).replace(/_/g, ' ').toUpperCase()
    : 'FUTURE -'
  const instability = isNumber(signal.strategicInstability?.strategic_instability)
    ? `${signal.strategicInstability.strategic_instability.toFixed(0)} INSTAB`
    : 'INSTAB -'
  const evolution = signal.selfEvolutionDiagnostics?.cognitive_evolution_state
    ? String(signal.selfEvolutionDiagnostics.cognitive_evolution_state).replace(/_/g, ' ').toUpperCase()
    : 'EVOLVE -'
  const governance = signal.intelligenceGovernance?.governance_state
    ? String(signal.intelligenceGovernance.governance_state).toUpperCase()
    : 'GOV -'
  const ecosystem = signal.collectiveDiagnostics?.ecosystem_consensus
    ? String(signal.collectiveDiagnostics.ecosystem_consensus).toUpperCase()
    : 'ECO -'
  const federated = signal.federatedLearning?.state
    ? String(signal.federatedLearning.state).replace(/_/g, ' ').toUpperCase()
    : 'FED -'
  const civilization = signal.civilizationDiagnostics?.dominant_civilization
    ? String(signal.civilizationDiagnostics.dominant_civilization).replace(/_/g, ' ').toUpperCase()
    : 'CIV -'
  const doctrine = signal.civilizationDiagnostics?.doctrine_stability
    ? String(signal.civilizationDiagnostics.doctrine_stability).toUpperCase()
    : 'DOCTRINE -'
  const synthetic = signal.syntheticRealityDiagnostics?.macro_cycle
    ? String(signal.syntheticRealityDiagnostics.macro_cycle).replace(/_/g, ' ').toUpperCase()
    : 'SYNTH -'
  const collapse = isNumber(signal.syntheticRealityDiagnostics?.collapse_risk)
    ? `${signal.syntheticRealityDiagnostics.collapse_risk.toFixed(0)} COLLAPSE`
    : 'COLLAPSE -'
  const universe = signal.multiverseDiagnostics?.dominant_universe
    ? String(signal.multiverseDiagnostics.dominant_universe).replace(/_/g, ' ').toUpperCase()
    : 'UNIVERSE -'
  const entropy = isNumber(signal.multiverseDiagnostics?.multiverse_entropy)
    ? `${signal.multiverseDiagnostics.multiverse_entropy.toFixed(0)} ENTROPY`
    : 'ENTROPY -'
  const ontology = signal.ontologicalDiagnostics?.dominant_ontology
    ? String(signal.ontologicalDiagnostics.dominant_ontology).replace(/_/g, ' ').toUpperCase()
    : 'ONTO -'
  const coherence = isNumber(signal.ontologicalDiagnostics?.reality_coherence)
    ? `${signal.ontologicalDiagnostics.reality_coherence.toFixed(0)} COHER`
    : 'COHER -'

  return (
    <div className="ov-source-debug">
      <div className="ov-source-title" title={title}>
        <Eye size={10} />
        <span>{title}</span>
      </div>
      <div className="ov-source-grid">
        <span><Radar size={9} /> {monitor}</span>
        <span><Gauge size={9} /> {fps}</span>
        <span><Clock size={9} /> {processedAt}</span>
        <span><Target size={9} /> ROI {region}</span>
      </div>
      <div className="ov-diagnostics-grid">
        <span><Zap size={9} /> AI {latency}</span>
        <span><Wifi size={9} /> WS {wsLatency}</span>
        <span><Eye size={9} /> {processed} frames</span>
        <span><Gauge size={9} /> UI {renderFps || '-'} FPS</span>
        <span><Target size={9} /> {ocr}</span>
        <span><Clock size={9} /> {adaptive}</span>
        <span><Shield size={9} /> {reliability}</span>
        <span><AlertTriangle size={9} /> {risk}</span>
      </div>
      <div className="ov-pipeline-row">
        <span className={streamStatus === 'connected' ? 'ok' : 'warn'}>{streamStatus.toUpperCase()}</span>
        <span>{signal.roiReused ? 'ROI TRACK' : 'ROI SCAN'}</span>
        <span>{signal.yoloSkipped ? 'YOLO SKIP' : `YOLO ${signal.yoloDevice || '-'}`}</span>
      </div>
      {showFullDebug && (
        <div className="ov-context-row">
          <span>{regime}</span>
          <span>{alignment}</span>
          <span>{strategy}</span>
          <span>{persistence} PERSIST</span>
          <span>{winRate}</span>
          <span>{totalSignals} LEARNED</span>
          <span>{tier}</span>
          <span>{consensus}</span>
          <span>{lifecycle}</span>
          <span>{execution}</span>
          <span>{alert}</span>
          <span>{marketState}</span>
          <span>{plan}</span>
          <span>{cognitive}</span>
          <span>{uncertainty}</span>
          <span>{future}</span>
          <span>{instability}</span>
          <span>{evolution}</span>
          <span>{governance}</span>
          <span>{ecosystem}</span>
          <span>{federated}</span>
          <span>{civilization}</span>
          <span>{doctrine}</span>
          <span>{synthetic}</span>
          <span>{collapse}</span>
          <span>{universe}</span>
          <span>{entropy}</span>
          <span>{ontology}</span>
          <span>{coherence}</span>
        </div>
      )}
    </div>
  )
}

const ProfilerOverlay = memo(function ProfilerOverlay({ stats, mode }) {
  const dropped = Math.max(stats.droppedFrames || 0, stats.backendDroppedFrames || 0)
  const inference = isNumber(stats.inferenceLatencyMs)
    ? stats.inferenceLatencyMs
    : stats.processingLatencyMs
  return (
    <div className="ov-profiler">
      <div className="ov-profiler-row">
        <span>FPS <strong>{stats.fps ?? '-'}</strong></span>
        <span>Render <strong>{formatNumber(stats.renderTimeMs, 1)} ms</strong></span>
        <span>AI <strong>{formatNumber(inference, 0)} ms</strong></span>
      </div>
      <div className="ov-profiler-row">
        <span>WS <strong>{formatNumber(stats.websocketLatencyMs, 0)} ms</strong></span>
        <span>Drop <strong>{dropped}</strong></span>
        <span>Mem <strong>{stats.rendererMemoryMB ?? stats.memoryMB ?? '-'} MB</strong></span>
      </div>
      <div className="ov-profiler-row muted">
        <span>{String(mode).toUpperCase()}</span>
        <span>Skip <strong>{stats.skippedFrames || 0}</strong></span>
        <span>{stats.idleMode ? 'IDLE' : `Q ${stats.wsQueueDepth || 0}`}</span>
      </div>
    </div>
  )
})

const UltraReadout = memo(function UltraReadout({
  signal,
  detectedPair,
  hasSignal,
  color,
  buyConf,
  sellPressure,
  holdStrength,
}) {
  const action = signal.signal || 'HOLD'
  const confidence = isNumber(signal.confidence) ? signal.confidence : 0
  const risk = riskLabel(signal.riskLevel)
  const gaugeValue = Math.max(buyConf, sellPressure, holdStrength, confidence)

  return (
    <div className="ov-ultra-card">
      <div className="ov-ultra-main">
        <div>
          <span className="ov-ultra-symbol">
            {detectedPair ? detectedPair.replace('.NS', '').replace('.BO', '') : 'NO CHART'}
          </span>
          <span className="ov-ultra-risk" style={{ color: riskColor(signal.riskLevel) }}>
            {risk} RISK
          </span>
        </div>
        <div className="ov-ultra-signal" style={{ color }}>
          {hasSignal ? action : 'WAIT'}
        </div>
      </div>
      <div className="ov-ultra-bottom">
        <SemiGauge value={gaugeValue} label="CONF" color={color} size={62} />
        <div className="ov-ultra-confidence">
          <strong>{isNumber(signal.confidence) ? `${Math.round(signal.confidence)}%` : '-'}</strong>
          <span>{signal.frameSkipReason ? String(signal.frameSkipReason).replace(/_/g, ' ') : 'live'}</span>
        </div>
      </div>
    </div>
  )
})

export default function OverlayApp() {
  const [isReading, setIsReading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('READY')
  const [compact, setCompact] = useState(true)
  const perfConfig = usePerfConfig()
  const perfMode = usePerfMode()
  const perfStats = usePerfStats()
  const setPerfMode = usePerformanceStore((state) => state.setMode)
  const startPerfMonitoring = usePerformanceStore((state) => state.startMonitoring)
  const stopPerfMonitoring = usePerformanceStore((state) => state.stopMonitoring)
  const recordRender = usePerformanceStore((state) => state.recordRender)
  const setNativeDragging = usePerformanceStore((state) => state.setDragging)
  const setStartupPhase = usePerformanceStore((state) => state.setStartupPhase)
  const recordRuntimeRecovery = usePerformanceStore((state) => state.recordRuntimeRecovery)
  const debug = perfConfig.showDiagnostics
  const ultraOverlay = perfConfig.ultraOverlay
  const [scanCount, setScanCount] = useState(0)
  const [clickThrough, setClickThrough] = useState(false)
  const scanInterval = useRef(null)
  const clickThroughTimer = useRef(null)

  const realSignal = useSignalStore((state) => state.currentSignal)
  const streamStatus = useSignalStore((state) => state.streamStatus)
  const resetSignal = useSignalStore((state) => state.resetSignal)
  const renderFps = useOverlayRenderFps(isReading)

  const currentSignal = realSignal
  const color = signalColor(currentSignal.signal)
  const handleRenderProfile = useCallback((_id, _phase, actualDuration, baseDuration) => {
    if (usePerformanceStore.getState().dragging) return
    recordRender({ actualDuration, baseDuration })
  }, [recordRender])

  useLiveSignalStream('vision', isReading)

  useEffect(() => {
    document.body.classList.add('overlay-mode')
    setStartupPhase('overlay')
    startPerfMonitoring()
    resetSignal?.()
    const startupFallback = window.setTimeout(() => setStartupPhase('ready'), 2400)
    return () => {
      document.body.classList.remove('overlay-mode')
      window.clearTimeout(startupFallback)
      window.clearTimeout(clickThroughTimer.current)
      window.neuroTrade?.setClickThrough?.(false)
      stopPerfMonitoring()
    }
  }, [resetSignal, setStartupPhase, startPerfMonitoring, stopPerfMonitoring])

  useEffect(() => {
    const onDrag = (payload) => setNativeDragging(Boolean(payload?.active))
    const onPhase = (payload) => {
      if (payload?.phase) setStartupPhase(payload.phase)
    }
    const onRecovery = (payload) => {
      if (payload?.reason) recordRuntimeRecovery(payload.reason, payload.tier || 1)
    }

    const dragHandler = (event) => onDrag(event.detail)
    const phaseHandler = (event) => onPhase(event.detail)
    const recoveryHandler = (event) => onRecovery(event.detail)

    window.addEventListener('neurotrade:native-drag-state', dragHandler)
    window.addEventListener('neurotrade:startup-phase', phaseHandler)
    window.addEventListener('neurotrade:runtime-recovery', recoveryHandler)

    return () => {
      window.removeEventListener('neurotrade:native-drag-state', dragHandler)
      window.removeEventListener('neurotrade:startup-phase', phaseHandler)
      window.removeEventListener('neurotrade:runtime-recovery', recoveryHandler)
    }
  }, [recordRuntimeRecovery, setNativeDragging, setStartupPhase])

  useEffect(() => {
    window.neuroTrade?.setOverlayCompact?.(compact)
  }, [compact])

  useEffect(() => {
    let disposed = false
    setStartupPhase('backend')
    apiRequest('/api/v1/vision/status')
      .then((status) => {
        if (disposed) return
        setIsReading(Boolean(status.active))
        setMessage(status.active ? 'LIVE' : 'READY')
        setStartupPhase('ready')
      })
      .catch(() => {
        if (!disposed) {
          setMessage('OFFLINE')
          setStartupPhase('ready')
        }
      })

    const unsubscribe = window.neuroTrade?.onLiveReadingState?.((payload) => {
      setIsReading(Boolean(payload?.isReading))
      setMessage(payload?.isReading ? 'LIVE' : 'PAUSED')
    })

    return () => {
      disposed = true
      unsubscribe?.()
    }
  }, [setStartupPhase])

  useEffect(() => {
    if (!isReading) return
    apiRequest('/api/v1/vision/config', {
      method: 'POST',
      body: JSON.stringify(backendRuntimePayload(perfConfig)),
    }).catch(() => {})
  }, [isReading, perfConfig.backendProfile, perfConfig.lowLatencyMode, perfConfig.overlayRefreshMs])

  // Scan counter (throttled based on perf mode)
  useEffect(() => {
    if (isReading && perfConfig.scanCounterIntervalMs > 0) {
      scanInterval.current = setInterval(() => setScanCount((c) => c + 1), perfConfig.scanCounterIntervalMs)
    } else {
      clearInterval(scanInterval.current)
    }
    return () => clearInterval(scanInterval.current)
  }, [isReading, perfConfig.scanCounterIntervalMs])

  const hasSignal = Boolean(currentSignal.signal) || isNumber(currentSignal.confidence)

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
    return null
  }, [currentSignal])

  const trendLabel = useMemo(() => {
    const t = currentSignal.trend
    if (t === 'BULLISH') return 'Bullish Momentum Detected'
    if (t === 'BEARISH') return 'Bearish Reversal Detected'
    if (currentSignal.chartDetected) return 'Chart detected, extracting signal...'
    return 'Waiting for realtime screen frame...'
  }, [currentSignal.trend, currentSignal.chartDetected])

  const patterns = useMemo(() => {
    return (currentSignal.candlePatterns || []).slice(0, 4)
  }, [currentSignal.candlePatterns])

  async function startReading() {
    setBusy(true)
    setMessage('ARMING')
    setStartupPhase('vision')
    resetSignal?.()
    try {
      if (window.neuroTrade?.startLiveReading) {
        await window.neuroTrade.startLiveReading()
      } else {
        await apiRequest('/api/v1/vision/start', {
          method: 'POST',
          body: JSON.stringify({
            mode: 'active_window',
            strategy_mode: 'scalping',
            ...backendRuntimePayload(perfConfig),
          }),
        })
      }
      setIsReading(true)
      setMessage('LIVE')
      setScanCount(0)
    } catch {
      setIsReading(false)
      setMessage('BACKEND OFFLINE')
    } finally {
      setStartupPhase('ready')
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

  const runtimeState = perfStats.watchdogTier > 0
    ? 'RECOVERY'
    : perfStats.startupPhase && perfStats.startupPhase !== 'ready'
      ? perfStats.startupPhase.toUpperCase()
      : perfMode.toUpperCase()
  const rootClassName = [
    'ov-root',
    perfConfig.lowLatencyMode ? 'perf-ultra' : '',
    perfStats.dragging ? 'native-dragging' : '',
    perfStats.watchdogTier > 0 ? 'runtime-recovery' : '',
  ].filter(Boolean).join(' ')
  const panelClassName = ['ov-panel', ultraOverlay ? 'ultra' : ''].filter(Boolean).join(' ')
  const panelInitial = perfConfig.enableAnimations ? { opacity: 0, scale: 0.96, y: 8 } : false
  const panelTransition = { duration: perfConfig.enableAnimations ? 0.22 : 0, ease: [0.16, 1, 0.3, 1] }
  const bodyTransition = { duration: perfConfig.enableAnimations ? 0.22 : 0, ease: [0.2, 0, 0.2, 1] }

  return (
    <div className={rootClassName}>
      <Profiler id="OverlayApp" onRender={handleRenderProfile}>
      <motion.section
        initial={panelInitial}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={panelTransition}
        className={panelClassName}
      >
        <header className="ov-header overlay-drag">
          <div className="ov-header-left">
            <div className="ov-brand-icon">
              <Brain size={14} />
              <ScanPulse active={isReading && perfConfig.enableAnimations} />
            </div>
            <div className="ov-brand-text">
              <span className="ov-brand-title">
                GHOST VISION AI
              </span>
              <div className="ov-status-row">
                <span className={`ov-status-dot ${isReading ? 'active' : 'idle'}`} />
                <span className="ov-status-text">
                  {isReading ? 'AI VISION ACTIVE' : message} / {streamStatus.toUpperCase()} / {runtimeState}
                </span>
              </div>
            </div>
          </div>
          <div className="ov-header-right overlay-no-drag">
            <button
              className={`ov-ctrl-btn ${debug ? 'active' : ''}`}
              title="Full Intelligence"
              onClick={() => setPerfMode(debug ? 'balanced' : 'intelligence')}
            >
              <Activity size={12} />
            </button>
            <button
              className={`ov-ctrl-btn ${perfMode === 'balanced' ? 'active' : ''}`}
              title="Balanced"
              onClick={() => setPerfMode('balanced')}
            >
              <Shield size={12} />
            </button>
            <button
              className={`ov-ctrl-btn ${perfMode === 'ultra' ? 'active' : ''}`}
              title="Ultra Performance"
              onClick={() => setPerfMode(perfMode === 'ultra' ? 'balanced' : 'ultra')}
            >
              <Gauge size={12} />
            </button>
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

        <div className="ov-drag-indicator overlay-drag">
          <GripHorizontal size={14} />
        </div>

        {perfConfig.showProfiler && <ProfilerOverlay stats={perfStats} mode={perfMode} />}

        {debug && !ultraOverlay && (
          <SourceDebug signal={currentSignal} streamStatus={streamStatus} renderFps={renderFps} showFullDebug={debug} />
        )}

        {ultraOverlay && (
          <UltraReadout
            signal={currentSignal}
            detectedPair={detectedPair}
            hasSignal={hasSignal}
            color={color}
            buyConf={buyConf}
            sellPressure={sellPressure}
            holdStrength={holdStrength}
          />
        )}

        <AnimatePresence mode="wait">
          {!ultraOverlay && !compact && (
            <motion.div
              key="body"
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={bodyTransition}
              className="ov-body"
            >
              <div className="ov-pair-section">
                <div className="ov-pair-info">
                  <span className="ov-pair-name">{detectedPair ? detectedPair.replace('.NS', '').replace('.BO', '') : 'NO CHART'}</span>
                  <span className="ov-pair-trend" style={{ color }}>
                    {trendLabel}
                  </span>
                </div>
                {hasSignal && <RiskBadge risk={currentSignal.riskLevel} />}
              </div>

              {!hasSignal && <IdleScanner />}

              {hasSignal && (
                <motion.div
                  className="ov-signal-banner"
                  style={{
                    background: `linear-gradient(135deg, ${color}18, ${color}08)`,
                    borderColor: `${color}55`,
                    boxShadow: `0 0 32px ${color}18, inset 0 1px 0 ${color}22`,
                  }}
                  initial={perfConfig.enableAnimations ? { opacity: 0, y: 6 } : false}
                  animate={{ opacity: 1, y: 0 }}
                  transition={bodyTransition}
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

              {hasSignal && (
                <div className="ov-gauges-row">
                  <SemiGauge value={buyConf} label="BUY" color="#10b981" size={78} />
                  <SemiGauge value={sellPressure} label="SELL" color="#ef4444" size={78} />
                  <SemiGauge value={holdStrength} label="HOLD" color="#f59e0b" size={78} />
                </div>
              )}

              {hasSignal && perfConfig.showAdvancedMetrics && (
                <div className="ov-metrics-row">
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon">
                      <Timer size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">TIMEFRAME</span>
                      <span className="ov-metric-value">{currentSignal.detectedTimeframe || '-'}</span>
                      <span className="ov-metric-sub">OCR extracted</span>
                    </div>
                  </div>
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon">
                      <Gauge size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">CAPTURE FPS</span>
                      <span className="ov-metric-value">{formatNumber(currentSignal.captureFps, 1)}</span>
                      <span className="ov-metric-sub">{formatNumber(currentSignal.processingLatencyMs, 0)} ms inference</span>
                    </div>
                  </div>
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon">
                      <Shield size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">RELIABILITY</span>
                      <span className="ov-metric-value">{formatNumber(currentSignal.reliability, 0)}%</span>
                      <span className="ov-metric-sub">{formatNumber(currentSignal.riskScore, 0)} risk score</span>
                    </div>
                  </div>
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon">
                      <Zap size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">BREAKOUT</span>
                      <span className="ov-metric-value">{formatNumber(currentSignal.breakoutProbability, 0)}%</span>
                      <span className="ov-metric-sub">{formatNumber(currentSignal.reversalProbability, 0)}% reversal</span>
                    </div>
                  </div>
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon">
                      <Radar size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">REGIME</span>
                      <span className="ov-metric-value">
                        {currentSignal.marketRegime?.type ? currentSignal.marketRegime.type.replace(/_/g, ' ').toUpperCase() : '-'}
                      </span>
                      <span className="ov-metric-sub">{currentSignal.strategyName || 'Strategy adaptive'}</span>
                    </div>
                  </div>
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon">
                      <Layers size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">MTF ALIGNMENT</span>
                      <span className="ov-metric-value">{formatNumber(currentSignal.timeframeAlignment?.score, 0)}%</span>
                      <span className="ov-metric-sub">{currentSignal.timeframeAlignment?.state || 'awaiting context'}</span>
                    </div>
                  </div>
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon">
                      <Brain size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">LEARNING</span>
                      <span className="ov-metric-value">{formatNumber(currentSignal.learning?.win_rate, 0)}%</span>
                      <span className="ov-metric-sub">{currentSignal.learning?.total_signals || 0} outcomes tracked</span>
                    </div>
                  </div>
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon">
                      <Activity size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">CALIBRATION</span>
                      <span className="ov-metric-value">
                        {isNumber(currentSignal.calibration?.confidence_multiplier)
                          ? `${currentSignal.calibration.confidence_multiplier.toFixed(2)}x`
                          : '-'}
                      </span>
                      <span className="ov-metric-sub">
                        {isNumber(currentSignal.calibration?.threshold_adjustment)
                          ? `${currentSignal.calibration.threshold_adjustment.toFixed(1)} threshold`
                          : 'adaptive threshold'}
                      </span>
                    </div>
                  </div>
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon">
                      <Target size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">QUALITY TIER</span>
                      <span className="ov-metric-value">{currentSignal.qualityTier?.tier || '-'}</span>
                      <span className="ov-metric-sub">{formatNumber(currentSignal.qualityTier?.score, 0)} institutional score</span>
                    </div>
                  </div>
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon">
                      <Activity size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">CONSENSUS</span>
                      <span className="ov-metric-value">{formatNumber(currentSignal.consensus?.score, 0)}%</span>
                      <span className="ov-metric-sub">{currentSignal.consensus?.agreement || 'awaiting consensus'}</span>
                    </div>
                  </div>
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon">
                      <TrendingUp size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">EXPECTED EDGE</span>
                      <span className="ov-metric-value">{formatNumber(currentSignal.riskAdjusted?.expected_reward, 2)}</span>
                      <span className="ov-metric-sub">{formatNumber(currentSignal.riskAdjusted?.expected_drawdown, 2)} drawdown</span>
                    </div>
                  </div>
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon">
                      <AlertTriangle size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">PORTFOLIO RISK</span>
                      <span className="ov-metric-value">{formatNumber(currentSignal.portfolioIntelligence?.concentration_risk, 0)}%</span>
                      <span className="ov-metric-sub">{currentSignal.portfolioIntelligence?.correlation_group || 'general'}</span>
                    </div>
                  </div>
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon">
                      <Timer size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">LIFECYCLE</span>
                      <span className="ov-metric-value">
                        {currentSignal.tradeLifecycle?.stage
                          ? String(currentSignal.tradeLifecycle.stage).replace(/_/g, ' ')
                          : '-'}
                      </span>
                      <span className="ov-metric-sub">
                        {currentSignal.alertPriority?.priority
                          ? String(currentSignal.alertPriority.priority).replace(/_/g, ' ')
                          : 'watching'}
                      </span>
                    </div>
                  </div>
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon">
                      <Target size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">ENTRY QUALITY</span>
                      <span className="ov-metric-value">{formatNumber(currentSignal.entryTiming?.entry_quality, 0)}%</span>
                      <span className="ov-metric-sub">
                        {currentSignal.entryTiming?.action
                          ? String(currentSignal.entryTiming.action).replace(/_/g, ' ')
                          : 'awaiting timing'}
                      </span>
                    </div>
                  </div>
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon">
                      <Shield size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">EXIT PRESSURE</span>
                      <span className="ov-metric-value">{formatNumber(currentSignal.exitIntelligence?.exit_pressure, 0)}%</span>
                      <span className="ov-metric-sub">
                        {currentSignal.exitIntelligence?.action
                          ? String(currentSignal.exitIntelligence.action).replace(/_/g, ' ')
                          : 'no active exit'}
                      </span>
                    </div>
                  </div>
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon">
                      <Gauge size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">EXECUTION</span>
                      <span className="ov-metric-value">{formatNumber(currentSignal.executionQuality?.score, 0)}%</span>
                      <span className="ov-metric-sub">
                        {currentSignal.positionSizing?.recommended_size
                          ? `${currentSignal.positionSizing.recommended_size} size`
                          : 'sizing pending'}
                      </span>
                    </div>
                  </div>
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon">
                      <Layers size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">MARKET STATE</span>
                      <span className="ov-metric-value">
                        {currentSignal.institutionalMarketState?.state
                          ? String(currentSignal.institutionalMarketState.state).replace(/_/g, ' ')
                          : '-'}
                      </span>
                      <span className="ov-metric-sub">
                        {formatNumber(currentSignal.institutionalMarketState?.confidence, 0)} state confidence
                      </span>
                    </div>
                  </div>
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon">
                      <Radar size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">MARKET QUALITY</span>
                      <span className="ov-metric-value">{formatNumber(currentSignal.strategicEnvironment?.overall_market_quality, 0)}%</span>
                      <span className="ov-metric-sub">
                        {currentSignal.strategicEnvironment?.environment || 'environment forming'}
                      </span>
                    </div>
                  </div>
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon">
                      <Shield size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">GLOBAL RISK</span>
                      <span className="ov-metric-value">
                        {formatNumber(currentSignal.crossMarketIntelligence?.correlation_pressure, 0)}%
                      </span>
                      <span className="ov-metric-sub">
                        {currentSignal.crossMarketIntelligence?.risk_mode
                          ? String(currentSignal.crossMarketIntelligence.risk_mode).replace(/_/g, ' ')
                          : 'risk mode pending'}
                      </span>
                    </div>
                  </div>
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon">
                      <Brain size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">STRATEGIC PLAN</span>
                      <span className="ov-metric-value">
                        {currentSignal.strategicPlan?.recommended_stance
                          ? String(currentSignal.strategicPlan.recommended_stance).replace(/_/g, ' ')
                          : '-'}
                      </span>
                      <span className="ov-metric-sub">
                        {currentSignal.strategyEnvironmentMatch?.alignment || 'strategy alignment pending'}
                      </span>
                    </div>
                  </div>
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon">
                      <Brain size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">COGNITIVE STATE</span>
                      <span className="ov-metric-value">
                        {currentSignal.cognitiveDiagnostics?.cognitive_state
                          ? String(currentSignal.cognitiveDiagnostics.cognitive_state).replace(/_/g, ' ')
                          : '-'}
                      </span>
                      <span className="ov-metric-sub">
                        {currentSignal.cognitiveDiagnostics?.dominant_agent_name || 'agent council forming'}
                      </span>
                    </div>
                  </div>
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon">
                      <Layers size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">AGENT CONSENSUS</span>
                      <span className="ov-metric-value">{formatNumber(currentSignal.internalConsensus?.consensus_score, 0)}%</span>
                      <span className="ov-metric-sub">
                        {currentSignal.internalConsensus?.agreement_state || 'awaiting agents'}
                      </span>
                    </div>
                  </div>
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon">
                      <AlertTriangle size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">UNCERTAINTY</span>
                      <span className="ov-metric-value">{formatNumber(currentSignal.uncertaintyIntelligence?.score, 0)}%</span>
                      <span className="ov-metric-sub">
                        {currentSignal.uncertaintyIntelligence?.level || 'low'}
                      </span>
                    </div>
                  </div>
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon">
                      <Shield size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">FINAL COUNCIL</span>
                      <span className="ov-metric-value">{currentSignal.cognitiveDecision?.final_signal || '-'}</span>
                      <span className="ov-metric-sub">
                        {currentSignal.strategicConsensus?.decision_quality || 'decision quality pending'}
                      </span>
                    </div>
                  </div>
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon">
                      <Radar size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">FUTURE PATH</span>
                      <span className="ov-metric-value">
                        {currentSignal.futureStateSimulation?.dominant_path?.world
                          ? String(currentSignal.futureStateSimulation.dominant_path.world).replace(/_/g, ' ')
                          : '-'}
                      </span>
                      <span className="ov-metric-sub">
                        {formatNumber(currentSignal.futureStateSimulation?.dominant_path?.probability, 0)} probability
                      </span>
                    </div>
                  </div>
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon">
                      <Activity size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">FORECAST</span>
                      <span className="ov-metric-value">{currentSignal.strategicForecast?.short_term?.bias || '-'}</span>
                      <span className="ov-metric-sub">
                        {formatNumber(currentSignal.strategicForecast?.short_term?.confidence, 0)} short-term confidence
                      </span>
                    </div>
                  </div>
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon">
                      <Shield size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">RESILIENCE</span>
                      <span className="ov-metric-value">
                        {currentSignal.strategicResilience?.resilience_state || '-'}
                      </span>
                      <span className="ov-metric-sub">
                        {formatNumber(currentSignal.strategicResilience?.market_fragility, 0)} fragility
                      </span>
                    </div>
                  </div>
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon">
                      <AlertTriangle size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">INSTABILITY</span>
                      <span className="ov-metric-value">{formatNumber(currentSignal.strategicInstability?.strategic_instability, 0)}%</span>
                      <span className="ov-metric-sub">
                        {currentSignal.strategicInstability?.instability_level || 'low'}
                      </span>
                    </div>
                  </div>
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon">
                      <Brain size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">EVOLUTION</span>
                      <span className="ov-metric-value">
                        {currentSignal.selfEvolutionDiagnostics?.cognitive_evolution_state
                          ? String(currentSignal.selfEvolutionDiagnostics.cognitive_evolution_state).replace(/_/g, ' ')
                          : '-'}
                      </span>
                      <span className="ov-metric-sub">
                        {formatNumber(currentSignal.selfEvolutionDiagnostics?.evolution_confidence, 0)} evolution confidence
                      </span>
                    </div>
                  </div>
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon">
                      <Layers size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">ARCHITECTURE</span>
                      <span className="ov-metric-value">
                        {currentSignal.architectureAdaptation?.adaptation_state
                          ? String(currentSignal.architectureAdaptation.adaptation_state).replace(/_/g, ' ')
                          : '-'}
                      </span>
                      <span className="ov-metric-sub">
                        {currentSignal.cognitiveTopology?.topology_state
                          ? String(currentSignal.cognitiveTopology.topology_state).replace(/_/g, ' ')
                          : 'balanced'}
                      </span>
                    </div>
                  </div>
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon">
                      <Shield size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">COG STABILITY</span>
                      <span className="ov-metric-value">{currentSignal.cognitiveResilience?.cognitive_stability || '-'}</span>
                      <span className="ov-metric-sub">
                        {formatNumber(currentSignal.cognitiveResilience?.resilience_score, 0)} resilience
                      </span>
                    </div>
                  </div>
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon">
                      <AlertTriangle size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">GOVERNANCE</span>
                      <span className="ov-metric-value">{currentSignal.intelligenceGovernance?.governance_state || '-'}</span>
                      <span className="ov-metric-sub">
                        {(currentSignal.intelligenceGovernance?.safeguards_active || []).length} safeguards
                      </span>
                    </div>
                  </div>
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon">
                      <Radar size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">ECOSYSTEM</span>
                      <span className="ov-metric-value">{currentSignal.collectiveDiagnostics?.ecosystem_consensus || '-'}</span>
                      <span className="ov-metric-sub">
                        {formatNumber(currentSignal.collectiveDiagnostics?.shared_strategic_confidence, 0)} shared confidence
                      </span>
                    </div>
                  </div>
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon">
                      <Layers size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">FEDERATED</span>
                      <span className="ov-metric-value">
                        {currentSignal.federatedLearning?.state
                          ? String(currentSignal.federatedLearning.state).replace(/_/g, ' ')
                          : '-'}
                      </span>
                      <span className="ov-metric-sub">
                        {currentSignal.distributedIntelligence?.connected_nodes || 1} nodes observed
                      </span>
                    </div>
                  </div>
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon">
                      <AlertTriangle size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">COLLECTIVE UNC</span>
                      <span className="ov-metric-value">{formatNumber(currentSignal.collectiveUncertainty?.systemic_fragility, 0)}%</span>
                      <span className="ov-metric-sub">
                        {currentSignal.collectiveUncertainty?.uncertainty_state || 'contained'}
                      </span>
                    </div>
                  </div>
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon">
                      <Shield size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">DIST STABILITY</span>
                      <span className="ov-metric-value">{currentSignal.distributedResilience?.resilience_state || '-'}</span>
                      <span className="ov-metric-sub">
                        {currentSignal.distributedGovernance?.state || 'clear'} governance
                      </span>
                    </div>
                  </div>
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon">
                      <Brain size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">CIVILIZATION</span>
                      <span className="ov-metric-value">
                        {currentSignal.civilizationDiagnostics?.dominant_civilization || '-'}
                      </span>
                      <span className="ov-metric-sub">
                        {currentSignal.civilizationDiagnostics?.civilization_evolution_state || 'evolving'}
                      </span>
                    </div>
                  </div>
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon">
                      <Layers size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">DOCTRINE</span>
                      <span className="ov-metric-value">
                        {currentSignal.civilizationDiagnostics?.doctrine_stability || '-'}
                      </span>
                      <span className="ov-metric-sub">
                        {String(currentSignal.civilizationDiagnostics?.strategic_lineage || 'lineage forming').replace(/_/g, ' ')}
                      </span>
                    </div>
                  </div>
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon">
                      <AlertTriangle size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">IDEOLOGY</span>
                      <span className="ov-metric-value">{formatNumber(currentSignal.civilizationDiagnostics?.ideological_conflict_level, 0)}%</span>
                      <span className="ov-metric-sub">
                        {formatNumber(currentSignal.civilizationDiagnostics?.ideological_diversity, 0)} diversity
                      </span>
                    </div>
                  </div>
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon">
                      <Shield size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">CIV RESILIENCE</span>
                      <span className="ov-metric-value">{currentSignal.civilizationResilience?.civilization_stability || '-'}</span>
                      <span className="ov-metric-sub">
                        {formatNumber(currentSignal.civilizationResilience?.strategic_collapse_risk, 0)} collapse risk
                      </span>
                    </div>
                  </div>
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon">
                      <Radar size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">SYNTH ECONOMY</span>
                      <span className="ov-metric-value">{formatNumber(currentSignal.syntheticRealityDiagnostics?.synthetic_economy_health, 0)}%</span>
                      <span className="ov-metric-sub">
                        {String(currentSignal.syntheticRealityDiagnostics?.macro_cycle || 'cycle forming').replace(/_/g, ' ')}
                      </span>
                    </div>
                  </div>
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon">
                      <Layers size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">SYNTH LEADER</span>
                      <span className="ov-metric-value">
                        {currentSignal.syntheticRealityDiagnostics?.dominant_civilization_economy
                          ? String(currentSignal.syntheticRealityDiagnostics.dominant_civilization_economy).replace(/_/g, ' ')
                          : '-'}
                      </span>
                      <span className="ov-metric-sub">
                        {String(currentSignal.syntheticRealityDiagnostics?.synthetic_liquidity_state || 'liquidity forming').replace(/_/g, ' ')}
                      </span>
                    </div>
                  </div>
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon">
                      <AlertTriangle size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">SYNTH FRAGILITY</span>
                      <span className="ov-metric-value">{formatNumber(currentSignal.syntheticRealityDiagnostics?.systemic_fragility, 0)}%</span>
                      <span className="ov-metric-sub">
                        {formatNumber(currentSignal.syntheticRealityDiagnostics?.collapse_risk, 0)} collapse risk
                      </span>
                    </div>
                  </div>
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon">
                      <Shield size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">SYNTH GOV</span>
                      <span className="ov-metric-value">{currentSignal.economicGovernance?.governance_state || '-'}</span>
                      <span className="ov-metric-sub">
                        {(currentSignal.economicGovernance?.stability_mechanisms || []).slice(0, 1).join(', ') || 'monitoring'}
                      </span>
                    </div>
                  </div>
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon">
                      <Radar size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">MULTIVERSE</span>
                      <span className="ov-metric-value">
                        {currentSignal.multiverseDiagnostics?.dominant_universe
                          ? String(currentSignal.multiverseDiagnostics.dominant_universe).replace(/_/g, ' ')
                          : '-'}
                      </span>
                      <span className="ov-metric-sub">
                        {formatNumber(currentSignal.multiverseDiagnostics?.universe_stability, 0)} stability
                      </span>
                    </div>
                  </div>
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon">
                      <Activity size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">MULTI ENTROPY</span>
                      <span className="ov-metric-value">{formatNumber(currentSignal.multiverseDiagnostics?.multiverse_entropy, 0)}%</span>
                      <span className="ov-metric-sub">
                        {currentSignal.multiverseDiagnostics?.cross_universe_convergence || 'forming'}
                      </span>
                    </div>
                  </div>
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon">
                      <Shield size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">SURVIVABILITY</span>
                      <span className="ov-metric-value">{formatNumber(currentSignal.multiverseDiagnostics?.civilization_survivability, 0)}%</span>
                      <span className="ov-metric-sub">
                        {formatNumber(currentSignal.multiverseDiagnostics?.universal_doctrine_strength, 0)} doctrine strength
                      </span>
                    </div>
                  </div>
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon">
                      <Brain size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">TRANSCENDENCE</span>
                      <span className="ov-metric-value">{formatNumber(currentSignal.multiverseDiagnostics?.strategic_transcendence, 0)}%</span>
                      <span className="ov-metric-sub">
                        {currentSignal.multiverseGovernance?.governance_state || 'open'} governance
                      </span>
                    </div>
                  </div>
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon">
                      <Brain size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">ONTOLOGY</span>
                      <span className="ov-metric-value">
                        {currentSignal.ontologicalDiagnostics?.dominant_ontology
                          ? String(currentSignal.ontologicalDiagnostics.dominant_ontology).replace(/_/g, ' ')
                          : '-'}
                      </span>
                      <span className="ov-metric-sub">
                        {currentSignal.ontologicalDiagnostics?.ontology_stability || 'forming'} stability
                      </span>
                    </div>
                  </div>
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon">
                      <Activity size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">REALITY COHER</span>
                      <span className="ov-metric-value">{formatNumber(currentSignal.ontologicalDiagnostics?.reality_coherence, 0)}%</span>
                      <span className="ov-metric-sub">
                        {formatNumber(currentSignal.ontologicalDiagnostics?.conceptual_entropy, 0)} entropy
                      </span>
                    </div>
                  </div>
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon">
                      <Shield size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">LAW STRENGTH</span>
                      <span className="ov-metric-value">{formatNumber(currentSignal.ontologicalDiagnostics?.transcendent_law_strength, 0)}%</span>
                      <span className="ov-metric-sub">
                        {currentSignal.postParadigmGovernance?.governance_state || 'open'} governance
                      </span>
                    </div>
                  </div>
                  <div className="ov-metric-card">
                    <div className="ov-metric-icon">
                      <Radar size={12} />
                    </div>
                    <div>
                      <span className="ov-metric-label">POST-ECON</span>
                      <span className="ov-metric-value">
                        {String(currentSignal.ontologicalDiagnostics?.post_economic_intelligence_state || '-').replace(/_/g, ' ')}
                      </span>
                      <span className="ov-metric-sub">
                        {currentSignal.ontologicalDiagnostics?.abstract_civilization_evolution || 'transitional'}
                      </span>
                    </div>
                  </div>
                </div>
              )}

              {hasSignal && debug && currentSignal.ontologicalDiagnostics && (
                <div className="ov-patterns-section">
                  <div className="ov-section-label">
                    <Brain size={10} />
                    ONTOLOGICAL REALITY
                  </div>
                  <div className="ov-patterns-list">
                    <PatternChip name={`Dominant ${String(currentSignal.ontologicalDiagnostics.dominant_ontology || '-').replace(/_/g, ' ')}`} />
                    <PatternChip name={`Coherence ${formatNumber(currentSignal.ontologicalDiagnostics.reality_coherence, 0)}%`} />
                    <PatternChip name={`Entropy ${formatNumber(currentSignal.ontologicalDiagnostics.conceptual_entropy, 0)}%`} />
                    <PatternChip name={`Stability ${currentSignal.ontologicalDiagnostics.ontology_stability || '-'}`} />
                    <PatternChip name={`Post-econ ${String(currentSignal.ontologicalDiagnostics.post_economic_intelligence_state || '-').replace(/_/g, ' ')}`} />
                  </div>
                </div>
              )}

              {hasSignal && debug && currentSignal.transcendentLaws && (
                <div className="ov-patterns-section">
                  <div className="ov-section-label">
                    <Layers size={10} />
                    TRANSCENDENT LAWS
                  </div>
                  <div className="ov-patterns-list">
                    {((currentSignal.transcendentLaws.persistent_strategic_truths || currentSignal.foundationalLaws?.meta_laws || [])).slice(0, 3).map((law) => (
                      <PatternChip key={law} name={String(law).replace(/_/g, ' ')} />
                    ))}
                    <PatternChip name={`Strength ${formatNumber(currentSignal.transcendentLaws.transcendence_strength, 0)}%`} />
                    <PatternChip name={`Conflicts ${(currentSignal.ontologyConflicts?.contradictory_laws || []).length}`} />
                  </div>
                </div>
              )}

              {hasSignal && debug && currentSignal.abstractStrategicEntities && (
                <div className="ov-patterns-section">
                  <div className="ov-section-label">
                    <Radar size={10} />
                    ABSTRACT ENTITIES
                  </div>
                  <div className="ov-patterns-list">
                    {Object.keys(currentSignal.abstractStrategicEntities.entities || {}).slice(0, 4).map((entity) => (
                      <PatternChip key={entity} name={String(entity).replace(/_/g, ' ')} />
                    ))}
                    <PatternChip name={`Mutations ${(currentSignal.conceptualMutations?.mutation_history || []).length}`} />
                    <PatternChip name={`Adapt ${currentSignal.conceptualAdaptation?.adaptation_mode || 'governed'}`} />
                  </div>
                </div>
              )}

              {hasSignal && debug && currentSignal.multiverseDiagnostics && (
                <div className="ov-patterns-section">
                  <div className="ov-section-label">
                    <Radar size={10} />
                    ECONOMIC MULTIVERSE
                  </div>
                  <div className="ov-patterns-list">
                    <PatternChip name={`Dominant ${String(currentSignal.multiverseDiagnostics.dominant_universe || '-').replace(/_/g, ' ')}`} />
                    <PatternChip name={`Stability ${formatNumber(currentSignal.multiverseDiagnostics.universe_stability, 0)}%`} />
                    <PatternChip name={`Entropy ${formatNumber(currentSignal.multiverseDiagnostics.multiverse_entropy, 0)}%`} />
                    <PatternChip name={`Convergence ${currentSignal.multiverseDiagnostics.cross_universe_convergence || '-'}`} />
                    <PatternChip name={`Transcend ${formatNumber(currentSignal.multiverseDiagnostics.strategic_transcendence, 0)}%`} />
                  </div>
                </div>
              )}

              {hasSignal && debug && currentSignal.universalStrategicLaws && (
                <div className="ov-patterns-section">
                  <div className="ov-section-label">
                    <Brain size={10} />
                    UNIVERSAL LAWS
                  </div>
                  <div className="ov-patterns-list">
                    {(currentSignal.universalStrategicLaws.invariant_strategic_principles || []).slice(0, 3).map((law) => (
                      <PatternChip key={law} name={String(law).replace(/_/g, ' ')} />
                    ))}
                    <PatternChip name={`Survivors ${(currentSignal.strategicTranscendence?.universally_adaptable_civilizations || []).length}`} />
                    <PatternChip name={`Meta ${currentSignal.strategicTranscendence?.meta_strategic_intelligence_emergence ? 'yes' : 'no'}`} />
                  </div>
                </div>
              )}

              {hasSignal && debug && currentSignal.crossUniverseForecast && (
                <div className="ov-patterns-section">
                  <div className="ov-section-label">
                    <Layers size={10} />
                    CROSS-UNIVERSE FORECAST
                  </div>
                  <div className="ov-patterns-list">
                    <PatternChip name={`Stable ${(currentSignal.crossUniverseForecast.stable_universes || []).length}`} />
                    <PatternChip name={`Unstable ${(currentSignal.crossUniverseForecast.unstable_universes || []).length}`} />
                    <PatternChip name={`Dominant ${String(currentSignal.crossUniverseForecast.long_term_dominant_civilization || '-').replace(/_/g, ' ')}`} />
                    <PatternChip name={`Confidence ${formatNumber(currentSignal.crossUniverseForecast.forecast_confidence, 0)}%`} />
                  </div>
                </div>
              )}

              {hasSignal && debug && currentSignal.syntheticRealityDiagnostics && (
                <div className="ov-patterns-section">
                  <div className="ov-section-label">
                    <Radar size={10} />
                    SYNTHETIC REALITY
                  </div>
                  <div className="ov-patterns-list">
                    <PatternChip name={`Health ${formatNumber(currentSignal.syntheticRealityDiagnostics.synthetic_economy_health, 0)}%`} />
                    <PatternChip name={`Cycle ${String(currentSignal.syntheticRealityDiagnostics.macro_cycle || '-').replace(/_/g, ' ')}`} />
                    <PatternChip name={`Liquidity ${String(currentSignal.syntheticRealityDiagnostics.synthetic_liquidity_state || '-').replace(/_/g, ' ')}`} />
                    <PatternChip name={`Collapse ${formatNumber(currentSignal.syntheticRealityDiagnostics.collapse_risk, 0)}%`} />
                    <PatternChip name={`Behavior ${String(currentSignal.syntheticRealityDiagnostics.emergent_economic_behavior || '-').replace(/_/g, ' ')}`} />
                  </div>
                </div>
              )}

              {hasSignal && debug && currentSignal.syntheticMacroEvents && (
                <div className="ov-patterns-section">
                  <div className="ov-section-label">
                    <Activity size={10} />
                    SYNTHETIC MACRO
                  </div>
                  <div className="ov-patterns-list">
                    <PatternChip name={`Dominant ${String(currentSignal.syntheticMacroEvents.dominant_event || '-').replace(/_/g, ' ')}`} />
                    <PatternChip name={`Probability ${formatNumber(currentSignal.syntheticMacroEvents.dominant_probability, 0)}%`} />
                    <PatternChip name={`Stress ${currentSignal.syntheticStressTests?.stress_state || 'contained'}`} />
                    <PatternChip name={`Gov ${currentSignal.economicGovernance?.synthetic_regulation || 'adaptive'}`} />
                  </div>
                </div>
              )}

              {hasSignal && debug && currentSignal.marketEcology && (
                <div className="ov-patterns-section">
                  <div className="ov-section-label">
                    <Brain size={10} />
                    MARKET ECOLOGY
                  </div>
                  <div className="ov-patterns-list">
                    <PatternChip name={`Migration ${String(currentSignal.marketEcology.capital_migration_target || '-').replace(/_/g, ' ')}`} />
                    <PatternChip name={`Competition ${currentSignal.marketEcology.ecosystem_competition || '-'}`} />
                    <PatternChip name={`Predators ${(currentSignal.marketEcology.predator_civilizations || []).length}`} />
                    <PatternChip name={`Extinction ${(currentSignal.marketEcology.strategy_extinction_candidates || []).length}`} />
                  </div>
                </div>
              )}

              {hasSignal && debug && currentSignal.civilizationDiagnostics && (
                <div className="ov-patterns-section">
                  <div className="ov-section-label">
                    <Brain size={10} />
                    STRATEGIC CIVILIZATION
                  </div>
                  <div className="ov-patterns-list">
                    <PatternChip name={`Dominant ${currentSignal.civilizationDiagnostics.dominant_civilization || '-'}`} />
                    <PatternChip name={`Doctrine ${currentSignal.civilizationDiagnostics.doctrine_stability || '-'}`} />
                    <PatternChip name={`Conflict ${formatNumber(currentSignal.civilizationDiagnostics.ideological_conflict_level, 0)}%`} />
                    <PatternChip name={`Pressure ${formatNumber(currentSignal.civilizationDiagnostics.adaptation_pressure, 0)}%`} />
                    <PatternChip name={`Stability ${currentSignal.civilizationDiagnostics.civilization_stability || '-'}`} />
                  </div>
                </div>
              )}

              {hasSignal && debug && currentSignal.civilizationCompetition && (
                <div className="ov-patterns-section">
                  <div className="ov-section-label">
                    <Layers size={10} />
                    CIVILIZATION MAP
                  </div>
                  <div className="ov-patterns-list">
                    {(currentSignal.civilizationCompetition.influence_ranking || []).slice(0, 4).map((item) => (
                      <PatternChip
                        key={item.civilization}
                        name={`${String(item.civilization).replace(/_/g, ' ')} ${formatNumber(item.influence, 0)}%`}
                      />
                    ))}
                    <PatternChip name={`Hybrids ${(currentSignal.metaStrategicEcosystem?.hybrid_civilizations || []).length}`} />
                  </div>
                </div>
              )}

              {hasSignal && debug && currentSignal.collectiveDiagnostics && (
                <div className="ov-patterns-section">
                  <div className="ov-section-label">
                    <Radar size={10} />
                    COLLECTIVE INTELLIGENCE
                  </div>
                  <div className="ov-patterns-list">
                    <PatternChip name={`Consensus ${currentSignal.collectiveDiagnostics.ecosystem_consensus || '-'}`} />
                    <PatternChip name={`Uncertainty ${currentSignal.collectiveDiagnostics.distributed_uncertainty || '-'}`} />
                    <PatternChip name={`Federated ${String(currentSignal.collectiveDiagnostics.federated_learning_state || '-').replace(/_/g, ' ')}`} />
                    <PatternChip name={`Stability ${currentSignal.collectiveDiagnostics.global_cognitive_stability || '-'}`} />
                    <PatternChip name={`Confidence ${formatNumber(currentSignal.collectiveDiagnostics.shared_strategic_confidence, 0)}%`} />
                  </div>
                </div>
              )}

              {hasSignal && debug && currentSignal.collectiveMarketIntelligence && (
                <div className="ov-patterns-section">
                  <div className="ov-section-label">
                    <Brain size={10} />
                    ECOSYSTEM MARKET INTEL
                  </div>
                  <div className="ov-patterns-list">
                    <PatternChip name={currentSignal.collectiveMarketIntelligence.ecosystem_strategic_narrative || 'Collective narrative forming'} />
                    <PatternChip name={`Forecast ${String(currentSignal.collectiveMarketIntelligence.collective_future_outlook || '-').replace(/_/g, ' ')}`} />
                    <PatternChip name={`Topology ${String(currentSignal.federatedTopology?.shared_cognitive_restructuring || '-').replace(/_/g, ' ')}`} />
                    <PatternChip name={`Discovery ${currentSignal.discoveryPropagation?.propagate ? 'propagating' : 'watching'}`} />
                  </div>
                </div>
              )}

              {hasSignal && debug && currentSignal.selfEvolutionDiagnostics && (
                <div className="ov-patterns-section">
                  <div className="ov-section-label">
                    <Brain size={10} />
                    SELF-EVOLUTION
                  </div>
                  <div className="ov-patterns-list">
                    <PatternChip name={`State ${String(currentSignal.selfEvolutionDiagnostics.cognitive_evolution_state || '-').replace(/_/g, ' ')}`} />
                    <PatternChip name={`Path ${String(currentSignal.selfEvolutionDiagnostics.dominant_reasoning_pathway || '-').replace(/_/g, ' ')}`} />
                    <PatternChip name={`Emergent ${currentSignal.selfEvolutionDiagnostics.emergent_strategy_detected ? 'yes' : 'no'}`} />
                    <PatternChip name={`Quality ${formatNumber(currentSignal.metaCognitiveReasoning?.reasoning_quality, 0)}%`} />
                    <PatternChip name={`Governance ${currentSignal.intelligenceGovernance?.governance_state || '-'}`} />
                  </div>
                </div>
              )}

              {hasSignal && debug && currentSignal.reasoningExperiments && (
                <div className="ov-patterns-section">
                  <div className="ov-section-label">
                    <Layers size={10} />
                    REASONING EXPERIMENTS
                  </div>
                  <div className="ov-patterns-list">
                    <PatternChip name={`Winner ${String(currentSignal.reasoningExperiments.winning_experiment?.name || '-').replace(/_/g, ' ')}`} />
                    <PatternChip name={`Optimization ${currentSignal.recursiveOptimization?.recursive_improvement_state || 'watching'}`} />
                    <PatternChip name={`Pressure ${formatNumber(currentSignal.recursiveOptimization?.optimization_pressure, 0)}%`} />
                    <PatternChip name={`Synthesis ${formatNumber(currentSignal.emergentSynthesis?.synthesis_confidence, 0)}%`} />
                  </div>
                </div>
              )}

              {hasSignal && debug && currentSignal.futureStateSimulation && (
                <div className="ov-patterns-section">
                  <div className="ov-section-label">
                    <Radar size={10} />
                    FUTURE WORLD MODEL
                  </div>
                  <div className="ov-patterns-list">
                    {(currentSignal.futureStateSimulation.world_states || []).slice(0, 4).map((world) => (
                      <PatternChip
                        key={world.world}
                        name={`${String(world.world).replace(/_/g, ' ')} ${formatNumber(world.probability, 0)}%`}
                      />
                    ))}
                  </div>
                </div>
              )}

              {hasSignal && debug && currentSignal.futureConfidenceMap && (
                <div className="ov-patterns-section">
                  <div className="ov-section-label">
                    <Activity size={10} />
                    FUTURE CONFIDENCE MAP
                  </div>
                  <div className="ov-patterns-list">
                    <PatternChip name={`Best ${currentSignal.futureConfidenceMap.strongest_future_path?.strategic_path || '-'}`} />
                    <PatternChip name={`Unstable ${(currentSignal.futureConfidenceMap.unstable_branches || []).length}`} />
                    <PatternChip name={`Risk transitions ${(currentSignal.futureConfidenceMap.high_risk_transitions || []).length}`} />
                    <PatternChip name={`Vol shock ${formatNumber(currentSignal.macroEventAnticipation?.volatility_expansion_likelihood, 0)}%`} />
                    <PatternChip name={`Liquidity ${formatNumber(currentSignal.macroEventAnticipation?.liquidity_contraction_probability, 0)}%`} />
                  </div>
                </div>
              )}

              {hasSignal && debug && currentSignal.strategicForesight && (
                <div className="ov-patterns-section">
                  <div className="ov-section-label">
                    <Brain size={10} />
                    STRATEGIC FORESIGHT
                  </div>
                  <div className="ov-patterns-list">
                    <PatternChip name={currentSignal.strategicForesight.future_market_outlook || 'Future outlook forming'} />
                    <PatternChip name={`Short ${currentSignal.strategicForesight.short_term_bias || '-'}`} />
                    <PatternChip name={`Medium ${currentSignal.strategicForesight.medium_term_bias || '-'}`} />
                    <PatternChip name={`Future stance ${currentSignal.futureAdaptation?.future_stance || 'balanced'}`} />
                  </div>
                </div>
              )}

              {hasSignal && debug && currentSignal.internalConsensus && (
                <div className="ov-patterns-section">
                  <div className="ov-section-label">
                    <Layers size={10} />
                    COGNITIVE COUNCIL
                  </div>
                  <div className="ov-patterns-list">
                    <PatternChip name={`Consensus ${currentSignal.internalConsensus.consensus_signal || 'HOLD'}`} />
                    <PatternChip name={`Disagreement ${formatNumber(currentSignal.internalConsensus.disagreement_score, 0)}%`} />
                    <PatternChip name={`Uncertainty ${currentSignal.uncertaintyIntelligence?.level || 'low'}`} />
                    <PatternChip name={`Dominant ${currentSignal.cognitiveDiagnostics?.dominant_agent_name || '-'}`} />
                    <PatternChip name={`Strategic ${formatNumber(currentSignal.strategicConsensus?.score, 0)}%`} />
                  </div>
                </div>
              )}

              {hasSignal && debug && currentSignal.autonomousDebate && (
                <div className="ov-patterns-section">
                  <div className="ov-section-label">
                    <Brain size={10} />
                    INTERNAL DEBATE
                  </div>
                  <div className="ov-patterns-list">
                    <PatternChip name={`Strongest ${currentSignal.autonomousDebate.strongest_argument?.side || '-'}`} />
                    <PatternChip name={`Weakest ${currentSignal.autonomousDebate.weakest_argument?.side || '-'}`} />
                    <PatternChip name={`Conflicts ${currentSignal.cognitiveConflicts?.conflict_count || 0}`} />
                    <PatternChip name={`Suppressed ${(currentSignal.agentAdaptation?.suppressed_agents || []).length}`} />
                    <PatternChip name={`Elevated ${(currentSignal.agentAdaptation?.elevated_agents || []).length}`} />
                  </div>
                </div>
              )}

              {hasSignal && debug && currentSignal.strategicMarketNarrative && (
                <div className="ov-patterns-section">
                  <div className="ov-section-label">
                    <Brain size={10} />
                    MARKET STRATEGIST
                  </div>
                  <div className="ov-patterns-list">
                    <PatternChip name={currentSignal.strategicMarketNarrative.headline || 'Strategic narrative forming'} />
                    <PatternChip name={`Narrative ${formatNumber(currentSignal.narrativeConfidence?.overall, 0)}%`} />
                    <PatternChip name={`Trend health ${formatNumber(currentSignal.strategicEnvironment?.trend_health, 0)}%`} />
                    <PatternChip name={`Exposure ${currentSignal.strategicPlan?.exposure || 'moderate'}`} />
                    <PatternChip name={`Liquidity ${currentSignal.crossMarketIntelligence?.liquidity_shift || 'unknown'}`} />
                  </div>
                </div>
              )}

              {hasSignal && debug && currentSignal.autonomousResearch && (
                <div className="ov-patterns-section">
                  <div className="ov-section-label">
                    <Radar size={10} />
                    AUTONOMOUS RESEARCH
                  </div>
                  <div className="ov-patterns-list">
                    <PatternChip name={`Transitions ${currentSignal.autonomousResearch.regime_transitions ?? 0}`} />
                    {(currentSignal.autonomousResearch.emerging_themes || []).slice(0, 3).map((theme) => (
                      <PatternChip key={theme} name={String(theme).replace(/_/g, ' ')} />
                    ))}
                    {(currentSignal.autonomousResearch.weakening_strategy_environments || []).slice(0, 2).map((theme) => (
                      <PatternChip key={theme} name={`Weak ${String(theme).replace(/_/g, ' ')}`} />
                    ))}
                  </div>
                </div>
              )}

              {hasSignal && debug && currentSignal.tradeMonitoring && (
                <div className="ov-patterns-section">
                  <div className="ov-section-label">
                    <Timer size={10} />
                    EXECUTION INTELLIGENCE
                  </div>
                  <div className="ov-patterns-list">
                    <PatternChip name={`Live confidence ${formatNumber(currentSignal.tradeMonitoring.live_confidence, 0)}%`} />
                    <PatternChip name={`Trend continuation ${formatNumber(currentSignal.tradeMonitoring.trend_continuation, 0)}%`} />
                    <PatternChip name={`Trailing ${currentSignal.exitIntelligence?.trailing_protection || 'normal'}`} />
                    <PatternChip name={`Stop ${formatLevel(currentSignal.stopIntelligence?.trailing_stop || currentSignal.stopIntelligence?.stop_zone)}`} />
                    <PatternChip name={`Adaptation ${currentSignal.tradeAdaptation?.state || 'stable'}`} />
                  </div>
                </div>
              )}

              {hasSignal && debug && currentSignal.probabilities && (
                <div className="ov-patterns-section">
                  <div className="ov-section-label">
                    <Activity size={10} />
                    SCENARIO PROBABILITIES
                  </div>
                  <div className="ov-patterns-list">
                    <PatternChip name={`Continuation ${formatNumber(currentSignal.probabilities.continuation, 0)}%`} />
                    <PatternChip name={`Reversal ${formatNumber(currentSignal.probabilities.reversal, 0)}%`} />
                    <PatternChip name={`Fake breakout ${formatNumber(currentSignal.probabilities.fake_breakout, 0)}%`} />
                    <PatternChip name={`Vol expansion ${formatNumber(currentSignal.probabilities.volatility_expansion, 0)}%`} />
                  </div>
                </div>
              )}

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
                    value={formatLevel(currentSignal.support?.[0] || currentSignal.stopLoss)}
                    color="#10b981"
                  />
                  <TechMetric
                    icon={Target}
                    label="Resistance"
                    value={formatLevel(currentSignal.resistance?.[0] || currentSignal.takeProfit)}
                    color="#ec4899"
                  />
                </div>
              )}

              {perfConfig.showAdvancedMetrics && patterns.length > 0 && (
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

              {perfConfig.showAdvancedMetrics && (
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
                  {debug && currentSignal.marketNarrative?.summary && (
                    <div className="ov-reason-item">
                      <Brain size={9} className="ov-reason-icon" />
                      <span>{currentSignal.marketNarrative.summary}</span>
                    </div>
                  )}
                  {debug && currentSignal.strategicMarketNarrative?.summary && (
                    <div className="ov-reason-item">
                      <Layers size={9} className="ov-reason-icon" />
                      <span>{currentSignal.strategicMarketNarrative.summary}</span>
                    </div>
                  )}
                  {debug && currentSignal.autonomousSummaries?.strategic_warning && (
                    <div className="ov-reason-item">
                      <AlertTriangle size={9} className="ov-reason-icon" />
                      <span>{currentSignal.autonomousSummaries.strategic_warning}</span>
                    </div>
                  )}
                  {debug && currentSignal.cognitiveDecision?.reason && (
                    <div className="ov-reason-item">
                      <Brain size={9} className="ov-reason-icon" />
                      <span>{currentSignal.cognitiveDecision.reason}</span>
                    </div>
                  )}
                  {debug && currentSignal.autonomousDebate?.confidence_justification && (
                    <div className="ov-reason-item">
                      <Layers size={9} className="ov-reason-icon" />
                      <span>{currentSignal.autonomousDebate.confidence_justification}</span>
                    </div>
                  )}
                  {debug && currentSignal.strategicForesight?.future_market_outlook && (
                    <div className="ov-reason-item">
                      <Radar size={9} className="ov-reason-icon" />
                      <span>{currentSignal.strategicForesight.future_market_outlook}</span>
                    </div>
                  )}
                  {debug && currentSignal.futureAdaptation?.reason && (
                    <div className="ov-reason-item">
                      <Shield size={9} className="ov-reason-icon" />
                      <span>{currentSignal.futureAdaptation.reason}</span>
                    </div>
                  )}
                  {debug && currentSignal.selfReflectionV2?.reflection_summary && (
                    <div className="ov-reason-item">
                      <Brain size={9} className="ov-reason-icon" />
                      <span>{currentSignal.selfReflectionV2.reflection_summary}</span>
                    </div>
                  )}
                  {debug && currentSignal.intelligenceGovernance?.governance_reason && (
                    <div className="ov-reason-item">
                      <Shield size={9} className="ov-reason-icon" />
                      <span>{currentSignal.intelligenceGovernance.governance_reason}</span>
                    </div>
                  )}
                  {debug && currentSignal.collectiveMarketIntelligence?.ecosystem_strategic_narrative && (
                    <div className="ov-reason-item">
                      <Radar size={9} className="ov-reason-icon" />
                      <span>{currentSignal.collectiveMarketIntelligence.ecosystem_strategic_narrative}</span>
                    </div>
                  )}
                  {debug && currentSignal.discoveryPropagation?.discovery && (
                    <div className="ov-reason-item">
                      <Layers size={9} className="ov-reason-icon" />
                      <span>
                        Discovery {String(currentSignal.discoveryPropagation.discovery).replace(/_/g, ' ')}
                        {' '}
                        {currentSignal.discoveryPropagation.propagate ? 'is safe to propagate' : 'is being observed'}
                      </span>
                    </div>
                  )}
                  {debug && currentSignal.civilizationNarratives?.dominant_civilization_narrative && (
                    <div className="ov-reason-item">
                      <Brain size={9} className="ov-reason-icon" />
                      <span>{currentSignal.civilizationNarratives.dominant_civilization_narrative}</span>
                    </div>
                  )}
                  {debug && currentSignal.civilizationNarratives?.strategic_transition_alert && (
                    <div className="ov-reason-item">
                      <AlertTriangle size={9} className="ov-reason-icon" />
                      <span>{currentSignal.civilizationNarratives.ideological_conflict_summary}</span>
                    </div>
                  )}
                  {debug && currentSignal.syntheticEconomicNarratives?.global_synthetic_economy_summary && (
                    <div className="ov-reason-item">
                      <Radar size={9} className="ov-reason-icon" />
                      <span>{currentSignal.syntheticEconomicNarratives.global_synthetic_economy_summary}</span>
                    </div>
                  )}
                  {debug && currentSignal.syntheticEconomicNarratives?.systemic_fragility_warning && (
                    <div className="ov-reason-item">
                      <AlertTriangle size={9} className="ov-reason-icon" />
                      <span>
                        Synthetic fragility warning: {String(currentSignal.syntheticEconomicNarratives.systemic_fragility_warning).replace(/_/g, ' ')}
                      </span>
                    </div>
                  )}
                  {debug && currentSignal.multiverseNarratives?.dominant_universe_summary && (
                    <div className="ov-reason-item">
                      <Radar size={9} className="ov-reason-icon" />
                      <span>{currentSignal.multiverseNarratives.dominant_universe_summary}</span>
                    </div>
                  )}
                  {debug && currentSignal.multiverseNarratives?.multiverse_instability_alert && (
                    <div className="ov-reason-item">
                      <AlertTriangle size={9} className="ov-reason-icon" />
                      <span>{currentSignal.multiverseNarratives.civilization_migration_report}</span>
                    </div>
                  )}
                  {debug && currentSignal.metaCognitiveUniverseAnalysis?.why_realities_differ && (
                    <div className="ov-reason-item">
                      <Brain size={9} className="ov-reason-icon" />
                      <span>{currentSignal.metaCognitiveUniverseAnalysis.why_realities_differ}</span>
                    </div>
                  )}
                  {debug && currentSignal.postParadigmGovernance?.governance_reason && (
                    <div className="ov-reason-item">
                      <Shield size={9} className="ov-reason-icon" />
                      <span>{currentSignal.postParadigmGovernance.governance_reason}</span>
                    </div>
                  )}
                </div>
              </div>
              )}



              {/* SCAN COUNTER */}

              {isReading && perfConfig.scanCounterIntervalMs > 0 && (
                <div className="ov-scan-info">

                  <Radar size={10} />

                  <span>{scanCount} frames scanned</span>

                </div>

              )}

            </motion.div>

          )}

        </AnimatePresence>



        {/* ACTION BUTTON */}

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
      </Profiler>
    </div>

  )

}



/* Tech Metric */

const TechMetric = memo(function TechMetric({ icon: Icon, label, value, color }) {

  return (

    <div className="ov-tech-metric">

      <div className="ov-tech-metric-header">

        <Icon size={10} style={{ color }} />

        <span>{label}</span>

      </div>

      <p className="ov-tech-metric-value">{value}</p>

    </div>

  )

})
