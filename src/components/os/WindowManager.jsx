import { memo } from 'react'
import { Rnd } from 'react-rnd'
import { Maximize2, Minus, PanelLeft, PanelRight, Square, X } from 'lucide-react'
import { motion } from 'framer-motion'
import { useOSStore } from '../../store'
import MarketOpportunities from '../MarketOpportunities'
import Watchlist from '../Watchlist'
import AIMarketCopilot from './windows/AIMarketCopilot'
import NeuralSignalFeed from './windows/NeuralSignalFeed'
import TradingViewSurface from './windows/TradingViewSurface'
import LiveNewsEngine from './windows/LiveNewsEngine'
import FloatingPanels from './FloatingPanels'

const spring = { type: 'spring', stiffness: 300, damping: 30 }

const WindowContent = memo(function WindowContent({ windowState }) {
  if (windowState.type === 'chart') return <TradingViewSurface symbol={windowState.symbol} />
  if (windowState.type === 'signals') return <NeuralSignalFeed />
  if (windowState.type === 'watchlist') return <Watchlist />
  if (windowState.type === 'opportunities') return <MarketOpportunities />
  if (windowState.type === 'copilot') return <AIMarketCopilot />
  if (windowState.type === 'news') return <LiveNewsEngine />
  return <NeuralSignalFeed />
})

export default function WindowManager() {
  const { windows, activeWindowId, focusWindow, updateWindow, minimizeWindow, closeWindow, snapWindow, restoreWindow } = useOSStore()
  const minimizedWindows = windows.filter((item) => item.minimized)

  return (
    <main className="window-plane">
      {windows.filter((item) => !item.minimized).map((windowState) => {
        const active = activeWindowId === windowState.id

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
              initial={{ opacity: 0, scale: 0.97 }}
              animate={{ opacity: 1, scale: 1 }}
              transition={spring}
            >
              <div className="os-window-titlebar">
                <div className="os-window-traffic">
                  <button type="button" className="danger" onClick={() => closeWindow(windowState.id)} title="Close">
                    <X size={11} />
                  </button>
                  <button type="button" onClick={() => minimizeWindow(windowState.id)} title="Minimize">
                    <Minus size={11} />
                  </button>
                  <button type="button" onClick={() => snapWindow(windowState.id, 'max')} title="Maximize">
                    <Maximize2 size={11} />
                  </button>
                </div>
                <div className="os-window-title">
                  <span className="os-window-led" />
                  <span>{windowState.title}</span>
                </div>
                <div className="os-window-snap">
                  <button type="button" onClick={() => snapWindow(windowState.id, 'left')} title="Snap left">
                    <PanelLeft size={13} />
                  </button>
                  <button type="button" onClick={() => snapWindow(windowState.id, 'right')} title="Snap right">
                    <PanelRight size={13} />
                  </button>
                  <button type="button" onClick={() => snapWindow(windowState.id, 'max')} title="Fill workspace">
                    <Square size={12} />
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
              <span className="mono">{item.type.toUpperCase()}</span>
              <span>{item.title.slice(0, 12)}</span>
            </button>
          ))}
        </div>
      )}
    </main>
  )
}
