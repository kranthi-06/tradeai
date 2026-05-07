import { useEffect, useMemo, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  Cpu,
  Eye,
  FileImage,
  Gauge,
  Layers,
  Play,
  Radar,
  ScanLine,
  Square,
  Upload,
  Zap,
} from 'lucide-react'
import { apiRequest, getApiBase, shouldUseDemoStreamFallback } from '../services/api'
import { useLiveSignalStream } from '../hooks/useLiveSignalStream'
import { normalizeSignalPayload } from '../services/normalizers'
import { useSignalStore } from '../store'

const pipeline = [
  { label: 'Screen Capture', icon: Camera },
  { label: 'OpenCV', icon: ScanLine },
  { label: 'YOLOv8 Vision', icon: Eye },
  { label: 'Pattern Engine', icon: Layers },
  { label: 'AI Scoring', icon: Cpu },
  { label: 'Overlay Signal', icon: Zap },
]

export default function LiveVisionPanel() {
  const inputRef = useRef(null)
  const [isReading, setIsReading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [analysis, setAnalysis] = useState(null)
  const [error, setError] = useState('')
  const [runtimeStatus, setRuntimeStatus] = useState(null)
  const currentSignal = useSignalStore((state) => state.currentSignal)
  const addSignalTick = useSignalStore((state) => state.addSignalTick)

  useLiveSignalStream('vision', isReading)

  const signalColor = currentSignal.signal === 'BUY' ? '#10b981' : currentSignal.signal === 'SELL' ? '#ef4444' : '#f59e0b'
  const detectedPatterns = useMemo(() => currentSignal.candlePatterns?.length ? currentSignal.candlePatterns : ['Awaiting chart frame'], [currentSignal])

  useEffect(() => {
    let disposed = false

    apiRequest('/api/v1/vision/status')
      .then((status) => {
        if (!disposed) setIsReading(Boolean(status.active))
        if (!disposed) setRuntimeStatus(status)
      })
      .catch(() => {
        if (disposed) return
        if (shouldUseDemoStreamFallback()) {
          setRuntimeStatus({
            capabilities: {
              screen_capture: false,
              custom_weights: false,
              model_file: { name: 'browser demo stream' },
            },
          })
        } else {
          setError('Backend unavailable. Start the FastAPI service for real screen capture.')
        }
      })

    const unsubscribe = window.neuroTrade?.onLiveReadingState?.((payload) => {
      setIsReading(Boolean(payload?.isReading))
      if (payload?.status) setRuntimeStatus(payload.status)
    })

    return () => {
      disposed = true
      unsubscribe?.()
    }
  }, [])

  async function toggleReading() {
    setBusy(true)
    setError('')
    try {
      if (isReading) {
        if (window.neuroTrade?.stopLiveReading) {
          setRuntimeStatus(await window.neuroTrade.stopLiveReading())
        } else {
          setRuntimeStatus(await apiRequest('/api/v1/vision/stop', { method: 'POST' }))
        }
        setIsReading(false)
      } else {
        if (window.neuroTrade?.startLiveReading) {
          setRuntimeStatus(await window.neuroTrade.startLiveReading())
        } else {
          setRuntimeStatus(await apiRequest('/api/v1/vision/start', { method: 'POST', body: JSON.stringify({ mode: 'screen' }) }))
        }
        setIsReading(true)
      }
    } catch (err) {
      setError('Backend unavailable. The UI stream will keep using simulated telemetry.')
      setIsReading((value) => !value)
    } finally {
      setBusy(false)
    }
  }

  async function analyzeUpload(event) {
    const file = event.target.files?.[0]
    if (!file) return

    setBusy(true)
    setError('')
    const formData = new FormData()
    formData.append('file', file)

    try {
      const response = await fetch(`${getApiBase()}/api/v1/vision/analyze-upload`, {
        method: 'POST',
        body: formData,
      })
      if (!response.ok) throw new Error(await response.text())
      const payload = await response.json()
      setAnalysis(payload)
      addSignalTick(normalizeSignalPayload(payload))
    } catch (err) {
      setError(err.message || 'Screenshot analysis failed')
    } finally {
      setBusy(false)
      event.target.value = ''
    }
  }

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
      <section className="card p-4 xl:col-span-7">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-text-secondary">Universal Chart Vision Reader</h3>
            <p className="text-[11px] text-text-muted">TradingView, broker terminals, browser charts, and uploaded screenshots</p>
          </div>
          <div className={`flex items-center gap-1.5 rounded-lg px-2 py-1 ${isReading ? 'bg-neon-green/10 text-neon-green' : 'bg-neon-orange/10 text-neon-orange'}`}>
            <Radar size={12} />
            <span className="mono text-[10px] font-bold">{isReading ? 'SCANNING' : 'STANDBY'}</span>
          </div>
        </div>

        <div className="relative overflow-hidden rounded-lg border border-neon-cyan/15 bg-dark-900/80 p-4">
          <motion.div
            className="pointer-events-none absolute inset-x-0 top-0 h-px bg-neon-cyan"
            animate={{ y: isReading ? [0, 360, 0] : 0, opacity: isReading ? [0.2, 0.9, 0.2] : 0.2 }}
            transition={{ duration: 4, repeat: Infinity, ease: 'linear' }}
          />

          <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
            {pipeline.map((step, index) => {
              const Icon = step.icon
              return (
                <motion.div
                  key={step.label}
                  className="rounded-lg border border-white/6 bg-white/[0.03] p-3"
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: index * 0.05 }}
                >
                  <div className="mb-3 flex items-center justify-between">
                    <Icon size={16} className="text-neon-cyan" />
                    <CheckCircle2 size={13} className={isReading || index < 2 ? 'text-neon-green' : 'text-text-muted'} />
                  </div>
                  <p className="text-xs font-semibold text-text-primary">{step.label}</p>
                  <p className="mono mt-1 text-[10px] text-text-muted">{isReading ? 'ACTIVE' : 'READY'}</p>
                </motion.div>
              )
            })}
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-3">
            <VisionMetric label="Candle Patterns" value={detectedPatterns.join(', ')} icon={Eye} color="#00f0ff" />
            <VisionMetric label="Breakout Alert" value={currentSignal.breakoutAlert} icon={AlertTriangle} color="#f59e0b" />
            <VisionMetric label="Momentum" value={`${currentSignal.momentumStrength}%`} icon={Gauge} color="#10b981" />
          </div>

          <div className="mt-3 grid grid-cols-1 gap-2 md:grid-cols-3">
            <RuntimeChip label="Bridge" value={window.neuroTrade ? 'Electron' : 'Browser'} active={Boolean(window.neuroTrade)} />
            <RuntimeChip label="Capture" value={runtimeStatus?.capabilities?.screen_capture ? 'Desktop' : 'Fallback'} active={runtimeStatus?.capabilities?.screen_capture} />
            <RuntimeChip label="YOLO Model" value={runtimeStatus?.capabilities?.model_file?.name || 'Pending'} active={runtimeStatus?.capabilities?.custom_weights} />
          </div>

          {error && (
            <div className="mt-3 rounded-lg border border-neon-orange/20 bg-neon-orange/10 px-3 py-2 text-xs text-neon-orange">
              {error}
            </div>
          )}
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            className={`flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-bold transition ${isReading ? 'bg-neon-red/15 text-neon-red' : 'bg-neon-cyan text-dark-950'}`}
            disabled={busy}
            onClick={toggleReading}
          >
            {isReading ? <Square size={14} /> : <Play size={14} />}
            {isReading ? 'STOP LIVE READING' : 'START LIVE READING'}
          </button>
          <button className="btn-ghost flex items-center gap-2 text-xs" onClick={() => inputRef.current?.click()} disabled={busy}>
            <Upload size={14} />
            Upload Screenshot
          </button>
          <input ref={inputRef} className="hidden" type="file" accept="image/*" onChange={analyzeUpload} />
        </div>
      </section>

      <section className="card p-4 xl:col-span-5">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-text-secondary">Live Overlay Output</h3>
          <span className="mono text-[10px] text-text-muted">{new Date(currentSignal.updatedAt).toLocaleTimeString('en-IN')}</span>
        </div>

        <div className="rounded-lg border p-4" style={{ background: `${signalColor}12`, borderColor: `${signalColor}40` }}>
          <div className="flex items-center justify-between">
            <div>
              <p className="display text-3xl font-bold" style={{ color: signalColor }}>{currentSignal.signal}</p>
              <p className="text-xs text-text-secondary">{currentSignal.trend} trend / {currentSignal.trendStrength}% strength</p>
            </div>
            <div className="text-right">
              <p className="display text-3xl font-bold" style={{ color: signalColor }}>{currentSignal.confidence}%</p>
              <p className="mono text-[10px] text-text-muted">CONFIDENCE</p>
            </div>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-3 gap-2">
          <Level label="Entry" value={currentSignal.entryPrice} color="#00f0ff" />
          <Level label="Stop" value={currentSignal.stopLoss} color="#ef4444" />
          <Level label="Target" value={currentSignal.takeProfit} color="#10b981" />
        </div>

        <div className="mt-4">
          <h4 className="mb-2 text-xs font-semibold text-text-secondary">Explainable AI</h4>
          <div className="space-y-2">
            {currentSignal.reasons.slice(0, 5).map((reason) => (
              <div key={reason} className="flex items-start gap-2 rounded-lg bg-white/[0.03] p-2 text-xs text-text-secondary">
                <Zap size={12} className="mt-0.5 shrink-0 text-neon-cyan" />
                <span>{reason}</span>
              </div>
            ))}
          </div>
        </div>

        {analysis?.vision && (
          <div className="mt-4 rounded-lg border border-white/6 bg-white/[0.03] p-3">
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold text-text-secondary">
              <FileImage size={13} />
              Uploaded Screenshot Analysis
            </div>
            <p className="text-xs text-text-muted">{analysis.vision.summary}</p>
          </div>
        )}
      </section>
    </div>
  )
}

