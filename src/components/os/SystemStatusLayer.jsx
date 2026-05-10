import { useState, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Server, Activity, ShieldCheck, Database, Cpu, Wifi } from 'lucide-react'
import { useUIStore } from '../../store'

export default function SystemStatusLayer() {
  const { backendConnected } = useUIStore()
  const [showStatus, setShowStatus] = useState(false)
  
  useEffect(() => {
    // Show status layer briefly on mount or connection change
    setShowStatus(true)
    const timeout = setTimeout(() => setShowStatus(false), 4000)
    return () => clearTimeout(timeout)
  }, [backendConnected])

  if (!showStatus) return null

  return (
    <AnimatePresence>
      <motion.div
        className="system-status-layer"
        initial={{ opacity: 0, y: -20 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -20 }}
        transition={{ type: 'spring', stiffness: 300, damping: 25 }}
      >
        <div className="status-grid">
          <div className="status-item">
            <Server size={14} className={backendConnected ? 'text-neon-green' : 'text-neon-orange'} />
            <span className="mono">MARKET DATA</span>
            <span className={`status-badge ${backendConnected ? 'online' : 'offline'}`}>
              {backendConnected ? 'STREAMING' : 'CONNECTING'}
            </span>
          </div>
          <div className="status-item">
            <Cpu size={14} className="text-neon-cyan" />
            <span className="mono">AI ENGINE</span>
            <span className="status-badge online">ONLINE</span>
          </div>
          <div className="status-item">
            <ShieldCheck size={14} className="text-neon-green" />
            <span className="mono">SECURITY</span>
            <span className="status-badge online">ACTIVE</span>
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  )
}
