import { useState } from 'react'
import { Beaker, Search, Filter, Play, CheckCircle2, Clock } from 'lucide-react'

const dummyExperiments = [
  {
    id: 'EXP-024',
    title: 'Market Sentiment vs Short-Term Volatility',
    hypothesis: 'Determine whether aggregated financial-news sentiment contains measurable predictive information about short-term market volatility.',
    model: 'NLP Sentiment Engine v2.1',
    dataset: 'Financial News Corpus (2023-2024)',
    status: 'RUNNING',
    date: '2026-08-28',
    metrics: { accuracy: 'N/A', inferenceTime: '42ms' }
  },
  {
    id: 'EXP-023',
    title: 'YOLOv8 Head & Shoulders Detection Accuracy',
    hypothesis: 'Evaluate the precision of the fine-tuned YOLOv8 model on detecting complex head and shoulders patterns in 15m timeframes.',
    model: 'YOLOv8-FinVision',
    dataset: 'OHLC Image Set (1.2M records)',
    status: 'COMPLETED',
    date: '2026-08-20',
    metrics: { accuracy: '89.4%', inferenceTime: '18ms' }
  },
  {
    id: 'EXP-022',
    title: 'LLM Reasoning on Fed Rate Hike Minutes',
    hypothesis: 'Can a localized LLM extract hawkish/dovish sentiment shifts faster than traditional NLP pipelines?',
    model: 'ReasoningEngine-7B',
    dataset: 'FOMC Minutes (2010-2026)',
    status: 'COMPLETED',
    date: '2026-08-15',
    metrics: { accuracy: '92.1%', inferenceTime: '850ms' }
  }
]

export default function Experiments() {
  const [searchTerm, setSearchTerm] = useState('')

  return (
    <div className="nt-page">
      <div className="nt-page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
          <Beaker size={22} style={{ color: 'var(--accent-primary)' }} />
          <div>
            <h1 className="nt-page-title">Research Experiments</h1>
            <p className="nt-page-subtitle">Track and manage active AI model experiments and hypotheses</p>
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 'var(--space-4)', marginBottom: 'var(--space-6)' }}>
        <div className="nt-search" style={{ flex: 1, maxWidth: '400px' }}>
          <Search size={16} className="nt-search-icon" />
          <input
            type="text"
            className="nt-search-input"
            placeholder="Search experiments by ID or title..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        <button className="nt-btn nt-btn-secondary">
          <Filter size={14} /> Filter
        </button>
        <button className="nt-btn nt-btn-primary">
          <Play size={14} /> New Experiment
        </button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
        {dummyExperiments.map(exp => (
          <div key={exp.id} className="nt-panel">
            <div className="nt-panel-header" style={{ marginBottom: 'var(--space-2)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
                <span className="mono font-semibold" style={{ color: 'var(--accent-primary)' }}>{exp.id}</span>
                <span className="font-semibold">{exp.title}</span>
              </div>
              <span className={`nt-badge ${exp.status === 'RUNNING' ? 'nt-badge-info animate-pulse-subtle' : 'nt-badge-neutral'}`}>
                {exp.status === 'RUNNING' ? <Clock size={12} /> : <CheckCircle2 size={12} />}
                {exp.status}
              </span>
            </div>
            
            <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', marginBottom: 'var(--space-4)', lineHeight: 'var(--leading-relaxed)', maxWidth: '800px' }}>
              <strong>Hypothesis:</strong> <span style={{ fontStyle: 'italic' }}>"{exp.hypothesis}"</span>
            </div>
            
            <div style={{ display: 'flex', gap: 'var(--space-6)', flexWrap: 'wrap', fontSize: 'var(--text-sm)' }}>
              <div>
                <span style={{ color: 'var(--text-tertiary)' }}>Model:</span> <span className="mono">{exp.model}</span>
              </div>
              <div>
                <span style={{ color: 'var(--text-tertiary)' }}>Dataset:</span> <span className="mono">{exp.dataset}</span>
              </div>
              <div>
                <span style={{ color: 'var(--text-tertiary)' }}>Accuracy:</span> <span className="mono font-semibold">{exp.metrics.accuracy}</span>
              </div>
              <div>
                <span style={{ color: 'var(--text-tertiary)' }}>Latency:</span> <span className="mono">{exp.metrics.inferenceTime}</span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