function VisionMetric({ icon: Icon, label, value, color }) {
  return (
    <div className="rounded-lg border border-white/6 bg-white/[0.03] p-3">
      <div className="mb-2 flex items-center gap-2">
        <Icon size={14} style={{ color }} />
        <span className="text-[10px] text-text-muted">{label}</span>
      </div>
      <p className="text-xs font-semibold leading-snug text-text-primary">{value || '-'}</p>
    </div>
  )
}

function RuntimeChip({ label, value, active }) {
  return (
    <div className={`rounded-lg border px-3 py-2 ${active ? 'border-neon-green/20 bg-neon-green/10' : 'border-white/6 bg-white/[0.03]'}`}>
      <p className="text-[9px] font-semibold uppercase text-text-muted">{label}</p>
      <p className={`mono mt-0.5 text-[11px] font-bold ${active ? 'text-neon-green' : 'text-text-secondary'}`}>{value}</p>
    </div>
  )
}

function Level({ label, value, color }) {
  return (
    <div className="rounded-lg border border-white/6 bg-white/[0.03] p-3 text-center">
      <p className="text-[10px] text-text-muted">{label}</p>
      <p className="mono text-xs font-bold" style={{ color }}>{value ? `Rs. ${Number(value).toFixed(2)}` : '-'}</p>
    </div>
  )
}
