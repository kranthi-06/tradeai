import { useState, useMemo } from 'react'
import { Beaker, Search, Plus, CheckCircle2, Clock, Trash2, X } from 'lucide-react'

const STORAGE_KEY = 'neurotrade-experiments'

const DEFAULT_EXPERIMENTS = [
  {
    id: 'EXP-024',
    title: 'Market Sentiment vs Short-Term Volatility',
    hypothesis: 'Determine whether aggregated financial-news sentiment contains measurable predictive information about short-term market volatility.',
    model: 'Local Lexicon / FinBERT Sentiment',
    dataset: 'Free RSS & Financial News Feed',
    status: 'RUNNING',
    date: '2026-08-28',
    metrics: { accuracy: 'Pending', inferenceTime: '42ms' },
  },
  {
    id: 'EXP-023',
    title: 'YOLOv8 Head & Shoulders Detection Accuracy',
    hypothesis: 'Evaluate precision of the local YOLOv8 model on detecting head and shoulders patterns in 15m timeframes.',
    model: 'YOLOv8-FinVision (Local)',
    dataset: 'Local Candlestick Dataset',
    status: 'COMPLETED',
    date: '2026-08-20',
    metrics: { accuracy: '89.4%', inferenceTime: '18ms' },
  },
  {
    id: 'EXP-022',
    title: 'RSI + Volume Confirmation Breakout Filter',
    hypothesis: 'Combining RSI divergence with 1.5x volume spike filters false breakouts in large-cap NSE stocks.',
    model: 'Quantitative Signal Engine',
    dataset: 'yfinance Daily OHLC (Free)',
    status: 'COMPLETED',
    date: '2026-08-15',
    metrics: { accuracy: '92.1%', inferenceTime: '4ms' },
  },
]

function loadExperiments() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    const parsed = raw ? JSON.parse(raw) : null
    if (Array.isArray(parsed) && parsed.length > 0) return parsed
  } catch {}
  return DEFAULT_EXPERIMENTS
}

