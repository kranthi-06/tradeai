import { Database, Search, Download, HardDrive } from 'lucide-react'

const dummyDatasets = [
  {
    name: 'Financial News Corpus',
    size: '42.8 GB',
    records: '12.4M',
    type: 'Text / JSON',
    source: 'Aggregated News APIs',
    status: 'ACTIVE',
    quality: 94,
    lastUpdated: '10 mins ago'
  },
  {
    name: 'Market OHLC 1m (Crypto)',
    size: '184.2 GB',
    records: '840M',
    type: 'Time-Series / Parquet',
    source: 'Binance / Coinbase',
    status: 'ACTIVE',
    quality: 99,
    lastUpdated: 'Live Stream'
  },
  {
    name: 'Chart Image Patterns',
    size: '12.4 GB',
    records: '450K',
    type: 'Image / WebP',
    source: 'Synthetic + Annotated',
    status: 'ARCHIVED',
    quality: 82,
    lastUpdated: '2 months ago'
  }
]

export default function Datasets() {
  return (
    <div className="nt-page">
      <div className="nt-page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
          <Database size={22} style={{ color: 'var(--accent-primary)' }} />
          <div>
            <h1 className="nt-page-title">Dataset Explorer</h1>
            <p className="nt-page-subtitle">Manage and inspect data corpuses used for model training and inference</p>
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 'var(--space-4)', marginBottom: 'var(--space-6)' }}>
        <div className="nt-search" style={{ flex: 1, maxWidth: '400px' }}>
          <Search size={16} className="nt-search-icon" />
          <input type="text" className="nt-search-input" placeholder="Search datasets..." />
        </div>
        <button className="nt-btn nt-btn-primary">
          <HardDrive size={14} /> Connect Source
        </button>
      </div>

      <div className="nt-panel-flush">
        <table>
          <thead>
            <tr>
              <th>Dataset Name</th>
              <th>Size</th>
              <th>Records</th>
              <th>Format</th>
              <th>Status</th>
              <th>Quality Score</th>
              <th>Last Updated</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {dummyDatasets.map((ds, i) => (
              <tr key={i}>
                <td className="font-semibold text-primary">{ds.name}</td>
                <td className="mono text-xs">{ds.size}</td>
                <td className="mono text-xs">{ds.records}</td>
                <td className="mono text-xs text-tertiary">{ds.type}</td>
                <td>
                  <span className={`nt-badge ${ds.status === 'ACTIVE' ? 'nt-badge-bullish' : 'nt-badge-neutral'}`}>
                    {ds.status}
                  </span>
                </td>
                <td>
                  <div className="nt-score-bar" style={{ width: '80px' }}>
                    <div className="nt-score-bar-track">
                      <div
                        className={`nt-score-bar-fill ${ds.quality > 90 ? 'bullish' : 'warning'}`}
                        style={{ width: `${ds.quality}%` }}
                      />
                    </div>
                  </div>
                </td>
                <td className="mono text-xs text-tertiary">{ds.lastUpdated}</td>
                <td style={{ textAlign: 'right' }}>
                  <button className="nt-btn-icon text-tertiary hover:text-primary">
                    <Download size={14} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  )
}
