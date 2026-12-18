import { Suspense } from 'react'
import { FlaskConical, Activity } from 'lucide-react'
import { useOSStore, useUIStore } from '../store'
import ToolShelf from '../components/ToolShelf'
import MarketTickerBar from '../components/MarketTickerBar'
import WorkspaceWindow from '../components/WorkspaceWindow'
import WorkspaceDock from '../components/WorkspaceDock'

import MarketExplorer from './MarketExplorer'
import ChartIntelligence from './ChartIntelligence'
import NewsIntelligence from './NewsIntelligence'
import ModelInsights from './ModelInsights'
import AIReasoning from './AIReasoning'
import Experiments from './Experiments'
import Datasets from './Datasets'
import Findings from './Findings'
import SignalLab from './SignalLab'
import Watchlists from './Watchlists'
import SentimentPanel from '../components/SentimentPanel'

export default function ResearchLab() {
  const windows = useOSStore((s) => s.windows)
  const spawnWindow = useOSStore((s) => s.spawnWindow)
  const backendConnected = useUIStore((s) => s.backendConnected)

  const handleTickerSelect = (symbol) => {
    spawnWindow('market', {
      title: `Market · ${symbol.replace('.NS', '')}`,
      width: 780,
      height: 520,
    })
  }

  const renderTool = (windowProps) => {
    switch (windowProps.type) {
      case 'market':
      case 'opportunities':
        return <MarketExplorer />
      case 'chart':
        return <ChartIntelligence />
      case 'signals':
        return <SignalLab />
      case 'watchlist':
        return <Watchlists />
      case 'sentiment':
        return (
          <div style={{ padding: 'var(--space-4)', height: '100%', overflow: 'auto' }}>
            <SentimentPanel />
          </div>
        )
      case 'news':
        return <NewsIntelligence />
      case 'models':
        return <ModelInsights />
      case 'reasoning':
        return <AIReasoning />
      case 'experiments':
        return <Experiments />
      case 'datasets':
        return <Datasets />
      case 'findings':
        return <Findings />
      default:
        return (
          <div className="nt-empty-state" style={{ height: '100%', justifyContent: 'center' }}>
            <span className="nt-empty-state-title">Tool Not Found</span>
            <span className="nt-empty-state-text">The requested tool &lsquo;{windowProps.type}&rsquo; is not available.</span>
          </div>
        )
    }
  }

  return (
    <div style={{ height: '100%', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      <ToolShelf />
      <MarketTickerBar onSelectSymbol={handleTickerSelect} />

      <div
        style={{
          flex: 1,
          position: 'relative',
          overflow: 'hidden',
          background: 'var(--bg-root)',
        }}
      >
        {!backendConnected && (
          <div style={{
            position: 'absolute',
            top: '10px',
            right: '14px',
            zIndex: 5,
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            padding: '4px 10px',
            borderRadius: 'var(--radius-full)',
            background: 'var(--bg-panel)',
            border: '1px solid var(--border-primary)',
            fontSize: '11px',
            color: 'var(--text-tertiary)',
          }}>
            <Activity size={12} style={{ color: 'var(--color-warning)' }} />
            <span className="mono">Local mode · start backend for live feeds</span>
          </div>
        )}

        {windows.length === 0 && (
          <div className="nt-empty-state" style={{ height: '100%', justifyContent: 'center' }}>
            <FlaskConical size={44} className="nt-empty-state-icon" style={{ opacity: 0.25 }} />
            <h2 className="nt-page-title" style={{ marginTop: 'var(--space-4)' }}>Research Laboratory</h2>
            <p className="nt-page-subtitle" style={{ maxWidth: '420px', textAlign: 'center', marginBottom: 'var(--space-4)' }}>
              Launch any tool from the shelf above to open a draggable, resizable research window.
            </p>
            <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap', justifyContent: 'center' }}>
              <button className="nt-btn nt-btn-primary nt-btn-sm" onClick={() => spawnWindow('signals', { title: 'Signal Lab', width: 560, height: 500 })}>
                Open Signal Lab
              </button>
              <button className="nt-btn nt-btn-secondary nt-btn-sm" onClick={() => spawnWindow('watchlist', { title: 'Watchlists', width: 520, height: 460 })}>
                Open Watchlists
              </button>
            </div>
          </div>
        )}

        {windows.map((w) => (
          <WorkspaceWindow key={w.id} windowProps={w}>
            <Suspense
              fallback={
                <div style={{ padding: 'var(--space-6)', textAlign: 'center' }}>
                  <div className="nt-loading-spinner" style={{ margin: '0 auto 12px' }} />
                  <span className="mono text-xs text-tertiary">Loading tool...</span>
                </div>
              }
            >
              {renderTool(w)}
            </Suspense>
          </WorkspaceWindow>
        ))}

        <WorkspaceDock />
      </div>
    </div>
  )
}
