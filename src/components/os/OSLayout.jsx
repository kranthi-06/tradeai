import { Activity, Bot, BrainCircuit, Crosshair, RotateCcw, Search, TerminalSquare } from 'lucide-react'
import { motion } from 'framer-motion'
import { getBackendDiagnostics } from '../../services/api'
import { useOSStore, useSignalStore, useUIStore } from '../../store'
import GhostVisionAssistant from './GhostVisionAssistant'
import LiquidityStrip from './LiquidityStrip'
import MarketPulseProvider from './MarketPulseProvider'
import WindowManager from './WindowManager'

const launchers = [
  { type: 'chart', label: 'Chart', icon: Activity, symbol: 'BTCUSDT' },
  { type: 'signals', label: 'Neural', icon: BrainCircuit, id: 'neural-feed' },
  { type: 'watchlist', label: 'Matrix', icon: TerminalSquare, id: 'watchlist-matrix' },
  { type: 'opportunities', label: 'Radar', icon: Crosshair, id: 'opportunity-radar' },
  { type: 'copilot', label: 'Copilot', icon: Bot, id: 'ai-copilot' },
]

const spring = { type: 'spring', stiffness: 300, damping: 30 }

export default function OSLayout() {
  const { backendConnected } = useUIStore()
  const { streamStatus } = useSignalStore()
  const { spawnWindow, resetWorkspace } = useOSStore()
  const backend = getBackendDiagnostics()

  return (
    <div className="os-root">
      <MarketPulseProvider />
      <div className="os-abyss" aria-hidden="true">
        <div className="os-grid" />
        <div className="os-scanline" />
      </div>

      <LiquidityStrip />

      <header className="os-command-bar glass-strong">
        <div className="os-brand">
          <span className="os-brand-mark">N</span>
          <div>
            <p className="mono text-[10px] uppercase text-neon-cyan">NEUROTRADE AI</p>
            <h1>Market OS</h1>
          </div>
        </div>

        <div className="os-command-search">
          <Search size={14} />
          <span>Spawn symbol window, inspect AI signal, execute liquidity scan</span>
        </div>

        <div className="os-connectivity">
          <span className={`os-socket ${backendConnected ? 'online' : 'offline'}`} />
          <span className="mono">{backendConnected ? 'BACKEND ONLINE' : 'BACKEND OFFLINE'}</span>
          <span className="mono text-text-muted">WS/{streamStatus.toUpperCase()}</span>
          <span className="os-backend-url" title={backend.apiBase}>{backend.backendOrigin}</span>
        </div>
      </header>

      <WindowManager />
      <GhostVisionAssistant />

      <motion.nav className="os-dock glass" initial={{ y: 28, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={spring}>
        {launchers.map((item) => {
          const Icon = item.icon
          return (
            <button
              key={item.type}
              type="button"
              className="os-dock-button"
              title={item.label}
              onClick={() => spawnWindow(item.type, { id: item.id, symbol: item.symbol })}
            >
              <Icon size={18} />
              <span>{item.label}</span>
            </button>
          )
        })}
        <button type="button" className="os-dock-button" title="Reset workspace" onClick={resetWorkspace}>
          <RotateCcw size={18} />
          <span>Reset</span>
        </button>
      </motion.nav>
    </div>
  )
}
