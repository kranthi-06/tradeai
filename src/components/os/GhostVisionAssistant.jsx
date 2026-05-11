import { useEffect, useState } from 'react'
import { Camera, Eye, ScanLine, SquareActivity } from 'lucide-react'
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
      : await startVisionReading({ mode: 'active_window', stream_interval_seconds: 0.25, ocr_interval_frames: 2, yolo_interval_frames: 3 })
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
