import { useEffect, useMemo } from 'react'
import { List, TrendingUp, TrendingDown, Plus, ArrowRight } from 'lucide-react'
import { useMarketStore } from '../store'
import { useNavigate } from 'react-router-dom'

export default function Watchlists() {
  const navigate = useNavigate()
  const watchlist = useMarketStore((s) => s.watchlist)
  const fetchWatchlistData = useMarketStore((s) => s.fetchWatchlistData)
  const setActiveSymbol = useMarketStore((s) => s.setActiveSymbol)

  useEffect(() => {
    if (watchlist.length === 0) fetchWatchlistData()
  }, [watchlist.length, fetchWatchlistData])

  const sortedWatchlist = useMemo(() => {
    return [...watchlist].sort((a, b) => (b.change_percent || 0) - (a.change_percent || 0))
  }, [watchlist])

  const handleAssetClick = (symbol) => {
    setActiveSymbol(symbol)
    navigate('/workspace')
  }

  return (
    <div className="nt-page">
      <div className="nt-page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
          <List size={22} style={{ color: 'var(--accent-primary)' }} />
          <div>
            <h1 className="nt-page-title">Watchlists</h1>
            <p className="nt-page-subtitle">Monitor assets with real-time research status</p>
          </div>
        </div>
        <button className="nt-btn nt-btn-primary nt-btn-sm">
          <Plus size={14} /> Add Asset
        </button>
      </div>

      {/* Summary */}
      <div className="nt-metrics-grid" style={{ marginBottom: 'var(--space-5)' }}>
        <div className="nt-metric-card">
          <span className="nt-metric-label">Total Assets</span>
          <span className="nt-metric-value">{watchlist.length}</span>
        </div>
        <div className="nt-metric-card">
          <span className="nt-metric-label">Gainers</span>
          <span className="nt-metric-value text-bullish">{watchlist.filter(s => (s.change_percent || 0) > 0).length}</span>
        </div>
        <div className="nt-metric-card">
          <span className="nt-metric-label">Losers</span>
          <span className="nt-metric-value text-bearish">{watchlist.filter(s => (s.change_percent || 0) < 0).length}</span>
        </div>
      </div>

      {/* Watchlist table */}
      <div className="nt-panel-flush">
        {sortedWatchlist.length === 0 ? (
          <div className="nt-empty-state">
            <List size={28} className="nt-empty-state-icon" />
            <span className="nt-empty-state-title">No assets in watchlist</span>
            <span className="nt-empty-state-text">Connect to the backend to load your watchlist data</span>
          </div>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Symbol</th>
                <th>Price</th>
                <th>Change</th>
                <th>Trend</th>
                <th>Sentiment</th>
                <th>Signal</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {sortedWatchlist.map((stock) => (
                <tr
                  key={stock.symbol}
                  onClick={() => handleAssetClick(stock.symbol)}
                  style={{ cursor: 'pointer' }}
                >
                  <td>
                    <span className="mono font-semibold text-primary">{stock.name || stock.symbol?.replace('.NS', '')}</span>
                    <div className="mono" style={{ fontSize: '10px', color: 'var(--text-muted)' }}>{stock.symbol}</div>
                  </td>
                  <td className="mono">{stock.price ? `₹${stock.price.toLocaleString(undefined, { minimumFractionDigits: 2 })}` : '—'}</td>
                  <td>
                    <span className={`nt-data-change mono ${(stock.change_percent || 0) > 0 ? 'positive' : (stock.change_percent || 0) < 0 ? 'negative' : ''}`}>
                      {stock.change_percent != null ? `${stock.change_percent > 0 ? '+' : ''}${stock.change_percent.toFixed(2)}%` : '—'}
                    </span>
                  </td>
                  <td>
                    {(stock.change_percent || 0) > 0
                      ? <TrendingUp size={14} style={{ color: 'var(--color-bullish)' }} />
                      : (stock.change_percent || 0) < 0
                        ? <TrendingDown size={14} style={{ color: 'var(--color-bearish)' }} />
                        : <span style={{ color: 'var(--text-muted)' }}>—</span>
                    }
                  </td>
                  <td>
                    {stock.sentiment ? (
                      <span className={`nt-badge ${stock.sentiment === 'positive' ? 'nt-badge-bullish' : stock.sentiment === 'negative' ? 'nt-badge-bearish' : 'nt-badge-neutral'}`}>
                        {stock.sentiment}
                      </span>
                    ) : <span style={{ color: 'var(--text-muted)' }}>—</span>}
                  </td>
                  <td>
                    {stock.signal ? (
                      <span className={`nt-badge ${stock.signal.toLowerCase().includes('buy') ? 'nt-badge-bullish' : stock.signal.toLowerCase().includes('sell') ? 'nt-badge-bearish' : 'nt-badge-neutral'}`}>
                        {stock.signal}
                      </span>
                    ) : <span style={{ color: 'var(--text-muted)' }}>—</span>}
                  </td>
                  <td>
                    <ArrowRight size={14} style={{ color: 'var(--text-muted)' }} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  )
}
