import { useEffect, useMemo, useState } from 'react'
import { useMarketStore, useUIStore } from '../store'
import { fetchWatchlist } from '../services/api'

const TICKER_SYMBOLS = [
  '^NSEI',
  '^BSESN',
  '^NSEBANK',
  'RELIANCE.NS',
  'TCS.NS',
  'INFY.NS',
  'HDFCBANK.NS',
  'ICICIBANK.NS',
  'WIPRO.NS',
  'SBIN.NS',
  'BHARTIARTL.NS',
  'ITC.NS',
]

const DISPLAY_NAMES = {
  '^NSEI': 'NIFTY 50',
  '^BSESN': 'SENSEX',
  '^NSEBANK': 'BANK NIFTY',
}

const REFERENCE_QUOTES = [
  { symbol: 'NIFTY 50', price: 24318.45, change: 112.60, changePercent: 0.47 },
  { symbol: 'SENSEX', price: 80142.30, change: 348.20, changePercent: 0.44 },
  { symbol: 'BANK NIFTY', price: 52184.10, change: -164.35, changePercent: -0.31 },
  { symbol: 'RELIANCE', price: 1294.80, change: 18.40, changePercent: 1.44, fullSymbol: 'RELIANCE.NS' },
  { symbol: 'TCS', price: 4128.50, change: 42.15, changePercent: 1.03, fullSymbol: 'TCS.NS' },
  { symbol: 'INFY', price: 1896.20, change: -14.80, changePercent: -0.77, fullSymbol: 'INFY.NS' },
  { symbol: 'HDFCBANK', price: 1742.65, change: 11.30, changePercent: 0.65, fullSymbol: 'HDFCBANK.NS' },
  { symbol: 'ICICIBANK', price: 1318.40, change: 9.75, changePercent: 0.74, fullSymbol: 'ICICIBANK.NS' },
  { symbol: 'WIPRO', price: 298.75, change: -4.25, changePercent: -1.40, fullSymbol: 'WIPRO.NS' },
  { symbol: 'SBIN', price: 842.90, change: 7.15, changePercent: 0.86, fullSymbol: 'SBIN.NS' },
  { symbol: 'BHARTIARTL', price: 1612.30, change: 21.60, changePercent: 1.36, fullSymbol: 'BHARTIARTL.NS' },
  { symbol: 'ITC', price: 478.15, change: -1.85, changePercent: -0.39, fullSymbol: 'ITC.NS' },
]

export default function MarketTickerBar({ onSelectSymbol }) {
  const setActiveSymbol = useMarketStore((s) => s.setActiveSymbol)
  const backendConnected = useUIStore((s) => s.backendConnected)
  const [liveQuotes, setLiveQuotes] = useState([])

  useEffect(() => {
    let active = true
    const load = async () => {
      const data = await fetchWatchlist(TICKER_SYMBOLS)
      if (!active || !data?.stocks?.length) return
      const mapped = data.stocks.map((s) => {
        const raw = s.symbol || ''
        const isIndex = raw.startsWith('^')
        return {
          symbol: DISPLAY_NAMES[raw] || raw.replace('.NS', '').replace('.BO', ''),
          fullSymbol: isIndex ? null : raw,
          price: Number(s.price) || 0,
          change: Number(s.change) || 0,
          changePercent: Number(s.change_percent ?? s.change) || 0,
        }
      })
      setLiveQuotes(mapped)
    }

    load()
    const timer = setInterval(load, 20000)
    return () => {
      active = false
      clearInterval(timer)
    }
  }, [backendConnected])

  const isLive = liveQuotes.length > 0
  const items = useMemo(() => (isLive ? liveQuotes : REFERENCE_QUOTES), [isLive, liveQuotes])

  const handleClick = (item) => {
    if (!item.fullSymbol) return
    setActiveSymbol(item.fullSymbol)
    if (onSelectSymbol) onSelectSymbol(item.fullSymbol)
  }

  const renderStrip = (prefix) =>
    items.map((item) => {
      const isUp = item.changePercent > 0
      const isDown = item.changePercent < 0
      const color = isUp
        ? 'var(--color-bullish)'
        : isDown
          ? 'var(--color-bearish)'
          : 'var(--text-tertiary)'
      const arrow = isUp ? '▲' : isDown ? '▼' : '•'

      return (
        <button
          key={`${prefix}-${item.symbol}`}
          type="button"
          onClick={() => handleClick(item)}
          className="nt-ticker-item"
          title={item.fullSymbol ? `Inspect ${item.symbol}` : item.symbol}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '7px',
            padding: '0 18px',
            height: '100%',
            background: 'transparent',
            border: 'none',
            borderRight: '1px solid var(--border-secondary)',
            cursor: item.fullSymbol ? 'pointer' : 'default',
            whiteSpace: 'nowrap',
            flexShrink: 0,
          }}
        >
          <span className="mono" style={{ fontSize: '11px', fontWeight: 700, color: 'var(--text-primary)', letterSpacing: '0.03em' }}>
            {item.symbol}
          </span>
          <span className="mono" style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>
            {item.price ? item.price.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : '—'}
          </span>
          <span className="mono" style={{ fontSize: '11px', fontWeight: 600, color, display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
            <span style={{ fontSize: '9px' }}>{arrow}</span>
            {item.changePercent > 0 ? '+' : ''}{item.changePercent.toFixed(2)}%
          </span>
        </button>
      )
    })

  return (
    <div
      className="nt-ticker-bar"
      aria-label="Real-time market ticker"
      style={{
        height: '32px',
        display: 'flex',
        alignItems: 'center',
        background: 'var(--bg-primary)',
        borderBottom: '1px solid var(--border-primary)',
        overflow: 'hidden',
        flexShrink: 0,
        position: 'relative',
      }}
    >
      <div
        style={{
          height: '100%',
          padding: '0 12px',
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          background: 'var(--bg-secondary)',
          borderRight: '1px solid var(--border-primary)',
          zIndex: 2,
          flexShrink: 0,
        }}
      >
        <span className={`nt-status-dot ${isLive ? 'online' : 'connecting'}`} style={{ width: '6px', height: '6px' }} />
        <span
          className="mono"
          style={{
            fontSize: '10px',
            fontWeight: 600,
            letterSpacing: '0.08em',
            color: isLive ? 'var(--color-bullish)' : 'var(--color-warning)',
          }}
        >
          {isLive ? 'LIVE TAPE' : 'SAMPLE TAPE'}
        </span>
      </div>

      <div style={{ flex: 1, overflow: 'hidden', height: '100%', display: 'flex', alignItems: 'center' }}>
        <div className="nt-ticker-track">
          {renderStrip('a')}
          {renderStrip('b')}
        </div>
      </div>

      <style>{`
        .nt-ticker-track {
          display: flex;
          align-items: center;
          height: 100%;
          width: max-content;
          animation: nt-ticker-scroll 38s linear infinite;
        }
        .nt-ticker-bar:hover .nt-ticker-track {
          animation-play-state: paused;
        }
        .nt-ticker-item:hover {
          background: var(--bg-surface-hover) !important;
        }
        @keyframes nt-ticker-scroll {
          0% {
            transform: translateX(0);
          }
          100% {
            transform: translateX(-50%);
          }
        }
      `}</style>
    </div>
  )
}
