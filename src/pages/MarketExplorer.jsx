import { useState, useCallback, useEffect, useRef } from 'react'
import {
  TrendingUp, Search, BarChart3, Activity, Clock,
  Plus, Minus as MinusIcon, ChevronDown
} from 'lucide-react'
import { useMarketStore, useSignalStore } from '../store'
import { fetchStockInfo } from '../services/api'

const TIMEFRAMES = [
  { id: '1d', label: '1D' },
  { id: '1w', label: '1W' },
  { id: '1m', label: '1M' },
  { id: '3m', label: '3M' },
  { id: '1y', label: '1Y' },
  { id: '5y', label: '5Y' },
]

const INDICATORS = [
  { id: 'rsi', label: 'RSI', description: 'Relative Strength Index' },
  { id: 'macd', label: 'MACD', description: 'Moving Average Convergence Divergence' },
  { id: 'ema20', label: 'EMA 20', description: '20-period Exponential Moving Average' },
  { id: 'ema50', label: 'EMA 50', description: '50-period Exponential Moving Average' },
  { id: 'sma200', label: 'SMA 200', description: '200-period Simple Moving Average' },
  { id: 'bollinger', label: 'Bollinger Bands', description: 'Bollinger Bands (20, 2)' },
  { id: 'volume', label: 'Volume', description: 'Trading Volume' },
  { id: 'atr', label: 'ATR', description: 'Average True Range' },
]

const POPULAR_SYMBOLS = [
  'RELIANCE.NS', 'TCS.NS', 'INFY.NS', 'HDFCBANK.NS',
  'ICICIBANK.NS', 'WIPRO.NS', 'SBIN.NS', 'BHARTIARTL.NS',
]

function IndicatorValue({ label, value, unit = '' }) {
  if (value == null) return null
  return (
    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 'var(--space-2) 0', borderBottom: '1px solid var(--border-secondary)' }}>
      <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-tertiary)' }}>{label}</span>
      <span className="mono" style={{ fontSize: 'var(--text-sm)', color: 'var(--text-primary)' }}>
        {typeof value === 'number' ? value.toFixed(2) : value}{unit}
      </span>
    </div>
  )
}

