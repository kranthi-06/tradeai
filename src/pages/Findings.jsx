import { useState, useMemo } from 'react'
import { BookOpen, Search } from 'lucide-react'

const FINDINGS = [
  {
    id: 'FND-1042',
    question: 'Does news sentiment precede short-term volume spikes in large-cap equities?',
    observation: 'Elevated shifts in aggregated headline sentiment frequently align with increased intraday volume expansion during high-volatility sessions.',
    evidence: 'Tracked locally across watchlist tickers with news-sentiment filtering enabled.',
    confidence: 87,
    experiment: 'EXP-024',
    date: '2026-08-25',
  },
  {
    id: 'FND-1041',
    question: 'How does YOLOv8 confidence behave before failed breakouts?',
    observation: 'Confidence scores tend to weaken on candles immediately preceding reversals when visual wick rejection appears near resistance.',
    evidence: 'Qualitative evaluation on local candlestick pattern screenshots.',
    confidence: 72,
    experiment: 'EXP-023',
    date: '2026-08-22',
  },
]

export default function Findings() {
  const [search, setSearch] = useState('')
  const [minConfidence, setMinConfidence] = useState(0)

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return FINDINGS.filter((f) => {
      const matchConf = f.confidence >= minConfidence
      const matchQ = !q ||
        f.id.toLowerCase().includes(q) ||
        f.question.toLowerCase().includes(q) ||
        f.observation.toLowerCase().includes(q)
      return matchConf && matchQ
    })
  }, [search, minConfidence])

  return (
    <div className="nt-page">
      <div className="nt-page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
          <BookOpen size={22} style={{ color: 'var(--accent-primary)' }} />
          <div>
            <h1 className="nt-page-title">Research Findings</h1>
            <p className="nt-page-subtitle">Searchable knowledge base of observations from local experiments</p>
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 'var(--space-3)', marginBottom: 'var(--space-5)', flexWrap: 'wrap', alignItems: 'center' }}>
        <div className="nt-search" style={{ flex: 1, minWidth: '220px', maxWidth: '400px' }}>
          <Search size={16} className="nt-search-icon" />
          <input
            type="text"
            className="nt-search-input"
            placeholder="Search knowledge base..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="nt-tabs-pills">
          {[0, 75, 85].map((lvl) => (
            <button
              key={lvl}
              className={`nt-tab-pill ${minConfidence === lvl ? 'active' : ''}`}
              onClick={() => setMinConfidence(lvl)}
            >
              {lvl === 0 ? 'All Confidence' : `>= ${lvl}%`}
            </button>
          ))}
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 'var(--space-4)' }}>
        {filtered.length === 0 ? (
          <div className="nt-empty-state nt-panel">
            <BookOpen size={26} className="nt-empty-state-icon" />
            <span className="nt-empty-state-title">No findings match your filters</span>
          </div>
        ) : (
          filtered.map((finding) => (
            <div key={finding.id} className="nt-panel">
              <div className="nt-panel-header" style={{ marginBottom: 'var(--space-3)', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
                  <span className="mono font-semibold" style={{ color: 'var(--accent-primary)' }}>{finding.id}</span>
                  <span className="mono text-xs text-tertiary">From {finding.experiment} · {finding.date}</span>
                </div>
                <div className="nt-score-bar" style={{ width: '130px' }}>
                  <div className="nt-score-bar-label">
                    <span>Confidence</span>
                    <span className="mono">{finding.confidence}%</span>
                  </div>
                  <div className="nt-score-bar-track">
                    <div
                      className={`nt-score-bar-fill ${finding.confidence >= 80 ? 'bullish' : 'neutral'}`}
                      style={{ width: `${finding.confidence}%` }}
                    />
                  </div>
                </div>
              </div>

              <h3 style={{ fontSize: 'var(--text-lg)', fontWeight: 'var(--weight-semibold)', marginBottom: 'var(--space-2)' }}>
                {finding.question}
              </h3>

              <div style={{ padding: 'var(--space-3)', background: 'var(--bg-secondary)', borderRadius: 'var(--radius-sm)', borderLeft: '2px solid var(--accent-primary)', marginBottom: 'var(--space-3)' }}>
                <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-primary)', lineHeight: 'var(--leading-relaxed)' }}>
                  <strong>Observation:</strong> {finding.observation}
                </p>
              </div>

              <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', lineHeight: 'var(--leading-relaxed)' }}>
                <strong>Evidence:</strong> {finding.evidence}
              </p>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