export default function Experiments() {
  const [experiments, setExperiments] = useState(loadExperiments)
  const [searchTerm, setSearchTerm] = useState('')
  const [statusFilter, setStatusFilter] = useState('ALL')
  const [showForm, setShowForm] = useState(false)
  const [form, setForm] = useState({ title: '', hypothesis: '', model: 'Quantitative Signal Engine', dataset: 'yfinance Daily OHLC' })

  const persist = (next) => {
    setExperiments(next)
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)) } catch {}
  }

  const handleCreate = (e) => {
    e.preventDefault()
    if (!form.title.trim() || !form.hypothesis.trim()) return
    const nextNum = experiments.length + 25
    const entry = {
      id: `EXP-${String(nextNum).padStart(3, '0')}`,
      title: form.title.trim(),
      hypothesis: form.hypothesis.trim(),
      model: form.model.trim() || 'Local Model',
      dataset: form.dataset.trim() || 'Local Dataset',
      status: 'RUNNING',
      date: new Date().toISOString().slice(0, 10),
      metrics: { accuracy: 'Pending', inferenceTime: '—' },
    }
    persist([entry, ...experiments])
    setForm({ title: '', hypothesis: '', model: 'Quantitative Signal Engine', dataset: 'yfinance Daily OHLC' })
    setShowForm(false)
  }

  const toggleStatus = (id) => {
    persist(experiments.map((exp) =>
      exp.id === id ? { ...exp, status: exp.status === 'RUNNING' ? 'COMPLETED' : 'RUNNING' } : exp
    ))
  }

  const removeExperiment = (id) => {
    persist(experiments.filter((exp) => exp.id !== id))
  }

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase()
    return experiments.filter((exp) => {
      const matchStatus = statusFilter === 'ALL' || exp.status === statusFilter
      const matchQuery = !q ||
        exp.id.toLowerCase().includes(q) ||
        exp.title.toLowerCase().includes(q) ||
        exp.hypothesis.toLowerCase().includes(q) ||
        exp.model.toLowerCase().includes(q)
      return matchStatus && matchQuery
    })
  }, [experiments, searchTerm, statusFilter])

  return (
    <div className="nt-page">
      <div className="nt-page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
          <Beaker size={22} style={{ color: 'var(--accent-primary)' }} />
          <div>
            <h1 className="nt-page-title">Research Experiments</h1>
            <p className="nt-page-subtitle">Track hypotheses, local model evaluations, and outcomes</p>
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 'var(--space-3)', marginBottom: 'var(--space-5)', flexWrap: 'wrap', alignItems: 'center' }}>
        <div className="nt-search" style={{ flex: 1, minWidth: '220px', maxWidth: '380px' }}>
          <Search size={16} className="nt-search-icon" />
          <input
            type="text"
            className="nt-search-input"
            placeholder="Search experiments by ID, title, or model..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
        </div>
        <div className="nt-tabs-pills">
          {['ALL', 'RUNNING', 'COMPLETED'].map((st) => (
            <button
              key={st}
              className={`nt-tab-pill ${statusFilter === st ? 'active' : ''}`}
              onClick={() => setStatusFilter(st)}
            >
              {st === 'ALL' ? 'All' : st.charAt(0) + st.slice(1).toLowerCase()}
            </button>
          ))}
        </div>
        <button className="nt-btn nt-btn-primary nt-btn-sm" onClick={() => setShowForm((v) => !v)}>
          {showForm ? <><X size={14} /> Cancel</> : <><Plus size={14} /> New Experiment</>}
        </button>
      </div>

      {showForm && (
        <form onSubmit={handleCreate} className="nt-panel" style={{ marginBottom: 'var(--space-5)', display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-3)' }}>
            <input
              type="text"
              placeholder="Experiment title"
              value={form.title}
              onChange={(e) => setForm({ ...form, title: e.target.value })}
              required
              style={{ padding: '8px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-primary)', background: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: 'var(--text-sm)' }}
            />
            <input
              type="text"
              placeholder="Model (e.g. YOLOv8, RSI Engine)"
              value={form.model}
              onChange={(e) => setForm({ ...form, model: e.target.value })}
              style={{ padding: '8px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-primary)', background: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: 'var(--text-sm)' }}
            />
          </div>
          <textarea
            placeholder="Hypothesis to test..."
            value={form.hypothesis}
            onChange={(e) => setForm({ ...form, hypothesis: e.target.value })}
            required
            rows={2}
            style={{ padding: '8px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-primary)', background: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: 'var(--text-sm)', resize: 'vertical' }}
          />
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
            <input
              type="text"
              placeholder="Dataset name"
              value={form.dataset}
              onChange={(e) => setForm({ ...form, dataset: e.target.value })}
              style={{ flex: 1, minWidth: '200px', padding: '8px 12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-primary)', background: 'var(--bg-input)', color: 'var(--text-primary)', fontSize: 'var(--text-sm)' }}
            />
            <button type="submit" className="nt-btn nt-btn-primary nt-btn-sm">Save Experiment</button>
          </div>
        </form>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
        {filtered.length === 0 ? (
          <div className="nt-empty-state nt-panel">
            <Beaker size={28} className="nt-empty-state-icon" />
            <span className="nt-empty-state-title">No matching experiments</span>
            <span className="nt-empty-state-text">Try clearing your filters or add a new experiment above.</span>
          </div>
        ) : (
          filtered.map((exp) => (
            <div key={exp.id} className="nt-panel">
              <div className="nt-panel-header" style={{ marginBottom: 'var(--space-2)', flexWrap: 'wrap', gap: 'var(--space-2)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
                  <span className="mono font-semibold" style={{ color: 'var(--accent-primary)' }}>{exp.id}</span>
                  <span className="font-semibold">{exp.title}</span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
                  <button
                    onClick={() => toggleStatus(exp.id)}
                    className={`nt-badge ${exp.status === 'RUNNING' ? 'nt-badge-info' : 'nt-badge-bullish'}`}
                    style={{ cursor: 'pointer', border: 'none' }}
                    title="Click to toggle status"
                  >
                    {exp.status === 'RUNNING' ? <Clock size={12} /> : <CheckCircle2 size={12} />}
                    {exp.status}
                  </button>
                  <button
                    onClick={() => removeExperiment(exp.id)}
                    className="nt-btn-icon"
                    title="Delete experiment"
                    aria-label={`Delete ${exp.id}`}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>

              <div style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', marginBottom: 'var(--space-3)', lineHeight: 'var(--leading-relaxed)', maxWidth: '820px' }}>
                <strong>Hypothesis:</strong> <span style={{ fontStyle: 'italic' }}>&ldquo;{exp.hypothesis}&rdquo;</span>
              </div>

              <div style={{ display: 'flex', gap: 'var(--space-5)', flexWrap: 'wrap', fontSize: 'var(--text-xs)', color: 'var(--text-tertiary)' }}>
                <div>Model: <span className="mono text-primary">{exp.model}</span></div>
                <div>Dataset: <span className="mono text-primary">{exp.dataset}</span></div>
                <div>Accuracy: <span className="mono font-semibold text-primary">{exp.metrics.accuracy}</span></div>
                <div>Latency: <span className="mono text-primary">{exp.metrics.inferenceTime}</span></div>
                <div>Date: <span className="mono">{exp.date}</span></div>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  )
}