export default function MarketExplorer() {
  const activeSymbol = useMarketStore((s) => s.activeSymbol)
  const setActiveSymbol = useMarketStore((s) => s.setActiveSymbol)
  const activeTimeframe = useMarketStore((s) => s.activeTimeframe)
  const setActiveTimeframe = useMarketStore((s) => s.setActiveTimeframe)
  const livePrice = useMarketStore((s) => s.livePrice)
  const priceChange = useMarketStore((s) => s.priceChange)
  const priceChangePercent = useMarketStore((s) => s.priceChangePercent)
  const volume = useMarketStore((s) => s.volume)
  const isLoading = useMarketStore((s) => s.isLoading)
  const indicators = useSignalStore((s) => s.indicators)

  const [searchQuery, setSearchQuery] = useState('')
  const [activeIndicators, setActiveIndicators] = useState(['rsi', 'macd', 'volume'])
  const [stockInfo, setStockInfo] = useState(null)
  const chartRef = useRef(null)

  const cleanSymbol = activeSymbol?.replace('.NS', '').replace('.BO', '') || ''

  // Fetch stock info when symbol changes
  useEffect(() => {
    if (!activeSymbol) return
    fetchStockInfo(activeSymbol).then((data) => {
      if (data) setStockInfo(data)
    })
  }, [activeSymbol])

  const handleSearch = useCallback((e) => {
    setSearchQuery(e.target.value)
  }, [])

  const selectSymbol = useCallback((sym) => {
    setActiveSymbol(sym)
    setSearchQuery('')
  }, [setActiveSymbol])

  const toggleIndicator = useCallback((id) => {
    setActiveIndicators((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    )
  }, [])

  const filteredSymbols = searchQuery
    ? POPULAR_SYMBOLS.filter((s) => s.toLowerCase().includes(searchQuery.toLowerCase()))
    : []

  return (
    <div className="nt-page">
      {/* Page Header */}
      <div className="nt-page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
          <TrendingUp size={22} style={{ color: 'var(--accent-primary)' }} />
          <div>
            <h1 className="nt-page-title">Market Explorer</h1>
            <p className="nt-page-subtitle">Explore financial assets with real-time data and technical indicators</p>
          </div>
        </div>
      </div>

      {/* Search */}
      <div style={{ marginBottom: 'var(--space-4)', position: 'relative' }}>
        <div className="nt-search">
          <Search size={14} className="nt-search-icon" />
          <input
            className="nt-search-input"
            type="text"
            placeholder="Search assets (e.g., RELIANCE, TCS, INFY...)"
            value={searchQuery}
            onChange={handleSearch}
          />
        </div>
        {filteredSymbols.length > 0 && (
          <div style={{
            position: 'absolute', top: '100%', left: 0, right: 0, zIndex: 'var(--z-dropdown)',
            background: 'var(--bg-panel)', border: '1px solid var(--border-primary)',
            borderRadius: 'var(--radius-md)', marginTop: '4px', boxShadow: 'var(--shadow-lg)',
          }}>
            {filteredSymbols.map((sym) => (
              <button
                key={sym}
                className="nt-nav-item"
                onClick={() => selectSymbol(sym)}
                style={{ width: '100%', borderRadius: 0 }}
              >
                <span className="mono font-medium">{sym.replace('.NS', '')}</span>
                <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>NSE</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Quick asset pills */}
      <div style={{ display: 'flex', gap: 'var(--space-1)', flexWrap: 'wrap', marginBottom: 'var(--space-5)' }}>
        {POPULAR_SYMBOLS.map((sym) => (
          <button
            key={sym}
            className={`nt-tab-pill ${activeSymbol === sym ? 'active' : ''}`}
            onClick={() => selectSymbol(sym)}
          >
            {sym.replace('.NS', '')}
          </button>
        ))}
      </div>

      {/* Asset Overview */}
      <div className="nt-split nt-split-3-1" style={{ marginBottom: 'var(--space-5)' }}>
        <div>
          {/* Price header */}
          <div style={{ marginBottom: 'var(--space-4)' }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 'var(--space-3)', marginBottom: 'var(--space-1)' }}>
              <span className="mono" style={{ fontSize: 'var(--text-3xl)', fontWeight: 'var(--weight-bold)', color: 'var(--text-primary)' }}>
                {cleanSymbol}
              </span>
              <span className="nt-badge nt-badge-accent">NSE</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 'var(--space-3)' }}>
              <span className="mono" style={{ fontSize: 'var(--text-2xl)', fontWeight: 'var(--weight-bold)', color: 'var(--text-primary)' }}>
                {livePrice ? `₹${livePrice.toLocaleString(undefined, { minimumFractionDigits: 2 })}` : '—'}
              </span>
              {priceChangePercent != null && (
                <span className={`nt-data-change mono ${priceChangePercent > 0 ? 'positive' : priceChangePercent < 0 ? 'negative' : ''}`}
                  style={{ fontSize: 'var(--text-md)' }}
                >
                  {priceChangePercent > 0 ? '+' : ''}{priceChangePercent.toFixed(2)}%
                </span>
              )}
              {isLoading && <div className="nt-loading-spinner" />}
            </div>
          </div>

          {/* Timeframe selector */}
          <div className="nt-tabs-pills" style={{ marginBottom: 'var(--space-4)', display: 'inline-flex' }}>
            {TIMEFRAMES.map((tf) => (
              <button
                key={tf.id}
                className={`nt-tab-pill ${activeTimeframe === tf.id ? 'active' : ''}`}
                onClick={() => setActiveTimeframe(tf.id)}
              >
                {tf.label}
              </button>
            ))}
          </div>

          {/* Chart area */}
          <div ref={chartRef} className="nt-panel-flush" style={{ height: '400px', marginBottom: 'var(--space-4)' }}>
            <div style={{
              width: '100%', height: '100%',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: 'var(--chart-bg)',
            }}>
              {activeSymbol ? (
                <iframe
                  key={`${activeSymbol}-${activeTimeframe}`}
                  src={`https://s.tradingview.com/widgetembed/?frameElementId=tv_chart&symbol=NSE:${cleanSymbol}&interval=${activeTimeframe === '1d' ? 'D' : activeTimeframe === '1w' ? 'W' : activeTimeframe === '1m' ? 'M' : 'D'}&theme=${document.documentElement.getAttribute('data-theme') === 'research-light' ? 'light' : 'dark'}&style=1&locale=en&toolbar_bg=transparent&enable_publishing=false&hide_top_toolbar=0&hide_side_toolbar=0&allow_symbol_change=1&save_image=false&withdateranges=1&hide_volume=false`}
                  style={{ width: '100%', height: '100%', border: 'none', borderRadius: 'var(--radius-md)' }}
                  title="TradingView Chart"
                  loading="lazy"
                />
              ) : (
                <div className="nt-empty-state">
                  <BarChart3 size={32} className="nt-empty-state-icon" />
                  <span className="nt-empty-state-title">Select an asset</span>
                  <span className="nt-empty-state-text">Search or click on an asset above to view its chart</span>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Right panel: Quick Stats + Indicators */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          {/* Quick stats */}
          <div className="nt-panel">
            <div className="nt-panel-title" style={{ marginBottom: 'var(--space-3)' }}>
              <Activity size={14} />
              Market Data
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
              <IndicatorValue label="Volume" value={volume ? `${(volume / 1e6).toFixed(1)}M` : null} />
              <IndicatorValue label="Change" value={priceChange} />
              {stockInfo?.market_cap && <IndicatorValue label="Market Cap" value={`₹${(stockInfo.market_cap / 1e9).toFixed(0)}B`} />}
              {stockInfo?.pe_ratio && <IndicatorValue label="P/E Ratio" value={stockInfo.pe_ratio} />}
            </div>
          </div>

          {/* Technical Indicators */}
          <div className="nt-panel">
            <div className="nt-panel-title" style={{ marginBottom: 'var(--space-3)' }}>
              <BarChart3 size={14} />
              Technical Indicators
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 0 }}>
              <IndicatorValue label="RSI (14)" value={indicators.rsi} />
              <IndicatorValue label="EMA 20" value={indicators.ema20} />
              <IndicatorValue label="EMA 50" value={indicators.ema50} />
              <IndicatorValue label="SMA 200" value={indicators.sma200} />
              <IndicatorValue label="ATR" value={indicators.atr} />
              <IndicatorValue label="VWAP" value={indicators.vwap} />
              {indicators.momentum != null && <IndicatorValue label="Momentum" value={indicators.momentum} />}
              {indicators.overallScore != null && (
                <div style={{ marginTop: 'var(--space-3)' }}>
                  <div className="nt-score-bar">
                    <div className="nt-score-bar-label">
                      <span>Overall Score</span>
                      <span className="mono">{(indicators.overallScore * 100).toFixed(0)}%</span>
                    </div>
                    <div className="nt-score-bar-track">
                      <div
                        className={`nt-score-bar-fill ${indicators.overallScore > 0.6 ? 'bullish' : indicators.overallScore > 0.4 ? 'neutral' : 'bearish'}`}
                        style={{ width: `${indicators.overallScore * 100}%` }}
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Indicator toggles */}
          <div className="nt-panel">
            <div className="nt-panel-title" style={{ marginBottom: 'var(--space-3)' }}>
              Add/Remove Indicators
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
              {INDICATORS.map((ind) => {
                const isActive = activeIndicators.includes(ind.id)
                return (
                  <button
                    key={ind.id}
                    className={`nt-nav-item ${isActive ? 'active' : ''}`}
                    onClick={() => toggleIndicator(ind.id)}
                    style={{ padding: 'var(--space-1) var(--space-2)', fontSize: 'var(--text-xs)' }}
                  >
                    {isActive ? <MinusIcon size={12} /> : <Plus size={12} />}
                    <span>{ind.label}</span>
                  </button>
                )
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
