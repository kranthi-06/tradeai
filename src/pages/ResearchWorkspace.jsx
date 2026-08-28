import { useState, useCallback } from 'react'
import { LayoutPanelLeft, Brain, BarChart3, Newspaper, Zap, Settings } from 'lucide-react'
import { useMarketStore, useSignalStore, useSentimentStore } from '../store'

const ASSETS = [
  'RELIANCE.NS', 'TCS.NS', 'INFY.NS', 'HDFCBANK.NS',
  'ICICIBANK.NS', 'WIPRO.NS', 'SBIN.NS', 'BHARTIARTL.NS',
]

const TIMEFRAMES = ['1d', '1w', '1m', '3m', '1y']

export default function ResearchWorkspace() {
  const activeSymbol = useMarketStore((s) => s.activeSymbol)
  const setActiveSymbol = useMarketStore((s) => s.setActiveSymbol)
  const activeTimeframe = useMarketStore((s) => s.activeTimeframe)
  const setActiveTimeframe = useMarketStore((s) => s.setActiveTimeframe)
  const livePrice = useMarketStore((s) => s.livePrice)
  const priceChangePercent = useMarketStore((s) => s.priceChangePercent)
  const signal = useSignalStore((s) => s.currentSignal)
  const indicators = useSignalStore((s) => s.indicators)
  const news = useSentimentStore((s) => s.news)

  const cleanSymbol = activeSymbol?.replace('.NS', '') || ''

  const signalLabel = (() => {
    const s = signal.signal?.toUpperCase() || ''
    if (s.includes('BUY') || s.includes('BULL')) return { text: 'BULLISH', cls: 'nt-badge-bullish' }
    if (s.includes('SELL') || s.includes('BEAR')) return { text: 'BEARISH', cls: 'nt-badge-bearish' }
    return { text: 'NEUTRAL', cls: 'nt-badge-neutral' }
  })()

  return (
    <div style={{ height: 'calc(100vh - var(--header-height))', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {/* Workspace toolbar */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 'var(--space-3)', padding: 'var(--space-2) var(--space-4)',
        borderBottom: '1px solid var(--border-secondary)', background: 'var(--bg-primary)', flexShrink: 0,
      }}>
        <LayoutPanelLeft size={15} style={{ color: 'var(--accent-primary)' }} />
        <span className="font-semibold" style={{ fontSize: 'var(--text-sm)' }}>Research Workspace</span>
        <div className="nt-header-divider" />

        {/* Asset pills */}
        <div className="nt-tabs-pills">
          {ASSETS.slice(0, 5).map((sym) => (
            <button key={sym} className={`nt-tab-pill ${activeSymbol === sym ? 'active' : ''}`} onClick={() => setActiveSymbol(sym)}>
              {sym.replace('.NS', '')}
            </button>
          ))}
        </div>

        <div className="nt-header-divider" />

        {/* Timeframe */}
        <div className="nt-tabs-pills">
          {TIMEFRAMES.map((tf) => (
            <button key={tf} className={`nt-tab-pill ${activeTimeframe === tf ? 'active' : ''}`} onClick={() => setActiveTimeframe(tf)}>
              {tf.toUpperCase()}
            </button>
          ))}
        </div>

        <div style={{ marginLeft: 'auto', display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
          <span className="mono" style={{ fontSize: 'var(--text-md)', fontWeight: 'var(--weight-bold)', color: 'var(--text-primary)' }}>
            {livePrice ? `₹${livePrice.toLocaleString(undefined, { minimumFractionDigits: 2 })}` : '—'}
          </span>
          {priceChangePercent != null && (
            <span className={`nt-data-change mono ${priceChangePercent > 0 ? 'positive' : priceChangePercent < 0 ? 'negative' : ''}`}>
              {priceChangePercent > 0 ? '+' : ''}{priceChangePercent.toFixed(2)}%
            </span>
          )}
        </div>
      </div>

      {/* Workspace grid */}
      <div style={{
        flex: 1, display: 'grid',
        gridTemplateColumns: '260px 1fr 300px',
        gridTemplateRows: '1fr 200px',
        gap: '1px', background: 'var(--border-secondary)', overflow: 'hidden',
      }}>
        {/* Left: Controls */}
        <div style={{ background: 'var(--bg-primary)', padding: 'var(--space-3)', overflowY: 'auto', gridRow: '1 / 3' }}>
          <div className="nt-panel-label" style={{ marginBottom: 'var(--space-3)' }}>INDICATORS</div>
          {[
            { label: 'RSI (14)', value: indicators.rsi },
            { label: 'EMA 20', value: indicators.ema20 },
            { label: 'EMA 50', value: indicators.ema50 },
            { label: 'SMA 200', value: indicators.sma200 },
            { label: 'ATR', value: indicators.atr },
            { label: 'Momentum', value: indicators.momentum },
          ].map((ind) => (
            <div key={ind.label} style={{ display: 'flex', justifyContent: 'space-between', padding: 'var(--space-2) 0', borderBottom: '1px solid var(--border-secondary)', fontSize: 'var(--text-xs)' }}>
              <span style={{ color: 'var(--text-tertiary)' }}>{ind.label}</span>
              <span className="mono" style={{ color: 'var(--text-primary)' }}>{ind.value != null ? ind.value.toFixed(2) : '—'}</span>
            </div>
          ))}

          <div className="nt-panel-label" style={{ margin: 'var(--space-4) 0 var(--space-2)' }}>SIGNAL</div>
          <div style={{ textAlign: 'center', padding: 'var(--space-3)' }}>
            <span className={`nt-badge ${signalLabel.cls}`} style={{ fontSize: 'var(--text-sm)' }}>{signalLabel.text}</span>
            {signal.confidence != null && (
              <div className="mono" style={{ fontSize: 'var(--text-xs)', color: 'var(--text-tertiary)', marginTop: 'var(--space-1)' }}>
                {Math.round(signal.confidence)}% confidence
              </div>
            )}
          </div>
        </div>

        {/* Center: Chart */}
        <div style={{ background: 'var(--chart-bg)', overflow: 'hidden' }}>
          <iframe
            key={`${activeSymbol}-${activeTimeframe}`}
            src={`https://s.tradingview.com/widgetembed/?frameElementId=tv_ws&symbol=NSE:${cleanSymbol}&interval=${activeTimeframe === '1d' ? 'D' : activeTimeframe === '1w' ? 'W' : 'D'}&theme=${document.documentElement.getAttribute('data-theme') === 'research-light' ? 'light' : 'dark'}&style=1&locale=en&hide_top_toolbar=0&hide_side_toolbar=0&allow_symbol_change=0&save_image=false&withdateranges=1`}
            style={{ width: '100%', height: '100%', border: 'none' }}
            title="TradingView Workspace"
            loading="lazy"
          />
        </div>

        {/* Right: AI Panel */}
        <div style={{ background: 'var(--bg-primary)', padding: 'var(--space-3)', overflowY: 'auto', gridRow: '1 / 3' }}>
          <div className="nt-panel-label" style={{ marginBottom: 'var(--space-3)' }}>AI RESEARCH</div>

          {signal.aiExplanation ? (
            <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', lineHeight: 'var(--leading-relaxed)', marginBottom: 'var(--space-4)' }}>
              {signal.aiExplanation}
            </p>
          ) : (
            <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)', marginBottom: 'var(--space-4)' }}>
              Run AI analysis from the Analysis page to see research insights here.
            </p>
          )}

          {signal.reasons?.length > 0 && (
            <div className="nt-evidence-list" style={{ marginBottom: 'var(--space-4)' }}>
              {signal.reasons.slice(0, 4).map((r, i) => (
                <div key={i} className="nt-evidence-item neutral">
                  <span>•</span><span>{r}</span>
                </div>
              ))}
            </div>
          )}

          <div className="nt-panel-label" style={{ margin: 'var(--space-4) 0 var(--space-2)' }}>RISK</div>
          {signal.riskLevel && <span className="nt-badge nt-badge-warning">{signal.riskLevel}</span>}
          {signal.stopLoss && (
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-tertiary)', marginTop: 'var(--space-2)' }}>
              Stop Loss: <span className="mono text-bearish">{signal.stopLoss}</span>
            </div>
          )}
          {signal.takeProfit && (
            <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-tertiary)', marginTop: 'var(--space-1)' }}>
              Take Profit: <span className="mono text-bullish">{signal.takeProfit}</span>
            </div>
          )}
        </div>

        {/* Bottom: News */}
        <div style={{ background: 'var(--bg-primary)', padding: 'var(--space-3)', overflowY: 'auto' }}>
          <div className="nt-panel-label" style={{ marginBottom: 'var(--space-2)' }}>NEWS & EVIDENCE</div>
          {news.length > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-1)' }}>
              {news.slice(0, 4).map((a) => (
                <div key={a.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 'var(--space-1) 0', borderBottom: '1px solid var(--border-secondary)' }}>
                  <span className="truncate" style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)', flex: 1, marginRight: 'var(--space-2)' }}>{a.title}</span>
                  <span className={`nt-badge ${a.sentiment === 'positive' ? 'nt-badge-bullish' : a.sentiment === 'negative' ? 'nt-badge-bearish' : 'nt-badge-neutral'}`}>
                    {a.sentiment || 'neutral'}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>No news data available</p>
          )}
        </div>
      </div>
    </div>
  )
}
