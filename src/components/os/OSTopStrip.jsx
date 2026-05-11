import { useEffect, useMemo, useRef, useState } from 'react'
import { Command, LayoutTemplate, Palette, Save, SunMoon, Wifi, WifiOff, Gauge, Cpu, Clock, MonitorUp } from 'lucide-react'
import { useMarketStore, useOSStore, useUIStore } from '../../store'
import ThemePalette from './ThemePalette'

const formatPrice = (p) => p != null ? Number(p).toFixed(2) : null
const formatPercent = (p) => p != null ? `${Number(p) > 0 ? '+' : ''}${Number(p).toFixed(2)}%` : null
const isDesktopRuntime = () => typeof window !== 'undefined' && Boolean(window.neuroTrade?.openOverlay)

function TickerPrint({ stock }) {
  const previous = useRef(stock.price)
  const [flash, setFlash] = useState(null)
  const isUp = stock.change > 0
  const isDown = stock.change < 0

  useEffect(() => {
    if (stock.price !== previous.current) {
      setFlash(stock.price > previous.current ? 'flash-up' : 'flash-down')
      previous.current = stock.price
      const timeout = window.setTimeout(() => setFlash(null), 500)
      return () => window.clearTimeout(timeout)
    }
  }, [stock.price])

  return (
    <button
      className={`os-ticker-item ${flash || ''} ${isUp ? 'up' : isDown ? 'down' : ''}`}
      onClick={() => useOSStore.getState().spawnWindow('chart', { symbol: stock.symbol })}
    >
      <span className="ticker-symbol">{stock.symbol}</span>
      <span className="ticker-price mono">{formatPrice(stock.price) || '—'}</span>
      <span className={`ticker-change mono ${isUp ? 'up' : 'down'}`}>{formatPercent(stock.change) || '0.00%'}</span>
    </button>
  )
}

export default function OSTopStrip() {
  const { watchlist } = useMarketStore()
  const { backendConnected } = useUIStore()
  const {
    setCommandPaletteOpen,
    cycleTheme,
    saveWorkspacePreset,
    workspacePresets,
    loadWorkspacePreset,
    activeWorkspaceId,
    exportWorkspaceBundle,
    importWorkspaceBundle,
  } = useOSStore()
  const [themeOpen, setThemeOpen] = useState(false)
  const [currentTime, setCurrentTime] = useState(new Date())

  useEffect(() => {
    const clockInterval = setInterval(() => setCurrentTime(new Date()), 1000)
    return () => clearInterval(clockInterval)
  }, [])

  const symbols = watchlist
  const loop = symbols.length > 0 ? [...symbols, ...symbols, ...symbols] : []
  const presets = useMemo(() => Object.values(workspacePresets), [workspacePresets])

  const handleExportWorkspace = () => {
    const blob = new Blob([exportWorkspaceBundle()], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = 'neurotrade-workspaces.json'
    anchor.click()
    URL.revokeObjectURL(url)
  }

  const launchAIOverlay = () => {
    window.neuroTrade?.openOverlay?.()
  }

  return (
    <>
      {/* Primary Market Strip */}
      <div className="os-top-strip">
        <div className={`os-connection-status ${backendConnected ? 'online' : 'offline'}`}>
          <span className="connection-orb" />
          {backendConnected ? <Wifi size={12} /> : <WifiOff size={12} />}
          <span className="mono">{backendConnected ? 'LIVE' : 'SYNC'}</span>
        </div>

        <div className="os-ticker-marquee">
          <div className="os-ticker-track">
            {loop.length > 0
              ? loop.map((stock, index) => (
                  <TickerPrint key={`${stock.symbol}-${index}`} stock={stock} />
                ))
              : <span className="mono ticker-symbol">SYNCING ONLINE MARKET DATA</span>}
          </div>
        </div>

        <div className="os-strip-metrics">
          <div className="strip-metric" title="Market API">
            <Gauge size={11} />
            <span className={`mono ${backendConnected ? 'text-good' : 'text-warning'}`}>{backendConnected ? 'ONLINE' : 'SYNC'}</span>
          </div>
          <div className="strip-metric" title="Live Symbols">
            <Cpu size={11} />
            <span className="mono text-accent">{watchlist.length}</span>
          </div>
          <div className="strip-metric clock" title="Market Time">
            <Clock size={11} />
            <span className="mono">{currentTime.toLocaleTimeString('en-IN', { hour12: false })}</span>
          </div>
        </div>
      </div>

      {/* Command Bar */}
      <div className="os-command-bar glass">
        <div className="workspace-preset-group">
          <LayoutTemplate size={13} />
          <select value={activeWorkspaceId} onChange={(e) => loadWorkspacePreset(e.target.value)}>
            {presets.map((preset) => (
              <option key={preset.id} value={preset.id}>{preset.name}</option>
            ))}
          </select>
          <button className="btn-cmd" onClick={() => saveWorkspacePreset(`WS-${Date.now().toString().slice(-4)}`)} title="Save workspace">
            <Save size={12} />
          </button>
        </div>

        <div className="command-actions">
          {isDesktopRuntime() && (
            <button className="btn-cmd overlay-launch" onClick={launchAIOverlay} title="Launch native AI overlay">
              <MonitorUp size={12} /> <span>Launch AI Overlay</span>
            </button>
          )}
          <button className="btn-cmd" onClick={() => setThemeOpen(v => !v)}>
            <Palette size={12} /> <span>Themes</span>
          </button>
          <button className="btn-cmd" onClick={cycleTheme}>
            <SunMoon size={12} />
          </button>
          <button className="btn-cmd primary" onClick={() => setCommandPaletteOpen(true)}>
            <Command size={12} /> <span>Command</span> <kbd className="mono">⌘K</kbd>
          </button>
        </div>
      </div>

      <ThemePalette open={themeOpen} onClose={() => setThemeOpen(false)} />
    </>
  )
}
