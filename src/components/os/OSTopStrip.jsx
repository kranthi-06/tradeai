import { useEffect, useMemo, useRef, useState } from 'react'
import { Command, LayoutTemplate, PanelsTopLeft, Palette, Save, SunMoon } from 'lucide-react'
import { useMarketStore, useOSStore, useUIStore } from '../../store'
import ThemePalette from './ThemePalette'

const formatPrice = (p) => p != null ? Number(p).toFixed(2) : null
const formatPercent = (p) => p != null ? `${Number(p) > 0 ? '+' : ''}${Number(p).toFixed(2)}%` : null

const fallbackSymbols = [
  { symbol: 'RELIANCE', name: 'Reliance', price: 2954.20, change: 1.2 },
  { symbol: 'NIFTY50', name: 'Nifty 50', price: 22450.10, change: 0.8 },
  { symbol: 'BTCUSDT', name: 'Bitcoin', price: 68500.00, change: -1.5 },
  { symbol: 'HDFCBANK', name: 'HDFC Bank', price: 1640.45, change: 0.5 },
  { symbol: 'INFY', name: 'Infosys', price: 1480.90, change: -0.3 },
  { symbol: 'TCS', name: 'TCS', price: 3950.25, change: 2.1 },
  { symbol: 'EURUSD', name: 'EUR/USD', price: 1.0850, change: 0.1 },
]

const panelOptions = [
  { label: 'Watchlist', type: 'watchlist' },
  { label: 'Live News', type: 'news' },
  { label: 'AI Assistant', type: 'assistant' },
  { label: 'Alert Center', type: 'alerts' },
  { label: 'Market Depth', type: 'depth' },
  { label: 'Pattern Detection', type: 'patterns' },
  { label: 'Terminal Console', type: 'console' },
  { label: 'AI Chat', type: 'chat' },
  { label: 'Trade Execution', type: 'execution' },
  { label: 'System Monitor', type: 'monitor' },
]

function TickerPrint({ stock }) {
  const previous = useRef(stock.price)
  const [flash, setFlash] = useState(null)
  
  const isUp = stock.change > 0
  const isDown = stock.change < 0

  useEffect(() => {
    if (stock.price !== previous.current) {
      setFlash(stock.price > previous.current ? 'up' : 'down')
      previous.current = stock.price
      const timeout = window.setTimeout(() => setFlash(null), 420)
      return () => window.clearTimeout(timeout)
    }
  }, [stock.price])

  return (
    <button
      className={`os-ticker-item ${flash || ''} ${isUp ? 'up' : isDown ? 'down' : ''}`}
      onClick={() => useOSStore.getState().spawnWindow('chart', { symbol: stock.symbol })}
    >
      <span className="ticker-symbol">{stock.symbol}</span>
      <span className="ticker-price">{formatPrice(stock.price) || 'SYNC'}</span>
      <span className="ticker-change">{formatPercent(stock.change) || '0.00%'}</span>
    </button>
  )
}

export default function OSTopStrip() {
  const { watchlist } = useMarketStore()
  const { backendConnected } = useUIStore()
  const {
    setCommandPaletteOpen,
    commandPaletteOpen,
    cycleTheme,
    saveWorkspacePreset,
    workspacePresets,
    loadWorkspacePreset,
    activeWorkspaceId,
    togglePanel,
    exportWorkspaceBundle,
    importWorkspaceBundle,
  } = useOSStore()
  const [themeOpen, setThemeOpen] = useState(false)
  
  const symbols = watchlist.length > 0 ? watchlist : fallbackSymbols
  const loop = [...symbols, ...symbols, ...symbols] // triple for smooth infinite scroll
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

  const handleImportWorkspace = () => {
    const raw = window.prompt('Paste exported workspace JSON')
    if (raw) importWorkspaceBundle(raw)
  }

  return (
    <>
      <div className="os-top-strip">
        <div className={`os-connection-status ${backendConnected ? 'online' : 'offline'}`}>
          <div className="status-indicator" />
          <span className="mono">MARKET SYNC</span>
        </div>
        
        <div className="os-ticker-marquee">
          <div className="os-ticker-track">
            {loop.map((stock, index) => (
              <TickerPrint key={`${stock.symbol}-${index}`} stock={stock} />
            ))}
          </div>
        </div>

        <div className="os-pulse-indicator">
          <span className="mono text-[10px] text-neon-orange">SYSTEM HEAT: 84%</span>
        </div>
      </div>

      <div className="os-command-bar glass">
        <div className="workspace-preset-group">
          <LayoutTemplate size={14} />
          <select value={activeWorkspaceId} onChange={(event) => loadWorkspacePreset(event.target.value)}>
            {presets.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.name}
              </option>
            ))}
          </select>
          <button className="btn-ghost" onClick={() => saveWorkspacePreset(`Workspace ${Date.now().toString().slice(-4)}`)}>
            <Save size={13} />
            Save
          </button>
          <button className="btn-ghost" onClick={handleExportWorkspace}>Export</button>
          <button className="btn-ghost" onClick={handleImportWorkspace}>Import</button>
        </div>
        <div className="command-actions">
          <button className="btn-ghost" onClick={() => setThemeOpen((value) => !value)}>
            <Palette size={13} />
            Themes
          </button>
          <button className="btn-ghost" onClick={cycleTheme}>
            <SunMoon size={13} />
            Cycle
          </button>
          <button className="btn-ghost" onClick={() => togglePanel('news')}>
            <PanelsTopLeft size={13} />
            Panels
          </button>
          <select className="btn-ghost" defaultValue="" onChange={(event) => event.target.value && togglePanel(event.target.value)}>
            <option value="" disabled>Panel Manager</option>
            {panelOptions.map((panel) => (
              <option key={panel.type} value={panel.type}>{panel.label}</option>
            ))}
          </select>
          <button className="btn-ghost" onClick={() => setCommandPaletteOpen(!commandPaletteOpen)}>
            <Command size={13} />
            Command
          </button>
        </div>
      </div>
      <ThemePalette open={themeOpen} onClose={() => setThemeOpen(false)} />
    </>
  )
}
