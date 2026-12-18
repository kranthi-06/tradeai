import { useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  TrendingUp, TrendingDown, FlaskConical, ScanEye, Radio,
  Newspaper, Brain, LayoutPanelLeft, ArrowRight, Activity,
  List, Beaker, Database, BookOpen, ShieldCheck
} from 'lucide-react'
import { useMarketStore, useSignalStore, useSentimentStore, useUIStore } from '../store'

const QUICK_TOOLS = [
  { label: 'Research Lab', desc: 'Multi-window desk', path: '/lab', icon: FlaskConical, accent: 'var(--color-bullish)' },
  { label: 'Market Explorer', desc: 'Live TradingView + RSI', path: '/market', icon: TrendingUp, accent: 'var(--accent-secondary)' },
  { label: 'Chart Vision', desc: 'Upload chart for AI scan', path: '/chart-intelligence', icon: ScanEye, accent: 'var(--color-warning)' },
  { label: 'Signal Lab', desc: 'Score & risk breakdown', path: '/signals', icon: Radio, accent: 'var(--color-bullish)' },
  { label: 'News Sentiment', desc: 'Headline polarity filter', path: '/news', icon: Newspaper, accent: 'var(--accent-secondary)' },
  { label: 'Workspace', desc: 'Split chart + indicators', path: '/workspace', icon: LayoutPanelLeft, accent: 'var(--color-bullish)' },
]

const LOCAL_WATCHLIST_PREVIEW = [
  { symbol: 'RELIANCE.NS', sector: 'Energy', focus: 'High Liquidity' },
  { symbol: 'TCS.NS', sector: 'IT Services', focus: 'Momentum' },
  { symbol: 'INFY.NS', sector: 'IT Services', focus: 'Mean Reversion' },
  { symbol: 'HDFCBANK.NS', sector: 'Banking', focus: 'Index Weight' },
  { symbol: 'ICICIBANK.NS', sector: 'Banking', focus: 'Trend Follow' },
  { symbol: 'SBIN.NS', sector: 'PSU Bank', focus: 'Breakout Watch' },
]

