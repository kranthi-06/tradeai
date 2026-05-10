import { Rnd } from 'react-rnd'
import { Minus, Pin, X } from 'lucide-react'
import { motion } from 'framer-motion'
import { useOSStore, useSignalStore, useSentimentStore } from '../../store'

function PanelBody({ panel }) {
  const { currentSignal } = useSignalStore()
  const { news } = useSentimentStore()

  if (panel.type === 'watchlist') return <p className="panel-mini-copy">Watchlist matrix synchronized with liquidity streams.</p>
  if (panel.type === 'news') return <p className="panel-mini-copy">Live headlines: {news[0]?.title || 'Waiting for market headlines...'}</p>
  if (panel.type === 'assistant') return <p className="panel-mini-copy">AI assistant ready for strategy and risk prompts.</p>
  if (panel.type === 'alerts') return <p className="panel-mini-copy">Alert center monitoring volatility and drawdown triggers.</p>
  if (panel.type === 'depth') return <p className="panel-mini-copy">Depth scanner: {currentSignal.signal || 'Neutral'} / confidence {currentSignal.confidence ?? '--'}.</p>
  if (panel.type === 'patterns') return <p className="panel-mini-copy">Pattern detection engine watching breakout structures.</p>
  if (panel.type === 'console') return <p className="panel-mini-copy mono">terminal://ai-runtime ready :: stream-heartbeat ok</p>
  if (panel.type === 'chat') return <p className="panel-mini-copy">AI chat panel for tactical Q&A and execution plans.</p>
  if (panel.type === 'execution') return <p className="panel-mini-copy">Trade execution controls with risk limit overlays.</p>
  return <p className="panel-mini-copy">System monitor online. CPU/GPU telemetry nominal.</p>
}

export default function FloatingPanels() {
  const { panels, focusPanel, updatePanel, closePanel, togglePanel } = useOSStore()

  return (
    <>
      {panels.filter((panel) => !panel.minimized).map((panel) => (
        <Rnd
          key={panel.id}
          bounds=".window-plane"
          size={{ width: panel.width, height: panel.height }}
          position={{ x: panel.x, y: panel.y }}
          minWidth={300}
          minHeight={190}
          dragHandleClassName="floating-panel-head"
          style={{ zIndex: panel.z }}
          onMouseDown={() => focusPanel(panel.id)}
          onDragStop={(_, data) => updatePanel(panel.id, { x: data.x, y: data.y })}
          onResizeStop={(_, __, ref, ___, position) =>
            updatePanel(panel.id, {
              width: ref.offsetWidth,
              height: ref.offsetHeight,
              x: position.x,
              y: position.y,
            })
          }
        >
          <motion.section className="floating-panel" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }}>
            <header className="floating-panel-head">
              <strong>{panel.title}</strong>
              <div>
                <button onClick={() => togglePanel(panel.type)} title="Minimize panel">
                  <Minus size={13} />
                </button>
                <button onClick={() => updatePanel(panel.id, { dock: panel.dock ? null : 'right' })} title="Dock or undock">
                  <Pin size={13} />
                </button>
                <button onClick={() => closePanel(panel.id)} title="Close panel">
                  <X size={13} />
                </button>
              </div>
            </header>
            <div className="floating-panel-body">
              <PanelBody panel={panel} />
            </div>
          </motion.section>
        </Rnd>
      ))}
    </>
  )
}
