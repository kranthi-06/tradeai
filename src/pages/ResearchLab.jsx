import { useEffect, useMemo } from 'react'
import {
  TrendingUp, Activity, Brain, BarChart3, Newspaper, ArrowRight,
  Zap, Eye, FlaskConical, Beaker, ChevronRight, Cpu, FileText
} from 'lucide-react'
import { useMarketStore, useSignalStore, useSentimentStore, useUIStore } from '../store'
import { useNavigate } from 'react-router-dom'

function ResearchSignalCard({ signal, symbol, confidence, evidence = [] }) {
  const signalType = signal?.toLowerCase?.() || ''
  const badgeClass = signalType.includes('buy') || signalType.includes('bull') ? 'nt-badge-bullish'
    : signalType.includes('sell') || signalType.includes('bear') ? 'nt-badge-bearish'
    : 'nt-badge-neutral'

  return (
    <div className="nt-panel">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 'var(--space-4)' }}>
        <div>
          <span className="mono font-semibold text-primary text-lg">
            {symbol || 'AWAITING DATA'}
          </span>
        </div>
        <span className={`nt-badge ${badgeClass} text-sm px-3 py-1`}>
          {signal || 'NEUTRAL'}
        </span>
      </div>

      {confidence != null && (
        <div className="nt-score-bar" style={{ marginBottom: 'var(--space-4)' }}>
          <div className="nt-score-bar-label">
            <span>Model Confidence</span>
            <span className="mono">{Math.round(confidence)}%</span>
          </div>
          <div className="nt-score-bar-track">
            <div
              className={`nt-score-bar-fill ${confidence > 60 ? 'bullish' : confidence > 40 ? 'neutral' : 'bearish'}`}
              style={{ width: `${Math.min(100, confidence)}%` }}
            />
          </div>
        </div>
      )}

      {evidence.length > 0 && (
        <div className="nt-evidence-list">
          {evidence.slice(0, 3).map((item, i) => (
            <div key={i} className={`nt-evidence-item ${item.direction || 'neutral'}`}>
              <span className="nt-evidence-icon">
                {item.direction === 'bullish' ? '↑' : item.direction === 'bearish' ? '↓' : '→'}
              </span>
              <span>{item.text || item}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}

export default function ResearchLab() {
  const navigate = useNavigate()
  const livePrice = useMarketStore((s) => s.livePrice)
  const priceChangePercent = useMarketStore((s) => s.priceChangePercent)
  const activeSymbol = useMarketStore((s) => s.activeSymbol)
  const signal = useSignalStore((s) => s.currentSignal)
  const news = useSentimentStore((s) => s.news)
  const backendConnected = useUIStore((s) => s.backendConnected)

  const evidence = useMemo(() => {
    const items = []
    if (signal.trend) items.push({ text: `Trend: ${signal.trend}`, direction: signal.trend === 'up' ? 'bullish' : signal.trend === 'down' ? 'bearish' : 'neutral' })
    if (signal.momentumStrength) items.push({ text: `Momentum: ${signal.momentumStrength}`, direction: 'neutral' })
    if (signal.reasons?.length) {
      signal.reasons.slice(0, 2).forEach(r => items.push({ text: r, direction: 'neutral' }))
    }
    return items
  }, [signal])

  return (
    <div className="nt-page">
      <div className="nt-page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
          <FlaskConical size={22} style={{ color: 'var(--accent-primary)' }} />
          <div>
            <h1 className="nt-page-title">Research Laboratory</h1>
            <p className="nt-page-subtitle">Central hub for multi-modal AI experiments and real-time market insights</p>
          </div>
        </div>
      </div>

      {/* Intelligence Pipeline Interactive Visual */}
      <section style={{ marginBottom: 'var(--space-8)' }}>
        <div className="nt-panel-label mb-3">INTELLIGENCE PIPELINE</div>
        <div className="nt-panel" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', overflowX: 'auto', gap: 'var(--space-2)', padding: 'var(--space-6)' }}>
          {[
            { label: 'Market Data', icon: BarChart3, path: '/market' },
            { label: 'Computer Vision', icon: Eye, path: '/chart-intelligence' },
            { label: 'NLP / Sentiment', icon: Newspaper, path: '/news' },
            { label: 'LLM Reasoning', icon: Brain, path: '/reasoning' },
            { label: 'Research Insight', icon: FileText, path: '/findings' }
          ].map((stage, i, arr) => (
            <div key={stage.label} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-4)' }}>
              <div 
                className="nt-panel-flush nt-pipeline-active" 
                style={{ padding: 'var(--space-4)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 'var(--space-2)', cursor: 'pointer', minWidth: '120px' }}
                onClick={() => navigate(stage.path)}
              >
                <stage.icon size={24} style={{ color: 'var(--accent-primary)' }} />
                <span className="mono text-xs text-center">{stage.label}</span>
              </div>
              {i < arr.length - 1 && <ChevronRight size={24} style={{ color: 'var(--border-active)' }} />}
            </div>
          ))}
        </div>
      </section>

      <div className="nt-split nt-split-2-1" style={{ marginBottom: 'var(--space-8)' }}>
        {/* Active Research Status */}
        <section>
          <div className="nt-panel-label mb-3">RESEARCH OVERVIEW</div>
          <div className="nt-panel" style={{ height: '100%' }}>
            <div className="nt-panel-header">
              <div className="nt-panel-title"><Beaker size={16} /> Active Experiments & Models</div>
              <span className={`nt-badge ${backendConnected ? 'nt-badge-bullish animate-pulse-subtle' : 'nt-badge-bearish'}`}>
                {backendConnected ? 'SYSTEM ONLINE' : 'SYSTEM OFFLINE'}
              </span>
            </div>
            
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-4)', marginBottom: 'var(--space-6)' }}>
              <div className="nt-metric-card">
                <span className="nt-metric-label">Running Models</span>
                <span className="nt-metric-value">4 <span className="text-sm text-tertiary font-normal">/ 4</span></span>
              </div>
              <div className="nt-metric-card">
                <span className="nt-metric-label">Active Experiments</span>
                <span className="nt-metric-value">3</span>
              </div>
            </div>

            <div className="nt-divider" />

            <div className="nt-panel-title mb-3"><Activity size={14} /> Current Data Context</div>
            <p className="text-sm text-secondary mb-4">
              The system is currently ingesting real-time OHLCV data for <span className="font-mono text-primary">{activeSymbol?.replace('.NS', '') || 'none'}</span>.
              Price is <span className="font-mono">{livePrice ? `$${livePrice.toLocaleString()}` : '—'}</span> ({priceChangePercent > 0 ? '+' : ''}{priceChangePercent?.toFixed(2) || '0'}%).
            </p>

            <button className="nt-btn nt-btn-secondary" onClick={() => navigate('/experiments')}>
              View All Experiments <ArrowRight size={14} />
            </button>
          </div>
        </section>

        {/* Final Reasoning Output */}
        <section>
          <div className="nt-panel-label mb-3">LLM SYNTHESIS (LATEST)</div>
          <ResearchSignalCard
            signal={signal.signal}
            symbol={signal.detectedSymbol || signal.symbol || activeSymbol?.replace('.NS', '')}
            confidence={signal.confidence}
            evidence={evidence}
          />
        </section>
      </div>

    </div>
  )
}
