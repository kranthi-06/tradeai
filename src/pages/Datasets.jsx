import { useState, useMemo } from 'react'
import { Database, Search, Download } from 'lucide-react'

const DATASETS = [
  {
    name: 'NSE/BSE Daily OHLCV Feed',
    size: 'Live Stream',
    records: 'On-demand',
    type: 'Time-Series / JSON',
    source: 'yfinance (Free)',
    status: 'ACTIVE',
    quality: 96,
    lastUpdated: 'On request',
  },
  {
    name: 'Financial News & RSS Corpus',
    size: 'Rolling Window',
    records: 'Live Headlines',
    type: 'Text / JSON',
    source: 'Public RSS Feeds (Free)',
    status: 'ACTIVE',
    quality: 92,
    lastUpdated: 'Live',
  },
  {
    name: 'Candlestick Pattern Dataset',
    size: 'Local Repo',
    records: 'YOLO Labels',
    type: 'Image / YOLO',
    source: 'vision/yolov8_dataset',
    status: 'LOCAL',
    quality: 88,
    lastUpdated: 'Local disk',
  },
]

function downloadJson(item) {
  const blob = new Blob([JSON.stringify(item, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${item.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-metadata.json`
  a.click()
  URL.revokeObjectURL(url)
}

export default function Datasets() {
  const [search, setSearch] = useState('')

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q) return DATASETS
    return DATASETS.filter(
      (ds) =>
        ds.name.toLowerCase().includes(q) ||
        ds.source.toLowerCase().includes(q) ||
        ds.type.toLowerCase().includes(q)
    )
  }, [search])

  return (
    <div className="nt-page">
      <div className="nt-page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
          <Database size={22} style={{ color: 'var(--accent-primary)' }} />
          <div>
            <h1 className="nt-page-title">Dataset Explorer</h1>
            <p className="nt-page-subtitle">Free, local-first data sources powering NeuroTrade AI</p>
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 'var(--space-3)', marginBottom: 'var(--space-5)', flexWrap: 'wrap', alignItems: 'center' }}>
        <div className="nt-search" style={{ flex: 1, minWidth: '220px', maxWidth: '400px' }}>
          <Search size={16} className="nt-search-icon" />
          <input
            type="text"
            className="nt-search-input"
            placeholder="Search datasets or sources..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <span className="nt-badge nt-badge-bullish">100% Free Sources</span>
      </div>

      <div className="nt-panel-flush">
        <table>
          <thead>
            <tr>
              <th>Dataset Name</th>
              <th>Source</th>
              <th>Format</th>
              <th>Status</th>
              <th>Quality</th>
              <th>Updated</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((ds) => (
              <tr key={ds.name}>
                <td className="font-semibold text-primary">{ds.name}</td>
                <td className="mono text-xs text-secondary">{ds.source}</td>
                <td className="mono text-xs text-tertiary">{ds.type}</td>
                <td>
                  <span className={`nt-badge ${ds.status === 'ACTIVE' ? 'nt-badge-bullish' : 'nt-badge-info'}`}>
                    {ds.status}
                  </span>
                </td>
                <td>
                  <div className="nt-score-bar" style={{ width: '90px' }}>
                    <div className="nt-score-bar-track">
                      <div
                        className={`nt-score-bar-fill ${ds.quality >= 90 ? 'bullish' : 'neutral'}`}
                        style={{ width: `${ds.quality}%` }}
                      />
                    </div>
                  </div>
                </td>
                <td className="mono text-xs text-tertiary">{ds.lastUpdated}</td>
                <td style={{ textAlign: 'right' }}>
                  <button
                    className="nt-btn-icon"
                    onClick={() => downloadJson(ds)}
                    title="Export dataset metadata JSON"
                    aria-label={`Download ${ds.name} metadata`}
                  >
                    <Download size={14} />
                  </button>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={7} style={{ textAlign: 'center', padding: 'var(--space-6)', color: 'var(--text-muted)' }}>
                  No datasets matched &ldquo;{search}&rdquo;.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}
