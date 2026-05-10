import { useState, useEffect, useRef, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Search, Command, Target, Zap, BookOpen, Activity,
  BarChart2, LineChart, DollarSign, Bot, Gauge, Crosshair,
  Settings, Palette, SunMoon, LayoutDashboard, Layers,
  ArrowRight, PieChart, Globe
} from 'lucide-react'
import { useOSStore } from '../../store'

const ALL_COMMANDS = [
  { id: 'scanner', label: 'Open AI Scanner', desc: 'Alpha Hunter — detect breakouts & patterns', icon: Target, group: 'Windows', action: 'spawn', type: 'scanner' },
  { id: 'signals', label: 'Open Signal Intelligence', desc: 'Neural Signal Feed stream', icon: Zap, group: 'Windows', action: 'spawn', type: 'signals' },
  { id: 'news', label: 'Open News Intelligence', desc: 'AI-powered narrative engine', icon: BookOpen, group: 'Windows', action: 'spawn', type: 'news' },
  { id: 'sentiment', label: 'Open Sentiment Engine', desc: 'Fear/Greed & market pulse', icon: Gauge, group: 'Windows', action: 'spawn', type: 'sentiment' },
  { id: 'terminal', label: 'Open Trade Terminal', desc: 'Paper trading workspace', icon: DollarSign, group: 'Windows', action: 'spawn', type: 'terminal' },
  { id: 'watchlist', label: 'Open Watchlist', desc: 'Live market watchlist', icon: Crosshair, group: 'Windows', action: 'spawn', type: 'watchlist' },
  { id: 'copilot', label: 'Open AI Assistant', desc: 'Trading AI copilot', icon: Bot, group: 'Windows', action: 'spawn', type: 'copilot' },
  { id: 'opportunities', label: 'Open Opportunities', desc: 'Market opportunity radar', icon: Activity, group: 'Windows', action: 'spawn', type: 'opportunities' },
  { id: 'chart-reliance', label: 'Chart: RELIANCE', desc: 'Open TradingView chart', icon: LineChart, group: 'Charts', action: 'chart', symbol: 'RELIANCE.NS' },
  { id: 'chart-btc', label: 'Chart: BTCUSDT', desc: 'Open Bitcoin chart', icon: LineChart, group: 'Charts', action: 'chart', symbol: 'BTCUSDT' },
  { id: 'chart-nifty', label: 'Chart: NIFTY50', desc: 'Open Nifty 50 chart', icon: LineChart, group: 'Charts', action: 'chart', symbol: 'NSE:NIFTY' },
  { id: 'chart-tcs', label: 'Chart: TCS', desc: 'Open TCS chart', icon: LineChart, group: 'Charts', action: 'chart', symbol: 'TCS.NS' },
  { id: 'cycle-theme', label: 'Cycle Theme', desc: 'Switch to next theme', icon: SunMoon, group: 'System', action: 'theme' },
  { id: 'open-themes', label: 'Theme Gallery', desc: 'Browse all themes', icon: Palette, group: 'System', action: 'themes' },
  { id: 'reset-workspace', label: 'Reset Workspace', desc: 'Restore default layout', icon: LayoutDashboard, group: 'System', action: 'reset' },
  { id: 'save-workspace', label: 'Save Workspace', desc: 'Save current layout', icon: Layers, group: 'System', action: 'save' },
]

export default function CommandPalette() {
  const { commandPaletteOpen, setCommandPaletteOpen, spawnWindow, cycleTheme, resetWorkspace, saveWorkspacePreset } = useOSStore()
  const [query, setQuery] = useState('')
  const [selectedIndex, setSelectedIndex] = useState(0)
  const inputRef = useRef(null)

  const filtered = useMemo(() => {
    if (!query.trim()) return ALL_COMMANDS
    const q = query.toLowerCase()
    return ALL_COMMANDS.filter(cmd =>
      cmd.label.toLowerCase().includes(q) ||
      cmd.desc.toLowerCase().includes(q) ||
      cmd.group.toLowerCase().includes(q)
    )
  }, [query])

  const grouped = useMemo(() => {
    const groups = {}
    filtered.forEach(cmd => {
      if (!groups[cmd.group]) groups[cmd.group] = []
      groups[cmd.group].push(cmd)
    })
    return groups
  }, [filtered])

  useEffect(() => {
    if (commandPaletteOpen && inputRef.current) {
      setTimeout(() => inputRef.current?.focus(), 100)
    }
    if (!commandPaletteOpen) {
      setQuery('')
      setSelectedIndex(0)
    }
  }, [commandPaletteOpen])

  useEffect(() => {
    setSelectedIndex(0)
  }, [query])

  const executeCommand = (cmd) => {
    if (cmd.action === 'spawn') spawnWindow(cmd.type, { title: cmd.label.replace('Open ', '') })
    if (cmd.action === 'chart') spawnWindow('chart', { symbol: cmd.symbol })
    if (cmd.action === 'theme') cycleTheme()
    if (cmd.action === 'reset') resetWorkspace()
    if (cmd.action === 'save') saveWorkspacePreset(`WS-${Date.now().toString().slice(-4)}`)
    setCommandPaletteOpen(false)
  }

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') setCommandPaletteOpen(false)
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setSelectedIndex(prev => Math.min(prev + 1, filtered.length - 1))
    }
    if (e.key === 'ArrowUp') {
      e.preventDefault()
      setSelectedIndex(prev => Math.max(prev - 1, 0))
    }
    if (e.key === 'Enter' && filtered[selectedIndex]) {
      executeCommand(filtered[selectedIndex])
    }
  }

  if (!commandPaletteOpen) return null

  return (
    <motion.div
      className="command-overlay"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      onClick={() => setCommandPaletteOpen(false)}
    >
      <motion.div
        className="command-palette"
        initial={{ opacity: 0, scale: 0.95, y: -20 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        transition={{ type: 'spring', stiffness: 400, damping: 30 }}
        onClick={e => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="command-search">
          <Search size={16} />
          <input
            ref={inputRef}
            value={query}
            onChange={e => setQuery(e.target.value)}
            placeholder="Search commands, charts, windows..."
          />
          <kbd className="mono">ESC</kbd>
        </div>

        <div className="command-results">
          {Object.entries(grouped).map(([group, commands]) => (
            <div key={group} className="command-group">
              <div className="command-group-label mono">{group}</div>
              {commands.map((cmd) => {
                const Icon = cmd.icon
                const globalIdx = filtered.indexOf(cmd)
                const isSelected = globalIdx === selectedIndex
                return (
                  <button
                    key={cmd.id}
                    className={`command-item ${isSelected ? 'selected' : ''}`}
                    onClick={() => executeCommand(cmd)}
                    onMouseEnter={() => setSelectedIndex(globalIdx)}
                  >
                    <Icon size={15} />
                    <div className="command-item-text">
                      <span className="command-item-label">{cmd.label}</span>
                      <span className="command-item-desc">{cmd.desc}</span>
                    </div>
                    <ArrowRight size={12} className="command-item-arrow" />
                  </button>
                )
              })}
            </div>
          ))}
          {filtered.length === 0 && (
            <div className="command-empty">
              <span>No commands found for "{query}"</span>
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  )
}
