import { useEffect, useMemo, useState } from 'react'
import { List, TrendingUp, TrendingDown, Plus, ArrowRight, Trash2, X } from 'lucide-react'
import { useMarketStore } from '../store'
import { useNavigate } from 'react-router-dom'

const CUSTOM_WATCHLIST_KEY = 'neurotrade-custom-watchlist'

function loadCustomSymbols() {
  try {
    const raw = localStorage.getItem(CUSTOM_WATCHLIST_KEY)
    const parsed = raw ? JSON.parse(raw) : []
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

export default function Watchlists() {
  const navigate = useNavigate()
  const watchlist = useMarketStore((s) => s.watchlist)
  const fetchWatchlistData = useMarketStore((s) => s.fetchWatchlistData)
  const setActiveSymbol = useMarketStore((s) => s.setActiveSymbol)

  const [customSymbols, setCustomSymbols] = useState(loadCustomSymbols)
  const [showAdd, setShowAdd] = useState(false)
  const [newSymbol, setNewSymbol] = useState('')

  useEffect(() => {
    if (watchlist.length === 0) fetchWatchlistData()
  }, [watchlist.length, fetchWatchlistData])

  const saveCustomSymbols = (next) => {
    setCustomSymbols(next)
    try { localStorage.setItem(CUSTOM_WATCHLIST_KEY, JSON.stringify(next)) } catch {}
  }

  const handleAdd = (e) => {
    e.preventDefault()
    const clean = newSymbol.trim().toUpperCase()
    if (!clean) return
    const formatted = clean.includes('.') ? clean : `${clean}.NS`
    if (!customSymbols.includes(formatted)) {
      saveCustomSymbols([formatted, ...customSymbols])
    }
    setNewSymbol('')
    setShowAdd(false)
  }

  const handleRemoveCustom = (e, symbol) => {
    e.stopPropagation()
    saveCustomSymbols(customSymbols.filter((s) => s !== symbol))
  }

  const mergedWatchlist = useMemo(() => {
    const existingKeys = new Set(watchlist.map((w) => w.symbol))
    const customRows = customSymbols
      .filter((sym) => !existingKeys.has(sym))
      .map((sym) => ({
        symbol: sym,
        name: sym.replace('.NS', '').replace('.BO', ''),
        price: null,
        change_percent: null,
        sentiment: null,
        signal: null,
        isCustom: true,
      }))
    return [...customRows, ...watchlist].sort((a, b) => (b.change_percent || -999) - (a.change_percent || -999))
  }, [watchlist, customSymbols])

  const handleAssetClick = (symbol) => {
    setActiveSymbol(symbol)
    navigate('/workspace')
  }

  return (
    <div className="nt-page">
      <div className="nt-page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 'var(--space-3)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
          <List size={22} style={{ color: 'var(--accent-primary)' }} />
          <div>
            <h1 className="nt-page-title">Watchlists</h1>
            <p className="nt-page-subtitle">Monitor tracked equities and open any asset directly in the Workspace</p>
          </div>
        </div>
        <button className="nt-btn nt-btn-primary nt-btn-sm" onClick={() => setShowAdd((v) => !v)}>
          {showAdd ? <><X size={14} /> Cancel</> : <><Plus size={14} /> Add Asset</>}
        </button>
      </div>

      {showAdd && (
        <form onSubmit={handleAdd} className="nt-panel" style={{ marginBottom: 'var(--space-5)', display: 'flex', gap: 'var(--space-3)', alignItems: 'center', flexWrap: 'wrap' }}>
          <input
            type="text"
            className="nt-search-input"
            style={{ flex: 1, minWidth: '220px', paddingLeft: '12px', border: '1px solid var(--border-primary)', borderRadius: 'var(--radius-sm)', height: '36px', background: 'var(--bg-input)' }}
            placeholder="Enter ticker (e.g. TATAMOTORS, AAPL, INFY.NS)..."
            value={newSymbol}
            onChange={(e) => setNewSymbol(e.target.value)}
            autoFocus
          />
          <button type="submit" className="nt-btn nt-btn-primary nt-btn-sm">Save to Watchlist</button>
        </form>
      )}

      <div className="nt-metrics-grid" style={{ marginBottom: 'var(--space-5)' }}>
        <div className="nt-metric-card">
          <span className="nt-metric-label">Total Assets</span>
          <span className="nt-metric-value">{mergedWatchlist.length}</span>
        </div>
        <div className="nt-metric-card">
          <span className="nt-metric-label">Gainers</span>
          <span className="nt-metric-value text-bullish">{mergedWatchlist.filter((s) => (s.change_percent || 0) > 0).length}</span>
        </div>
        <div className="nt-metric-card">
          <span className="nt-metric-label">Losers</span>
          <span className="nt-metric-value text-bearish">{mergedWatchlist.filter((s) => (s.change_percent || 0) < 0).length}</span>
        </div>
      </div>

      <div className="nt-panel-flush">
        {mergedWatchlist.length === 0 ? (
          <div className="nt-empty-state">
            <List size={28} className="nt-empty-state-icon" />
            <span className="nt-empty-state-title">No assets in watchlist</span>
            <span className="nt-empty-state-text">Add a ticker above or start the free local backend to load live market data.</span>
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
              {mergedWatchlist.map((stock) => (
                <tr
                  key={stock.symbol}
                  onClick={() => handleAssetClick(stock.symbol)}
                  style={{ cursor: 'pointer' }}
                >
                  <td>
                    <span className="mono font-semibold text-primary">{stock.name || stock.symbol?.replace('.NS', '')}</span>
                    <div className="mono" style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
                      {stock.symbol}{stock.isCustom ? ' · Saved locally' : ''}
                    </div>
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
                  <td style={{ textAlign: 'right' }}>
                    <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                      {stock.isCustom && (
                        <button
                          className="nt-btn-icon"
                          onClick={(e) => handleRemoveCustom(e, stock.symbol)}
                          title="Remove from watchlist"
                          aria-label={`Remove ${stock.symbol}`}
                        >
                          <Trash2 size={13} />
                        </button>
                      )}
                      <ArrowRight size={14} style={{ color: 'var(--text-muted)' }} />
                    </div>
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
