import { useEffect, useState } from 'react'
import { Camera, Eye, MonitorUp, ScanLine, SquareActivity } from 'lucide-react'
import { motion } from 'framer-motion'
import { analyzeVisionSnapshot, fetchVisionStatus, startVisionReading, stopVisionReading } from '../../services/api'
import { useOSStore } from '../../store'

const spring = { type: 'spring', stiffness: 300, damping: 30 }

export default function GhostVisionAssistant() {
  const { visionDocked, setVisionDocked } = useOSStore()
  const [status, setStatus] = useState(null)
  const [busy, setBusy] = useState(false)
  const [snapshot, setSnapshot] = useState(null)

  useEffect(() => {
    let alive = true
    fetchVisionStatus().then((data) => {
      if (alive) setStatus(data)
    })
    return () => {
      alive = false
    }
  }, [])

  async function toggleVision() {
    setBusy(true)
    const running = status?.running || status?.active
    const next = running
      ? await stopVisionReading()
      : await startVisionReading({ mode: 'screen', symbol: 'RELIANCE.NS', timeframe: '1m', stream_interval_seconds: 1 })
    const fresh = await fetchVisionStatus()
    setStatus(fresh || next)
    setBusy(false)
  }

  async function scanSnapshot() {
    setBusy(true)
    const result = await analyzeVisionSnapshot()
    setSnapshot(result)
    setBusy(false)
  }

  async function openFloatingHud() {
    if (window.neuroTrade?.openOverlay) {
      await window.neuroTrade.openOverlay()
      return
    }

    window.open(
      `${window.location.origin}${window.location.pathname}?overlay=1`,
      'ghost-vision-hud',
      'popup=yes,width=410,height=720,resizable=yes,noopener=no'
    )
  }

  const active = status?.running || status?.active

  return (
    <motion.aside
      className={`ghost-vision ${visionDocked ? 'docked' : 'floating'}`}
      initial={{ opacity: 0, y: 28 }}
      animate={{ opacity: 1, y: 0 }}
      transition={spring}
    >
      <div className="ghost-orb">
        <Eye size={18} />
      </div>
      <div className="ghost-copy">
        <p className="mono text-[10px] uppercase text-neon-cyan">Ghost Vision</p>
        <strong>{active ? 'Viewport reader active' : 'YOLO/OpenCV idle'}</strong>
        <span>{snapshot?.signal_payload?.signal || snapshot?.signal?.signal || 'Liquidity sweeps and trend breaks pending scan'}</span>
      </div>
      <div className="ghost-actions">
        <button
          className="ghost-open-hud"
          type="button"
          onClick={openFloatingHud}
          title={window.neuroTrade?.openOverlay ? 'Open desktop floating HUD' : 'Open HUD preview popup'}
        >
          <MonitorUp size={14} />
          <span>Open HUD</span>
        </button>
        <button type="button" onClick={toggleVision} disabled={busy} title={active ? 'Stop live vision' : 'Start live vision'}>
          <Camera size={14} />
        </button>
        <button type="button" onClick={scanSnapshot} disabled={busy} title="Analyze one snapshot">
          <ScanLine size={14} />
        </button>
        <button type="button" onClick={() => setVisionDocked(!visionDocked)} title="Toggle HUD dock">
          <SquareActivity size={14} />
        </button>
      </div>
    </motion.aside>
  )
}
