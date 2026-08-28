import { BookOpen, Search, Filter } from 'lucide-react'

const dummyFindings = [
  {
    id: 'FND-1042',
    question: 'Does social media sentiment precede volume spikes in mid-cap tech stocks?',
    observation: 'There is a statistically significant 14-minute delay between a 2-sigma spike in positive NLP sentiment and a subsequent 1-sigma spike in trading volume.',
    evidence: 'Based on 4,200 observation windows across 50 tickers over a 6-month period. p-value < 0.01.',
    confidence: 87,
    experiment: 'EXP-019',
    date: '2026-08-25'
  },
  {
    id: 'FND-1041',
    question: 'How accurate is YOLOv8 in detecting false breakouts?',
    observation: 'YOLOv8 bounding box confidence drops sharply (from >85% to <40%) exactly 2 candles before a false breakout reverses, suggesting visual hesitation patterns are captured in the weights.',
    evidence: 'Visual evaluation of 300 manually verified false breakout charts.',
    confidence: 72,
    experiment: 'EXP-021',
    date: '2026-08-22'
  }
]

export default function Findings() {
  return (
    <div className="nt-page">
      <div className="nt-page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
          <BookOpen size={22} style={{ color: 'var(--accent-primary)' }} />
          <div>
            <h1 className="nt-page-title">Research Findings</h1>
            <p className="nt-page-subtitle">Scientific knowledge base of AI-discovered market observations</p>
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 'var(--space-4)', marginBottom: 'var(--space-6)' }}>
        <div className="nt-search" style={{ flex: 1, maxWidth: '400px' }}>
          <Search size={16} className="nt-search-icon" />
          <input type="text" className="nt-search-input" placeholder="Search knowledge base..." />
        </div>
        <button className="nt-btn nt-btn-secondary">
          <Filter size={14} /> Filter
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 'var(--space-4)' }}>
        {dummyFindings.map(finding => (
          <div key={finding.id} className="nt-panel">
            <div className="nt-panel-header" style={{ marginBottom: 'var(--space-3)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
                <span className="mono font-semibold" style={{ color: 'var(--accent-primary)' }}>{finding.id}</span>
                <span className="mono text-xs text-tertiary">From {finding.experiment} • {finding.date}</span>
              </div>
              <div className="nt-score-bar" style={{ width: '120px' }}>
                <div className="nt-score-bar-label">
                  <span>Confidence</span>
                  <span className="mono">{finding.confidence}%</span>
                </div>
                <div className="nt-score-bar-track">
                  <div
                    className={`nt-score-bar-fill ${finding.confidence > 80 ? 'bullish' : 'neutral'}`}
                    style={{ width: `${finding.confidence}%` }}
                  />
                </div>
              </div>
            </div>

            <h3 style={{ fontSize: 'var(--text-lg)', fontWeight: 'var(--weight-semibold)', marginBottom: 'var(--space-2)' }}>
              {finding.question}
            </h3>
            
            <div style={{ padding: 'var(--space-3)', background: 'var(--bg-surface)', borderRadius: 'var(--radius-sm)', borderLeft: '2px solid var(--accent-primary)', marginBottom: 'var(--space-3)' }}>
              <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-primary)', lineHeight: 'var(--leading-relaxed)' }}>
                <strong>Observation:</strong> {finding.observation}
              </p>
            </div>

            <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', lineHeight: 'var(--leading-relaxed)' }}>
              <strong>Evidence:</strong> {finding.evidence}
            </p>
          </div>
        ))}
      </div>
    </div>
  )
}
