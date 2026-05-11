import { lazy, memo, Suspense, useEffect, useMemo, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { useOSStore } from '../../store'
import MarketPulseProvider from './MarketPulseProvider'
import WindowManager from './WindowManager'
import OSSidebar from './OSSidebar'
import OSTopStrip from './OSTopStrip'
import CentralSignalStream from './CentralSignalStream'
import SystemStatusLayer from './SystemStatusLayer'
import { Terminal, Shield, Cpu, Activity, Zap } from 'lucide-react'

const GhostVisionAssistant = lazy(() => import('./GhostVisionAssistant'))
const CommandPalette = lazy(() => import('./CommandPalette'))

function isDesktopRuntime() {
  return typeof window !== 'undefined' && Boolean(window.neuroTrade)
}

// System Boot Sequence Overlay
const PARTICLES = Array.from({ length: 14 }).map((_, index) => ({
  id: index,
  x: `${8 + ((index * 17) % 86)}%`,
  y: `${10 + ((index * 29) % 78)}%`,
}))

const BootSequence = memo(function BootSequence({ onComplete }) {
  const [step, setStep] = useState(0)

  const steps = useMemo(() => [
    { label: 'INITIALIZING NEURO CORE...', icon: Cpu },
    { label: 'ESTABLISHING SECURE CONNECTION...', icon: Shield },
    { label: 'LOADING AI MODELS...', icon: Zap },
    { label: 'SYNCING MARKET DATA...', icon: Activity },
    { label: 'SYSTEM ONLINE', icon: Terminal, color: '#22c55e' }
  ], [])

  useEffect(() => {
    let currentStep = 0
    const interval = setInterval(() => {
      currentStep++
      if (currentStep < steps.length) {
        setStep(currentStep)
      } else {
        clearInterval(interval)
        setTimeout(onComplete, 800)
      }
    }, 160)
    return () => clearInterval(interval)
  }, [onComplete, steps.length])

  const CurrentIcon = steps[step].icon

  return (
    <motion.div 
      className="boot-sequence"
      initial={{ opacity: 1 }}
      exit={{ opacity: 0, scale: 1.05 }}
      transition={{ duration: 0.8, ease: 'easeInOut' }}
    >
      <div className="boot-container">
        <motion.div 
          className="boot-icon"
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          key={step}
        >
          <CurrentIcon size={48} color={steps[step].color || '#00f0ff'} />
        </motion.div>
        <div className="boot-logs">
          {steps.slice(0, step + 1).map((s, i) => (
            <motion.div 
              key={i} 
              className="boot-log-line mono"
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
            >
              <span className="boot-timestamp">[{new Date().toISOString().substring(11, 23)}]</span>
              <span style={{ color: s.color || 'var(--text-secondary)' }}>{s.label}</span>
            </motion.div>
          ))}
        </div>
      </div>
    </motion.div>
  )
})

export default function OSLayout() {
  const [collapsed, setCollapsed] = useState(false)
  const [booting, setBooting] = useState(true)
  const mode = useOSStore((state) => state.mode)

  useEffect(() => {
    const root = document.documentElement
    let frame = null
    const updatePointerLight = (event) => {
      if (frame) return
      frame = window.requestAnimationFrame(() => {
        root.style.setProperty('--cursor-x', `${event.clientX}px`)
        root.style.setProperty('--cursor-y', `${event.clientY}px`)
        frame = null
      })
    }

    window.addEventListener('pointermove', updatePointerLight, { passive: true })
    return () => {
      if (frame) window.cancelAnimationFrame(frame)
      window.removeEventListener('pointermove', updatePointerLight)
    }
  }, [])

  return (
    <div className="os-root">
      <AnimatePresence>
        {booting && <BootSequence onComplete={() => setBooting(false)} />}
      </AnimatePresence>

      {!booting && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 1 }}
          style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column' }}
        >
          <MarketPulseProvider />
          
          {/* Background cinematic effects */}
          <div className="os-cinematic-bg" aria-hidden="true">
            <div className="bg-glow blue-glow" />
            <div className="bg-glow cyan-glow" />
            <div className="bg-glow violet-glow" />
            <div className="ambient-horizon" />
            <div className="ambient-light-field" />
            <div className="os-grid" />
            <div className="ambient-noise" />
            <div className="ambient-particle-field">
              {PARTICLES.map((particle) => (
                <span
                  key={particle.id}
                  style={{
                    '--i': particle.id,
                    '--x': particle.x,
                    '--y': particle.y,
                  }}
                />
              ))}
            </div>
          </div>

          <SystemStatusLayer />
          <OSTopStrip />

          <div className="os-main-layout">
            <OSSidebar collapsed={collapsed} setCollapsed={setCollapsed} />
            
            <main className={`os-workspace ${collapsed ? 'expanded' : ''} mode-${mode}`}>
              <CentralSignalStream />
              <WindowManager />
            </main>
          </div>

          <Suspense fallback={null}>
            {isDesktopRuntime() && <GhostVisionAssistant />}
            <CommandPalette />
          </Suspense>
        </motion.div>
      )}
    </div>
  )
}