export default function Overview() {
  const navigate = useNavigate()
  const backendConnected = useUIStore((s) => s.backendConnected)
  const watchlist = useMarketStore((s) => s.watchlist)
  const activeSymbol = useMarketStore((s) => s.activeSymbol)
  const setActiveSymbol = useMarketStore((s) => s.setActiveSymbol)
  const fetchWatchlistData = useMarketStore((s) => s.fetchWatchlistData)
  const currentSignal = useSignalStore((s) => s.currentSignal)
  const news = useSentimentStore((s) => s.news)
  const overallSentiment = useSentimentStore((s) => s.overallSentiment)
  const fetchNews = useSentimentStore((s) => s.fetchNews)

  useEffect(() => {
    if (watchlist.length === 0) fetchWatchlistData()
    if (news.length === 0) fetchNews()
  }, [watchlist.length, news.length, fetchWatchlistData, fetchNews])

  const gainers = useMemo(() => watchlist.filter((s) => (s.change_percent || 0) > 0).length, [watchlist])
  const losers = useMemo(() => watchlist.filter((s) => (s.change_percent || 0) < 0).length, [watchlist])

  const openAsset = (symbol) => {
    setActiveSymbol(symbol)
    navigate('/workspace')
  }

  return (
    <div className="nt-page">
      {/* Header */}
      <div className="nt-page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 'var(--space-3)' }}>
        <div>
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', marginBottom: '6px' }}>
            <span className={`nt-status-dot ${backendConnected ? 'online' : 'connecting'}`} />
            <span className="mono text-xs text-tertiary" style={{ letterSpacing: 'var(--tracking-wider)' }}>
              {backendConnected ? 'LIVE API CONNECTED' : 'LOCAL-FIRST WORKSPACE MODE'}
            </span>
          </div>
          <h1 className="nt-page-title">Laboratory Overview</h1>
          <p className="nt-page-subtitle">Your trading research desk — jump into charts, signals, vision analysis, and experiments.</p>
        </div>

        <div style={{ display: 'flex', gap: 'var(--space-2)', flexWrap: 'wrap' }}>
          <button className="nt-btn nt-btn-secondary nt-btn-sm" onClick={() => navigate('/status')}>
            <Activity size={13} /> System Health
          </button>
          <button className="nt-btn nt-btn-primary nt-btn-sm" onClick={() => navigate('/lab')}>
            <FlaskConical size={13} /> Open Research Lab
          </button>
        </div>
      </div>

      {/* Top KPI Row */}
      <div className="nt-metrics-grid" style={{ marginBottom: 'var(--space-5)' }}>
        <div className="nt-metric-card">
          <span className="nt-metric-label">Active Symbol</span>
          <span className="nt-metric-value mono" style={{ fontSize: 'var(--text-lg)' }}>
            {(activeSymbol || 'RELIANCE.NS').replace('.NS', '')}
          </span>
        </div>
        <div className="nt-metric-card">
          <span className="nt-metric-label">Current Signal</span>
          <span className={`nt-metric-value ${
            /buy|bull/i.test(currentSignal?.signal || '') ? 'text-bullish'
              : /sell|bear/i.test(currentSignal?.signal || '') ? 'text-bearish'
              : ''
          }`} style={{ fontSize: 'var(--text-lg)' }}>
            {currentSignal?.signal ? currentSignal.signal.toUpperCase() : 'READY'}
          </span>
        </div>
        <div className="nt-metric-card">
          <span className="nt-metric-label">Market Breadth</span>
          <span className="nt-metric-value mono" style={{ fontSize: 'var(--text-lg)' }}>
            {watchlist.length > 0 ? (
              <>
                <span className="text-bullish">{gainers}↑</span>
                <span style={{ color: 'var(--text-muted)', margin: '0 6px' }}>/</span>
                <span className="text-bearish">{losers}↓</span>
              </>
            ) : (
              `${LOCAL_WATCHLIST_PREVIEW.length} Tracked`
            )}
          </span>
        </div>
        <div className="nt-metric-card">
          <span className="nt-metric-label">News Sentiment</span>
          <span className={`nt-metric-value ${
            overallSentiment === 'positive' ? 'text-bullish'
              : overallSentiment === 'negative' ? 'text-bearish'
              : ''
          }`} style={{ fontSize: 'var(--text-lg)', textTransform: 'capitalize' }}>
            {overallSentiment || 'Free Local'}
          </span>
        </div>
      </div>

      {/* Quick Launch Desk */}
      <div style={{ marginBottom: 'var(--space-6)' }}>
        <div className="nt-sidebar-section-title" style={{ padding: 0, marginBottom: 'var(--space-3)' }}>
          QUICK LAUNCH MODULES
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 'var(--space-3)' }}>
          {QUICK_TOOLS.map((tool) => {
            const Icon = tool.icon
            return (
              <button
                key={tool.path}
                className="nt-panel"
                onClick={() => navigate(tool.path)}
                style={{
                  textAlign: 'left',
                  cursor: 'pointer',
                  padding: 'var(--space-4)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '6px',
                  border: '1px solid var(--border-primary)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                  <Icon size={17} style={{ color: tool.accent }} />
                  <ArrowRight size={13} style={{ color: 'var(--text-muted)' }} />
                </div>
                <div style={{ fontSize: 'var(--text-sm)', fontWeight: 'var(--weight-semibold)', color: 'var(--text-primary)', marginTop: '4px' }}>
                  {tool.label}
                </div>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-tertiary)' }}>
                  {tool.desc}
                </div>
              </button>
            )
          })}
        </div>
      </div>

      {/* Main Split: Watchlist + Right Column */}
      <div className="nt-split nt-split-2-1" style={{ gap: 'var(--space-5)' }}>
        {/* Left: Live or Local Watchlist */}
        <div className="nt-panel-flush">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 'var(--space-4) var(--space-4) var(--space-2)' }}>
            <div className="nt-panel-title">
              <List size={15} style={{ color: 'var(--color-bullish)' }} /> Market Watchlist
            </div>
            <button className="nt-btn nt-btn-ghost nt-btn-sm" onClick={() => navigate('/watchlists')}>
              Manage <ArrowRight size={12} />
            </button>
          </div>
          <table>
            <thead>
              <tr>
                <th>Symbol</th>
                <th>{watchlist.length > 0 ? 'Price' : 'Sector'}</th>
                <th>{watchlist.length > 0 ? 'Change' : 'Strategy Lens'}</th>
                <th style={{ textAlign: 'right' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {watchlist.length > 0
                ? watchlist.slice(0, 6).map((stock) => {
                    const chg = stock.change_percent ?? 0
                    return (
                      <tr key={stock.symbol} onClick={() => openAsset(stock.symbol)} style={{ cursor: 'pointer' }}>
                        <td className="mono font-semibold text-primary">{stock.symbol.replace('.NS', '')}</td>
                        <td className="mono">{stock.price ? `₹${stock.price.toLocaleString(undefined, { minimumFractionDigits: 2 })}` : '—'}</td>
                        <td>
                          <span className={`nt-badge ${chg > 0 ? 'nt-badge-bullish' : chg < 0 ? 'nt-badge-bearish' : 'nt-badge-neutral'}`}>
                            {chg > 0 ? <TrendingUp size={11} /> : chg < 0 ? <TrendingDown size={11} /> : null}
                            {chg > 0 ? '+' : ''}{chg.toFixed(2)}%
                          </span>
                        </td>
                        <td style={{ textAlign: 'right' }} className="mono text-xs text-accent">Analyze →</td>
                      </tr>
                    )
                  })
                : LOCAL_WATCHLIST_PREVIEW.map((row) => (
                    <tr key={row.symbol} onClick={() => openAsset(row.symbol)} style={{ cursor: 'pointer' }}>
                      <td className="mono font-semibold text-primary">{row.symbol.replace('.NS', '')}</td>
                      <td className="text-xs text-secondary">{row.sector}</td>
                      <td><span className="nt-badge nt-badge-neutral">{row.focus}</span></td>
                      <td style={{ textAlign: 'right' }} className="mono text-xs text-accent">Open Chart →</td>
                    </tr>
                  ))}
            </tbody>
          </table>
        </div>

        {/* Right: Research Hub & News */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          <div className="nt-panel">
            <div className="nt-panel-header">
              <div className="nt-panel-title"><Brain size={15} style={{ color: 'var(--accent-secondary)' }} /> Research Bench</div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)' }}>
              {[
                { label: 'Experiments', path: '/experiments', icon: Beaker },
                { label: 'Datasets (Free)', path: '/datasets', icon: Database },
                { label: 'Findings Library', path: '/findings', icon: BookOpen },
                { label: 'AI Analysis Desk', path: '/analysis', icon: Brain },
              ].map((item) => {
                const Icon = item.icon
                return (
                  <button
                    key={item.path}
                    className="nt-nav-item"
                    onClick={() => navigate(item.path)}
                    style={{ justifyContent: 'space-between' }}
                  >
                    <span style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <Icon size={15} style={{ color: 'var(--text-muted)' }} />
                      {item.label}
                    </span>
                    <ArrowRight size={13} style={{ color: 'var(--text-muted)' }} />
                  </button>
                )
              })}
            </div>
          </div>

          <div className="nt-panel">
            <div className="nt-panel-header">
              <div className="nt-panel-title"><ShieldCheck size={15} style={{ color: 'var(--color-bullish)' }} /> Free Stack Status</div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: 'var(--text-xs)' }}>
              <div className="nt-data-pair">
                <span className="text-tertiary">Charts</span>
                <span className="text-bullish mono">TradingView Free</span>
              </div>
              <div className="nt-data-pair">
                <span className="text-tertiary">Market Data</span>
                <span className="text-bullish mono">yfinance Free</span>
              </div>
              <div className="nt-data-pair">
                <span className="text-tertiary">Vision AI</span>
                <span className="text-primary mono">Local OpenCV / YOLO</span>
              </div>
              <div className="nt-data-pair">
                <span className="text-tertiary">Paid Keys</span>
                <span className="text-bullish mono">None Required</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
