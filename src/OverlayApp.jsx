import { useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import {
  AlertTriangle,
  Brain,
  Gauge,
  GripHorizontal,
  Minus,
  Pin,
  Play,
  Shield,
  Square,
  Target,
  TrendingDown,
  TrendingUp,
  X,
  Zap,
} from 'lucide-react'
import { useLiveSignalStream } from './hooks/useLiveSignalStream'
import { apiRequest } from './services/api'
import { useSignalStore } from './store'
import { isNumber } from './components/LiveDataStates'

function SignalIcon({ signal }) {
  if (signal === 'BUY') return <TrendingUp size={28} />
  if (signal === 'SELL') return <TrendingDown size={28} />
  return <Minus size={28} />
}

function signalColor(signal) {
  if (signal === 'BUY') return '#10b981'
  if (signal === 'SELL') return '#ef4444'
  if (signal === 'HOLD') return '#f59e0b'
  return '#00f0ff'
}

export default function OverlayApp() {
  const [isReading, setIsReading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [message, setMessage] = useState('READY')
  const currentSignal = useSignalStore((state) => state.currentSignal)
  const streamStatus = useSignalStore((state) => state.streamStatus)
  const color = signalColor(currentSignal.signal)

  useLiveSignalStream('vision', isReading)

  useEffect(() => {
    document.body.classList.add('overlay-mode')
    return () => document.body.classList.remove('overlay-mode')
  }, [])

  useEffect(() => {
    let disposed = false

    apiRequest('/api/v1/vision/status')
      .then((status) => {
        if (disposed) return
        setIsReading(Boolean(status.active))
        setMessage(status.active ? 'LIVE' : 'READY')
      })
      .catch(() => {
        if (!disposed) setMessage('OFFLINE')
      })

    const unsubscribe = window.neuroTrade?.onLiveReadingState?.((payload) => {
      setIsReading(Boolean(payload?.isReading))
      setMessage(payload?.isReading ? 'LIVE' : 'PAUSED')
    })

    return () => {
      disposed = true
      unsubscribe?.()
    }
  }, [])

  const levels = useMemo(() => {
    const support = currentSignal.support?.[0] || currentSignal.stopLoss
    const resistance = currentSignal.resistance?.[0] || currentSignal.takeProfit
    return { support, resistance }
  }, [currentSignal])

  async function startReading() {
    setBusy(true)
    setMessage('ARMING')
    try {
      if (window.neuroTrade?.startLiveReading) {
        await window.neuroTrade.startLiveReading()
      } else {
        await apiRequest('/api/v1/vision/start', { method: 'POST', body: JSON.stringify({ mode: 'screen' }) })
      }
      setIsReading(true)
      setMessage('LIVE')
    } catch {
      setIsReading(false)
      setMessage('OFFLINE')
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
      // The UI can still stop the local stream even if the backend is unavailable.
    } finally {
      setIsReading(false)
      setMessage('PAUSED')
      setBusy(false)
    }
  }

  return (
    <div className="min-h-screen bg-transparent p-3 text-text-primary">
      <motion.section
        initial={{ opacity: 0, scale: 0.96, y: 12 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        className="overlay-panel overflow-hidden"
      >
        <header className="overlay-drag flex items-center justify-between px-3 py-2">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-neon-cyan/25 bg-neon-cyan/10 text-neon-cyan">
              <Brain size={16} />
            </div>
            <div>
              <p className="display text-xs font-bold gradient-text">NEUROTRADE AI</p>
              <div className="flex items-center gap-1.5">
                <span className={`h-1.5 w-1.5 rounded-full ${isReading ? 'bg-neon-green animate-pulse-glow' : 'bg-neon-orange'}`} />
                <span className="mono text-[9px] text-text-muted">{message} / {streamStatus.toUpperCase()}</span>
              </div>
            </div>
          </div>
          <div className="overlay-no-drag flex items-center gap-1">
            <button className="overlay-icon" title="Always on top" onClick={() => window.neuroTrade?.toggleAlwaysOnTop?.()}>
              <Pin size={13} />
            </button>
            <button className="overlay-icon" title="Minimize" onClick={() => window.neuroTrade?.minimize?.()}>
              <Minus size={13} />
            </button>
            <button className="overlay-icon danger" title="Close" onClick={() => window.neuroTrade?.close?.()}>
              <X size={13} />
            </button>
          </div>
        </header>

        <div className="px-3 pb-3">
          <div className="mb-3 flex items-center justify-center text-text-muted">
            <GripHorizontal size={16} />
          </div>

          {currentSignal.signal || isNumber(currentSignal.confidence) ? (
            <div className="rounded-lg border p-3" style={{ background: `${color}12`, borderColor: `${color}55`, boxShadow: `0 0 28px ${color}22` }}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3" style={{ color }}>
                  <SignalIcon signal={currentSignal.signal} />
                  <div>
                    <p className="display text-2xl font-bold leading-none">{currentSignal.signal || 'LIVE'}</p>
                    <p className="mono text-[10px] text-text-secondary">
                      {currentSignal.trend || 'Signal'}{isNumber(currentSignal.trendStrength) ? ` / ${currentSignal.trendStrength}% TREND` : ''}
                    </p>
                  </div>
                </div>
                {isNumber(currentSignal.confidence) && (
                  <div className="text-right">
                    <p className="display text-3xl font-bold" style={{ color }}>{currentSignal.confidence}%</p>
                    <p className="mono text-[9px] text-text-muted">CONFIDENCE</p>
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="rounded-lg border border-neon-cyan/20 bg-neon-cyan/10 p-3 text-sm font-semibold text-neon-cyan">
              Waiting for live overlay signal...
            </div>
          )}

          <div className="mt-3 grid grid-cols-2 gap-2">
            <Metric icon={Gauge} label="Momentum" value={isNumber(currentSignal.momentumStrength) ? `${currentSignal.momentumStrength}%` : '-'} color="#00f0ff" />
            <Metric icon={AlertTriangle} label="Breakout" value={currentSignal.breakoutAlert || '-'} color="#f59e0b" />
            <Metric icon={Shield} label="Support" value={levels.support ? `Rs. ${Number(levels.support).toFixed(2)}` : '-'} color="#10b981" />
            <Metric icon={Target} label="Resistance" value={levels.resistance ? `Rs. ${Number(levels.resistance).toFixed(2)}` : '-'} color="#ec4899" />
          </div>

          <div className="mt-3 rounded-lg border border-white/8 bg-white/[0.03] p-2">
            <p className="mb-2 text-[10px] font-semibold text-text-muted">AI REASONING</p>
            <div className="space-y-1.5">
              {(currentSignal.reasons || []).slice(0, 3).map((reason) => (
                <div key={reason} className="flex items-start gap-2 text-[11px] leading-snug text-text-secondary">
                  <Zap size={11} className="mt-0.5 shrink-0 text-neon-cyan" />
                  <span>{reason}</span>
                </div>
              ))}
              {(!currentSignal.reasons || currentSignal.reasons.length === 0) && (
                <p className="text-[11px] text-text-muted">Live reasoning will appear when the stream publishes a signal frame.</p>
              )}
            </div>
          </div>

          <button
            className={`overlay-no-drag mt-3 flex w-full items-center justify-center gap-2 rounded-lg px-3 py-2 text-xs font-bold transition ${
              isReading ? 'bg-neon-red/15 text-neon-red hover:bg-neon-red/20' : 'bg-neon-cyan text-dark-950 hover:brightness-110'
            }`}
            disabled={busy}
            onClick={isReading ? stopReading : startReading}
          >
            {isReading ? <Square size={14} /> : <Play size={14} />}
            {isReading ? 'STOP LIVE READING' : 'START LIVE READING'}
          </button>
        </div>
      </motion.section>
    </div>
  )
}

function Metric({ icon: Icon, label, value, color }) {
  return (
    <div className="rounded-lg border border-white/8 bg-white/[0.03] p-2">
      <div className="mb-1 flex items-center gap-1.5">
        <Icon size={11} style={{ color }} />
        <span className="text-[9px] text-text-muted">{label}</span>
      </div>
      <p className="mono min-h-6 text-[11px] font-semibold leading-tight text-text-primary">{value}</p>
    </div>
  )
}
