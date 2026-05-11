import { memo, useState } from 'react'
import { Rnd } from 'react-rnd'
import { Maximize2, Minus, PanelLeft, PanelRight, Square, X, Brain } from 'lucide-react'
import { motion } from 'framer-motion'
import { useOSStore } from '../../store'
import MarketOpportunities from '../MarketOpportunities'
import Watchlist from '../Watchlist'
import AIMarketCopilot from './windows/AIMarketCopilot'
import NeuralSignalFeed from './windows/NeuralSignalFeed'
import TradingViewSurface from './windows/TradingViewSurface'
import LiveNewsEngine from './windows/LiveNewsEngine'
import AIScanner from './windows/AIScanner'
import SentimentEngine from './windows/SentimentEngine'
import TradeTerminal from './windows/TradeTerminal'
import XAIModal from './windows/XAIModal'
import FloatingPanels from './FloatingPanels'

const spring = { type: 'spring', stiffness: 300, damping: 30 }

const WindowContent = memo(function WindowContent({ windowState }) {
  if (windowState.type === 'chart') return <TradingViewSurface symbol={windowState.symbol} />
  if (windowState.type === 'signals') return <NeuralSignalFeed />
  if (windowState.type === 'watchlist') return <Watchlist />
  if (windowState.type === 'opportunities') return <MarketOpportunities />
  if (windowState.type === 'copilot') return <AIMarketCopilot />
  if (windowState.type === 'news') return <LiveNewsEngine />
  if (windowState.type === 'scanner') return <AIScanner />
  if (windowState.type === 'sentiment') return <SentimentEngine />
  if (windowState.type === 'terminal') return <TradeTerminal />
  return <NeuralSignalFeed />
})

const WINDOW_TYPE_COLORS = {
  chart: 'var(--accent-primary)',
  signals: '#8b5cf6',
  watchlist: '#22c55e',
  opportunities: '#f59e0b',
  copilot: '#00f0ff',
  news: '#3b82f6',
  scanner: '#ef4444',
  sentiment: '#ec4899',
  terminal: '#22c55e',
}

export default function WindowManager() {
  const { windows, activeWindowId, focusWindow, updateWindow, minimizeWindow, closeWindow, snapWindow, restoreWindow } = useOSStore()
  const minimizedWindows = windows.filter((item) => item.minimized)
  const [xaiSignal, setXaiSignal] = useState(null)

  return (
    <main className="window-plane">
      {windows.filter((item) => !item.minimized).map((windowState) => {
        const active = activeWindowId === windowState.id
        const ledColor = WINDOW_TYPE_COLORS[windowState.type] || 'var(--accent-primary)'

        return (
          <Rnd
            key={windowState.id}
            bounds=".window-plane"
            size={{ width: windowState.width, height: windowState.height }}
            position={{ x: windowState.x, y: windowState.y }}
            minWidth={320}
            minHeight={240}
            dragHandleClassName="os-window-titlebar"
            style={{ zIndex: windowState.z }}
            onMouseDown={() => focusWindow(windowState.id)}
            onDragStart={() => focusWindow(windowState.id)}
            onDragStop={(_, data) => updateWindow(windowState.id, { x: data.x, y: data.y })}
            onResizeStart={() => focusWindow(windowState.id)}
            onResizeStop={(_, __, ref, ___, position) =>
              updateWindow(windowState.id, {
                width: ref.offsetWidth,
                height: ref.offsetHeight,
                x: position.x,
                y: position.y,
              })
            }
          >
            <motion.section
              className={`os-window ${active ? 'active' : ''}`}
              style={{ '--window-accent': ledColor }}
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={spring}
            >
              <div className="os-window-titlebar">
                <div className="os-window-traffic">
                  <button type="button" className="traffic-close" onClick={() => closeWindow(windowState.id)} title="Close">
                    <X size={10} />
                  </button>
                  <button type="button" className="traffic-minimize" onClick={() => minimizeWindow(windowState.id)} title="Minimize">
                    <Minus size={10} />
                  </button>
                  <button type="button" className="traffic-maximize" onClick={() => snapWindow(windowState.id, 'max')} title="Maximize">
                    <Maximize2 size={10} />
                  </button>
                </div>
                <div className="os-window-title">
                  <span className="os-window-led" style={{ background: ledColor, boxShadow: `0 0 8px ${ledColor}` }} />
                  <span>{windowState.title}</span>
                </div>
                <div className="os-window-snap">
                  <button type="button" onClick={() => snapWindow(windowState.id, 'left')} title="Snap left">
                    <PanelLeft size={12} />
                  </button>
                  <button type="button" onClick={() => snapWindow(windowState.id, 'right')} title="Snap right">
                    <PanelRight size={12} />
                  </button>
                  <button type="button" onClick={() => snapWindow(windowState.id, 'max')} title="Fill">
                    <Square size={11} />
                  </button>
                </div>
              </div>
              <div className="os-window-body">
                <WindowContent windowState={windowState} />
              </div>
            </motion.section>
          </Rnd>
        )
      })}

      <FloatingPanels />

      {minimizedWindows.length > 0 && (
        <div className="os-dock glass">
          {minimizedWindows.map((item) => (
            <button key={item.id} className="os-dock-button" onClick={() => restoreWindow(item.id)}>
              <span className="os-dock-led" style={{ background: WINDOW_TYPE_COLORS[item.type] || '#00f0ff' }} />
              <span className="mono">{item.title.slice(0, 14)}</span>
            </button>
          ))}
        </div>
      )}

      {xaiSignal && <XAIModal signal={xaiSignal} onClose={() => setXaiSignal(null)} />}
    </main>
  )
}
