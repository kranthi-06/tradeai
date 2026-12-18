import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  CandlestickChart, LineChart, RefreshCw, ZoomIn, ZoomOut, RotateCcw,
  Activity, Crosshair, Grid
} from 'lucide-react'
import { fetchLiveSignal } from '../services/api'

const INDICATOR_TOOLS = [
  { id: 'volume', label: 'Volume', dot: '#64748b' },
  { id: 'ema20', label: 'EMA 20', dot: '#38bdf8' },
  { id: 'ema50', label: 'EMA 50', dot: '#f5a623' },
  { id: 'sma200', label: 'SMA', dot: '#a78bfa' },
  { id: 'bollinger', label: 'Bollinger', dot: '#c084fc' },
  { id: 'rsi', label: 'RSI (14)', dot: '#8b5cf6' },
]

function computeEMA(values, period) {
  if (!values.length) return []
  const k = 2 / (period + 1)
  const out = [values[0]]
  for (let i = 1; i < values.length; i++) {
    out.push(values[i] * k + out[i - 1] * (1 - k))
  }
  return out
}

function computeSMA(values, period) {
  const out = []
  let sum = 0
  for (let i = 0; i < values.length; i++) {
    sum += values[i]
    if (i >= period) sum -= values[i - period]
    out.push(i >= period - 1 ? sum / period : null)
  }
  return out
}

function computeBollinger(values, period = 20, mult = 2) {
  const mid = computeSMA(values, period)
  const upper = []
  const lower = []
  for (let i = 0; i < values.length; i++) {
    if (mid[i] == null) {
      upper.push(null)
      lower.push(null)
      continue
    }
    let sq = 0
    for (let j = i - period + 1; j <= i; j++) {
      const d = values[j] - mid[i]
      sq += d * d
    }
    const sd = Math.sqrt(sq / period)
    upper.push(mid[i] + mult * sd)
    lower.push(mid[i] - mult * sd)
  }
  return { mid, upper, lower }
}

function computeRSI(values, period = 14) {
  if (values.length < 2) return values.map(() => 50)
  const out = [50]
  let avgGain = 0
  let avgLoss = 0
  for (let i = 1; i < values.length; i++) {
    const diff = values[i] - values[i - 1]
    const gain = Math.max(0, diff)
    const loss = Math.max(0, -diff)
    if (i <= period) {
      avgGain += gain / period
      avgLoss += loss / period
    } else {
      avgGain = (avgGain * (period - 1) + gain) / period
      avgLoss = (avgLoss * (period - 1) + loss) / period
    }
    const rs = avgLoss === 0 ? 100 : avgGain / avgLoss
    out.push(avgLoss === 0 ? 100 : 100 - 100 / (1 + rs))
  }
  return out
}

function formatAxisTime(unixSec, timeframe) {
  if (!unixSec) return ''
  try {
    const d = new Date(unixSec * 1000)
    if (timeframe === '1d' || timeframe === '1w') {
      return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false })
    }
    if (timeframe === '1m' || timeframe === '3m') {
      return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' })
    }
    return d.toLocaleDateString('en-IN', { month: 'short', year: '2-digit' })
  } catch {
    return ''
  }
}

function formatCrosshairTime(unixSec, timeframe) {
  if (!unixSec) return ''
  try {
    const d = new Date(unixSec * 1000)
    if (timeframe === '1d') {
      return d.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false })
    }
    return d.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit', hour12: false })
  } catch {
    return ''
  }
}

function formatVol(v) {
  if (!v || v <= 0) return '0'
  if (v >= 1e7) return `${(v / 1e7).toFixed(2)}Cr`
  if (v >= 1e6) return `${(v / 1e6).toFixed(2)}M`
  if (v >= 1e3) return `${(v / 1e3).toFixed(1)}K`
  return String(v)
}

function linePathFromSeries(values, xAt, yAt) {
  let d = ''
  for (let i = 0; i < values.length; i++) {
    const val = values[i]
    if (val == null || Number.isNaN(val)) continue
    d += `${d ? 'L' : 'M'}${xAt(i).toFixed(1)},${yAt(val).toFixed(1)}`
  }
  return d
}

export default function LiveChart({
  symbol = 'RELIANCE.NS',
  timeframe = '1d',
  activeIndicators: controlledIndicators,
  onToggleIndicator,
  height = 440,
  compact = false,
}) {
  const [payload, setPayload] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [chartType, setChartType] = useState('candles')
  const [visibleCount, setVisibleCount] = useState(90)
  const [hoverIdx, setHoverIdx] = useState(null)
  const [showGrid, setShowGrid] = useState(true)
  const [showCrosshair, setShowCrosshair] = useState(true)
  const [localIndicators, setLocalIndicators] = useState(
    controlledIndicators || ['volume', 'ema20', 'rsi']
  )
  const containerRef = useRef(null)
  const svgRef = useRef(null)
  const [boxWidth, setBoxWidth] = useState(820)

  const activeIndicators = onToggleIndicator && Array.isArray(controlledIndicators)
    ? controlledIndicators
    : localIndicators

  const handleToggleIndicator = useCallback((id) => {
    if (onToggleIndicator) {
      onToggleIndicator(id)
    } else {
      setLocalIndicators((prev) =>
        prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
      )
    }
  }, [onToggleIndicator])

  const cleanSymbol = symbol?.replace('.NS', '').replace('.BO', '').replace('^', '') || ''
  const currencyPrefix = payload?.currency === 'USD' ? '$' : '₹'

  const loadData = useCallback(async (silent = false) => {
    if (!symbol) return
    if (!silent) setLoading(true)
    setError('')
    try {
      const data = await fetchLiveSignal(symbol, timeframe)
      if (data && (Array.isArray(data.series) && data.series.length > 0)) {
        setPayload(data)
      } else if (data && typeof data.price === 'number') {
        setPayload(data)
      } else {
        setError('Live chart data is temporarily unavailable for this symbol.')
      }
    } catch {
      setError('Could not reach live market data API.')
    } finally {
      if (!silent) setLoading(false)
    }
  }, [symbol, timeframe])

  useEffect(() => {
    loadData(false)
    const interval = timeframe === '1d' ? setInterval(() => loadData(true), 30000) : null
    return () => { if (interval) clearInterval(interval) }
  }, [loadData, timeframe])

  useEffect(() => {
    const el = containerRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver((entries) => {
      const w = entries[0]?.contentRect?.width
      if (w && w > 120) setBoxWidth(Math.round(w))
    })
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const fullSeries = useMemo(() => {
    if (Array.isArray(payload?.series) && payload.series.length >= 2) {
      return payload.series
    }
    if (typeof payload?.price === 'number') {
      const base = payload.previous_close || payload.price
      return [
        { t: Math.floor(Date.now() / 1000) - 3600, o: base, h: Math.max(base, payload.price), l: Math.min(base, payload.price), c: base, v: 0 },
        { t: Math.floor(Date.now() / 1000), o: base, h: Math.max(base, payload.price), l: Math.min(base, payload.price), c: payload.price, v: payload.volume || 0 },
      ]
    }
    return []
  }, [payload])

  const series = useMemo(() => {
    if (!fullSeries.length) return []
    const count = Math.max(16, Math.min(fullSeries.length, visibleCount))
    return fullSeries.slice(fullSeries.length - count)
  }, [fullSeries, visibleCount])

  const showVolume = activeIndicators.includes('volume')
  const showEma20 = activeIndicators.includes('ema20')
  const showEma50 = activeIndicators.includes('ema50')
  const showSma200 = activeIndicators.includes('sma200')
  const showBollinger = activeIndicators.includes('bollinger')
  const showRsi = !compact && activeIndicators.includes('rsi')

  const indicatorsData = useMemo(() => {
    const closes = fullSeries.map((pt) => pt.c)
    const offset = Math.max(0, fullSeries.length - series.length)
    return {
      ema20: showEma20 ? computeEMA(closes, 20).slice(offset) : null,
      ema50: showEma50 ? computeEMA(closes, 50).slice(offset) : null,
      sma200: showSma200 ? computeSMA(closes, Math.min(200, Math.max(20, Math.floor(closes.length * 0.6)))).slice(offset) : null,
      boll: showBollinger ? computeBollinger(closes, 20, 2) : null,
      bollOffset: offset,
      rsi: showRsi ? computeRSI(closes, 14).slice(offset) : null,
    }
  }, [fullSeries, series.length, showEma20, showEma50, showSma200, showBollinger, showRsi])

  const numericHeight = typeof height === 'number' ? height : compact ? 320 : 440
  const row1H = 38
  const row2H = 34
  const chartH = Math.max(180, numericHeight - row1H - row2H)
  const W = Math.max(320, boxWidth)
  const PAD_L = 10
  const PAD_R = compact ? 58 : 72
  const PAD_T = 28 // room for floating OHLC overlay without touching candles
  const PAD_B = 24
  const rsiH = showRsi ? 70 : 0
  const rsiGap = showRsi ? 12 : 0
  const priceH = Math.max(100, chartH - PAD_T - PAD_B - rsiH - rsiGap)
  const innerW = W - PAD_L - PAD_R

  const { minP, maxP, maxV, yTicks, prevClose, xAt, yAt, candleW } = useMemo(() => {
    let lo = Infinity
    let hi = -Infinity
    let mv = 1
    for (const pt of series) {
      if (pt.l < lo) lo = pt.l
      if (pt.h > hi) hi = pt.h
      if (pt.v > mv) mv = pt.v
    }
    const prev = typeof payload?.previous_close === 'number' ? payload.previous_close : series[0]?.o ?? 0
    if (prev > 0 && timeframe === '1d') {
      if (prev < lo) lo = prev
      if (prev > hi) hi = prev
    }
    if (!Number.isFinite(lo) || !Number.isFinite(hi)) {
      lo = 0
      hi = 100
    }
    const span = Math.max(hi - lo, hi * 0.004, 0.5)
    const minVal = lo - span * 0.08
    const maxVal = hi + span * 0.08
    const stepX = series.length > 1 ? innerW / (series.length - 1) : innerW
    const xFn = (i) => PAD_L + (series.length > 1 ? i * stepX : innerW / 2)
    const yFn = (val) => PAD_T + ((maxVal - val) / (maxVal - minVal)) * priceH
    const ticks = [0, 0.25, 0.5, 0.75, 1].map((f) => maxVal - (maxVal - minVal) * f)
    return {
      minP: minVal,
      maxP: maxVal,
      maxV: mv,
      yTicks: ticks,
      prevClose: prev,
      xAt: xFn,
      yAt: yFn,
      candleW: Math.max(2.5, Math.min(12, stepX * 0.64)),
    }
  }, [series, payload, timeframe, innerW, priceH])

  const lastBar = series[series.length - 1]
  const activeBar = hoverIdx !== null && series[hoverIdx] ? series[hoverIdx] : lastBar
  const activePct = activeBar && activeBar.o
    ? ((activeBar.c - activeBar.o) / activeBar.o) * 100
    : 0
  const isUpOverall = (payload?.change_percent ?? 0) >= 0
  const accentColor = isUpOverall ? 'var(--color-bullish)' : 'var(--color-bearish)'

  const handlePointerMove = (e) => {
    if (!showCrosshair) return
    const rect = svgRef.current?.getBoundingClientRect()
    if (!rect || !series.length) return
    const relX = ((e.clientX - rect.left) / rect.width) * W
    const ratio = Math.max(0, Math.min(1, (relX - PAD_L) / innerW))
    setHoverIdx(Math.round(ratio * (series.length - 1)))
  }

  const xTickIndices = useMemo(() => {
    if (series.length <= 1) return [0]
    const n = compact ? 3 : 5
    const out = []
    for (let i = 0; i < n; i++) {
      out.push(Math.round((i / (n - 1)) * (series.length - 1)))
    }
    return [...new Set(out)]
  }, [series.length, compact])

  const lineArea = useMemo(() => {
    if (!series.length) return { line: '', area: '' }
    const line = linePathFromSeries(series.map((p) => p.c), xAt, yAt)
    const bottomY = (PAD_T + priceH).toFixed(1)
    const area = `${line} L${xAt(series.length - 1).toFixed(1)},${bottomY} L${xAt(0).toFixed(1)},${bottomY} Z`
    return { line, area }
  }, [series, xAt, yAt, priceH])

  const rsiTop = PAD_T + priceH + rsiGap
  const yRsi = (val) => rsiTop + ((100 - val) / 100) * rsiH
  const gradId = `ntLiveGrad-${cleanSymbol.replace(/[^a-zA-Z0-9]/g, '')}-${isUpOverall ? 'up' : 'dn'}`

  return (
    <div
      ref={containerRef}
      className="nt-livechart-root"
      style={{
        width: '100%',
        height: typeof height === 'number' ? `${height}px` : height,
        minHeight: compact ? '270px' : '380px',
        display: 'flex',
        flexDirection: 'column',
        background: 'var(--bg-panel)',
        borderRadius: 'var(--radius-md)',
        overflow: 'hidden',
        position: 'relative',
      }}
    >
      <style>{`
        .nt-lc-btn {
          height: 26px;
          min-width: 26px;
          padding: 0 7px;
          border-radius: 5px;
          border: 1px solid var(--border-secondary);
          background: transparent;
          color: var(--text-muted);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 4px;
          cursor: pointer;
          flex-shrink: 0;
          white-space: nowrap;
          font-size: 11px;
          font-family: var(--font-mono, monospace);
          transition: background-color 0.12s ease, color 0.12s ease, border-color 0.12s ease;
          transform: none !important;
        }
        .nt-lc-btn:hover {
          background: var(--bg-panel);
          color: var(--text-primary);
          border-color: var(--border-primary);
          transform: none !important;
        }
        .nt-lc-btn.active {
          background: var(--bg-panel);
          color: var(--color-bullish);
          border-color: var(--color-bullish-border, var(--color-bullish));
        }
        .nt-lc-pill {
          height: 22px;
          padding: 0 8px;
          border-radius: 99px;
          border: 1px solid var(--border-secondary);
          background: transparent;
          color: var(--text-muted);
          display: inline-flex;
          align-items: center;
          gap: 5px;
          cursor: pointer;
          flex-shrink: 0;
          white-space: nowrap;
          font-size: 10.5px;
          font-weight: 500;
          font-family: var(--font-mono, monospace);
          transition: background-color 0.12s ease, color 0.12s ease, border-color 0.12s ease;
          transform: none !important;
        }
        .nt-lc-pill:hover {
          color: var(--text-primary);
          border-color: var(--border-primary);
          background: var(--bg-panel);
          transform: none !important;
        }
        .nt-lc-pill.active {
          color: var(--text-primary);
          background: var(--bg-panel);
          border-color: var(--border-primary);
        }
        .nt-lc-scroll {
          scrollbar-width: none;
          -ms-overflow-style: none;
        }
        .nt-lc-scroll::-webkit-scrollbar {
          display: none;
        }
      `}</style>

      {/* Row 1: Fixed-height primary toolbar (zero wrapping, zero vertical jump) */}
      <div
        style={{
          height: `${row1H}px`,
          minHeight: `${row1H}px`,
          maxHeight: `${row1H}px`,
          flexShrink: 0,
          padding: '0 10px',
          borderBottom: '1px solid var(--border-secondary)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          background: 'var(--bg-secondary)',
          overflow: 'hidden',
        }}
      >
        <div className="mono" style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, whiteSpace: 'nowrap', overflow: 'hidden' }}>
          <span style={{ fontSize: '12px', fontWeight: 700, color: 'var(--text-primary)' }}>
            {symbol}
          </span>
          <span className="nt-badge nt-badge-bullish" style={{ fontSize: '9px', padding: '1px 6px', flexShrink: 0 }}>
            {timeframe.toUpperCase()} · LIVE
          </span>
          {!compact && payload?.exchange && (
            <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>
              {payload.exchange} · {currencyPrefix}
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
          <button
            type="button"
            className={`nt-lc-btn ${chartType === 'candles' ? 'active' : ''}`}
            title="Candlestick chart"
            onClick={() => setChartType('candles')}
          >
            <CandlestickChart size={13} />
            {!compact && <span>Candles</span>}
          </button>
          <button
            type="button"
            className={`nt-lc-btn ${chartType === 'line' ? 'active' : ''}`}
            title="Area line chart"
            onClick={() => setChartType('line')}
          >
            <LineChart size={13} />
            {!compact && <span>Line</span>}
          </button>

          <span style={{ width: '1px', height: '16px', background: 'var(--border-secondary)', margin: '0 2px', flexShrink: 0 }} />

          <button
            type="button"
            className="nt-lc-btn"
            title="Zoom in"
            onClick={() => setVisibleCount((c) => Math.max(20, Math.round(c * 0.7)))}
          >
            <ZoomIn size={13} />
          </button>
          <button
            type="button"
            className="nt-lc-btn"
            title="Zoom out"
            onClick={() => setVisibleCount((c) => Math.min(220, Math.round(c * 1.4)))}
          >
            <ZoomOut size={13} />
          </button>
          <button
            type="button"
            className="nt-lc-btn"
            title="Reset view"
            onClick={() => setVisibleCount(90)}
          >
            <RotateCcw size={12} />
          </button>
          <button
            type="button"
            className="nt-lc-btn"
            title="Refresh live data"
            onClick={() => loadData(false)}
          >
            <RefreshCw size={12} className={loading ? 'nt-spin' : ''} />
          </button>
        </div>
      </div>

      {/* Row 2: Fixed-height indicator & chart tools strip right at the top */}
      <div
        className="nt-lc-scroll"
        style={{
          height: `${row2H}px`,
          minHeight: `${row2H}px`,
          maxHeight: `${row2H}px`,
          flexShrink: 0,
          padding: '0 10px',
          borderBottom: '1px solid var(--border-secondary)',
          display: 'flex',
          alignItems: 'center',
          gap: '6px',
          background: 'var(--bg-panel)',
          overflowX: 'auto',
          overflowY: 'hidden',
        }}
      >
        <span className="mono" style={{ fontSize: '9.5px', color: 'var(--text-muted)', letterSpacing: '0.06em', flexShrink: 0, marginRight: '2px' }}>
          INDICATORS
        </span>
        {INDICATOR_TOOLS.filter((tool) => !(compact && tool.id === 'rsi')).map((tool) => {
          const isActive = activeIndicators.includes(tool.id)
          return (
            <button
              key={tool.id}
              type="button"
              className={`nt-lc-pill ${isActive ? 'active' : ''}`}
              onClick={() => handleToggleIndicator(tool.id)}
              title={`Toggle ${tool.label}`}
            >
              <span style={{
                width: '6px',
                height: '6px',
                borderRadius: '50%',
                background: isActive ? tool.dot : 'var(--border-primary)',
                flexShrink: 0,
              }} />
              <span>{tool.label}</span>
            </button>
          )
        })}

        <span style={{ width: '1px', height: '14px', background: 'var(--border-secondary)', margin: '0 2px', flexShrink: 0 }} />

        <button
          type="button"
          className={`nt-lc-pill ${showCrosshair ? 'active' : ''}`}
          onClick={() => { setShowCrosshair((v) => !v); setHoverIdx(null) }}
          title="Toggle crosshair"
        >
          <Crosshair size={11} />
          <span>Crosshair</span>
        </button>
        <button
          type="button"
          className={`nt-lc-pill ${showGrid ? 'active' : ''}`}
          onClick={() => setShowGrid((v) => !v)}
          title="Toggle grid lines"
        >
          <Grid size={11} />
          <span>Grid</span>
        </button>
      </div>

      {/* Main Chart Pane (fixed flex area, floating OHLC overlay never shifts buttons) */}
      <div style={{ flex: 1, position: 'relative', minHeight: 0, background: 'var(--bg-root)', overflow: 'hidden' }}>
        {/* Floating fixed-width OHLCV Legend */}
        {activeBar && !loading && (
          <div
            className="mono"
            style={{
              position: 'absolute',
              top: '6px',
              left: '10px',
              right: `${PAD_R + 6}px`,
              zIndex: 2,
              pointerEvents: 'none',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              fontSize: '10.5px',
              fontVariantNumeric: 'tabular-nums',
              whiteSpace: 'nowrap',
              overflow: 'hidden',
              textOverflow: 'ellipsis',
            }}
          >
            <span style={{ color: 'var(--text-muted)' }}>O <strong style={{ color: 'var(--text-primary)' }}>{activeBar.o.toFixed(2)}</strong></span>
            <span style={{ color: 'var(--text-muted)' }}>H <strong style={{ color: 'var(--text-primary)' }}>{activeBar.h.toFixed(2)}</strong></span>
            <span style={{ color: 'var(--text-muted)' }}>L <strong style={{ color: 'var(--text-primary)' }}>{activeBar.l.toFixed(2)}</strong></span>
            <span style={{ color: 'var(--text-muted)' }}>C <strong style={{ color: activeBar.c >= activeBar.o ? 'var(--color-bullish)' : 'var(--color-bearish)' }}>{activeBar.c.toFixed(2)}</strong></span>
            {!compact && (
              <>
                <span style={{ color: activePct >= 0 ? 'var(--color-bullish)' : 'var(--color-bearish)', fontWeight: 600 }}>
                  {activePct >= 0 ? '+' : ''}{activePct.toFixed(2)}%
                </span>
                <span style={{ color: 'var(--text-muted)' }}>Vol {formatVol(activeBar.v)}</span>
              </>
            )}
          </div>
        )}

        {loading && !series.length ? (
          <div style={{ height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '8px', color: 'var(--text-muted)' }}>
            <div className="nt-loading-spinner" />
            <span className="mono text-xs">Loading live {symbol} {timeframe.toUpperCase()} feed…</span>
          </div>
        ) : error && !series.length ? (
          <div style={{ height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: '10px', padding: '16px', textAlign: 'center' }}>
            <Activity size={24} style={{ color: 'var(--text-muted)' }} />
            <span className="text-sm text-secondary">{error}</span>
            <button type="button" className="nt-btn nt-btn-secondary nt-btn-sm" onClick={() => loadData(false)}>
              Retry live feed
            </button>
          </div>
        ) : (
          <svg
            ref={svgRef}
            viewBox={`0 0 ${W} ${chartH}`}
            style={{ width: '100%', height: '100%', display: 'block', touchAction: 'pan-y', cursor: showCrosshair ? 'crosshair' : 'default' }}
            onPointerMove={handlePointerMove}
            onPointerLeave={() => setHoverIdx(null)}
          >
            <defs>
              <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={isUpOverall ? '#00d084' : '#ff4d6a'} stopOpacity="0.28" />
                <stop offset="100%" stopColor={isUpOverall ? '#00d084' : '#ff4d6a'} stopOpacity="0.01" />
              </linearGradient>
            </defs>

            {/* Horizontal grid + Y-axis labels */}
            {yTicks.map((tick, i) => {
              const y = yAt(tick)
              return (
                <g key={i}>
                  {showGrid && (
                    <line
                      x1={PAD_L}
                      y1={y}
                      x2={W - PAD_R}
                      y2={y}
                      stroke="var(--border-secondary)"
                      strokeWidth="1"
                      strokeOpacity="0.5"
                    />
                  )}
                  <text
                    x={W - PAD_R + 6}
                    y={y + 3.5}
                    fontSize="10"
                    fill="var(--text-muted)"
                    fontFamily="var(--font-mono, monospace)"
                  >
                    {tick.toFixed(tick >= 1000 ? 1 : 2)}
                  </text>
                </g>
              )
            })}

            {/* Volume Histogram */}
            {showVolume && series.map((pt, i) => {
              if (!pt.v) return null
              const vh = (pt.v / maxV) * (priceH * 0.22)
              const x = xAt(i)
              const bull = pt.c >= pt.o
              return (
                <rect
                  key={`v-${i}`}
                  x={x - candleW / 2}
                  y={PAD_T + priceH - vh}
                  width={candleW}
                  height={Math.max(1, vh)}
                  fill={bull ? 'var(--color-bullish)' : 'var(--color-bearish)'}
                  opacity="0.22"
                />
              )
            })}

            {/* Previous close dashed baseline */}
            {prevClose > minP && prevClose < maxP && timeframe === '1d' && (
              <line
                x1={PAD_L}
                y1={yAt(prevClose)}
                x2={W - PAD_R}
                y2={yAt(prevClose)}
                stroke="var(--text-muted)"
                strokeWidth="1"
                strokeDasharray="4 4"
                strokeOpacity="0.7"
              />
            )}

            {/* Bollinger Bands */}
            {indicatorsData.boll && (
              <g opacity="0.55">
                <path
                  d={linePathFromSeries(indicatorsData.boll.upper.slice(indicatorsData.bollOffset), xAt, yAt)}
                  fill="none"
                  stroke="#c084fc"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
                <path
                  d={linePathFromSeries(indicatorsData.boll.lower.slice(indicatorsData.bollOffset), xAt, yAt)}
                  fill="none"
                  stroke="#c084fc"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
              </g>
            )}

            {/* Main Price Series */}
            {chartType === 'line' ? (
              <>
                <path d={lineArea.area} fill={`url(#${gradId})`} />
                <path
                  d={lineArea.line}
                  fill="none"
                  stroke={accentColor}
                  strokeWidth="2"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              </>
            ) : (
              series.map((pt, i) => {
                const cx = xAt(i)
                const bull = pt.c >= pt.o
                const col = bull ? 'var(--color-bullish)' : 'var(--color-bearish)'
                const bodyTop = yAt(Math.max(pt.o, pt.c))
                const bodyBot = yAt(Math.min(pt.o, pt.c))
                return (
                  <g key={`c-${i}`}>
                    <line x1={cx} y1={yAt(pt.h)} x2={cx} y2={yAt(pt.l)} stroke={col} strokeWidth="1.2" />
                    <rect
                      x={cx - candleW / 2}
                      y={bodyTop}
                      width={candleW}
                      height={Math.max(1.6, bodyBot - bodyTop)}
                      fill={col}
                      rx="1"
                    />
                  </g>
                )
              })
            )}

            {/* Moving Average Overlays */}
            {indicatorsData.ema20 && (
              <path d={linePathFromSeries(indicatorsData.ema20, xAt, yAt)} fill="none" stroke="#38bdf8" strokeWidth="1.4" />
            )}
            {indicatorsData.ema50 && (
              <path d={linePathFromSeries(indicatorsData.ema50, xAt, yAt)} fill="none" stroke="#f5a623" strokeWidth="1.4" />
            )}
            {indicatorsData.sma200 && (
              <path d={linePathFromSeries(indicatorsData.sma200, xAt, yAt)} fill="none" stroke="#a78bfa" strokeWidth="1.4" />
            )}

            {/* Current Price Y-axis Badge */}
            {lastBar && (
              <g>
                <line
                  x1={PAD_L}
                  y1={yAt(lastBar.c)}
                  x2={W - PAD_R}
                  y2={yAt(lastBar.c)}
                  stroke={accentColor}
                  strokeWidth="1"
                  strokeDasharray="2 3"
                  strokeOpacity="0.65"
                />
                <rect
                  x={W - PAD_R + 2}
                  y={yAt(lastBar.c) - 9}
                  width={PAD_R - 6}
                  height={18}
                  rx="3"
                  fill={isUpOverall ? '#00a86b' : '#e11d48'}
                />
                <text
                  x={W - PAD_R + (PAD_R - 4) / 2}
                  y={yAt(lastBar.c) + 3.5}
                  textAnchor="middle"
                  fontSize="9.5"
                  fontWeight="700"
                  fill="#ffffff"
                  fontFamily="var(--font-mono, monospace)"
                >
                  {lastBar.c.toFixed(lastBar.c >= 1000 ? 1 : 2)}
                </text>
              </g>
            )}

            {/* RSI Sub-Panel */}
            {showRsi && indicatorsData.rsi && (
              <g>
                <line x1={PAD_L} y1={rsiTop} x2={W - PAD_R} y2={rsiTop} stroke="var(--border-secondary)" strokeWidth="1" />
                <rect x={PAD_L} y={yRsi(70)} width={innerW} height={yRsi(30) - yRsi(70)} fill="var(--color-bullish)" opacity="0.045" />
                <line x1={PAD_L} y1={yRsi(70)} x2={W - PAD_R} y2={yRsi(70)} stroke="var(--color-bearish)" strokeWidth="0.8" strokeDasharray="3 3" strokeOpacity="0.55" />
                <line x1={PAD_L} y1={yRsi(30)} x2={W - PAD_R} y2={yRsi(30)} stroke="var(--color-bullish)" strokeWidth="0.8" strokeDasharray="3 3" strokeOpacity="0.55" />
                <path d={linePathFromSeries(indicatorsData.rsi, xAt, yRsi)} fill="none" stroke="#8b5cf6" strokeWidth="1.4" />
                <text x={PAD_L + 4} y={rsiTop + 11} fontSize="9.5" fill="var(--text-muted)" fontFamily="var(--font-mono, monospace)">
                  RSI(14) {(activeBar && hoverIdx !== null ? indicatorsData.rsi[hoverIdx] : indicatorsData.rsi[indicatorsData.rsi.length - 1])?.toFixed(1)}
                </text>
                <text x={W - PAD_R + 6} y={yRsi(70) + 3} fontSize="8.5" fill="var(--text-muted)" fontFamily="var(--font-mono, monospace)">70</text>
                <text x={W - PAD_R + 6} y={yRsi(30) + 3} fontSize="8.5" fill="var(--text-muted)" fontFamily="var(--font-mono, monospace)">30</text>
              </g>
            )}

            {/* Hover Crosshair */}
            {showCrosshair && hoverIdx !== null && series[hoverIdx] && (
              <g pointerEvents="none">
                <line
                  x1={xAt(hoverIdx)}
                  y1={PAD_T - 2}
                  x2={xAt(hoverIdx)}
                  y2={PAD_T + priceH + (showRsi ? rsiGap + rsiH : 0)}
                  stroke="var(--text-tertiary)"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
                <line
                  x1={PAD_L}
                  y1={yAt(series[hoverIdx].c)}
                  x2={W - PAD_R}
                  y2={yAt(series[hoverIdx].c)}
                  stroke="var(--text-tertiary)"
                  strokeWidth="1"
                  strokeDasharray="3 3"
                />
                <circle
                  cx={xAt(hoverIdx)}
                  cy={yAt(series[hoverIdx].c)}
                  r="4"
                  fill="var(--bg-panel)"
                  stroke={accentColor}
                  strokeWidth="2"
                />
                <rect
                  x={Math.max(PAD_L, Math.min(W - PAD_R - 74, xAt(hoverIdx) - 37))}
                  y={chartH - PAD_B + 4}
                  width="74"
                  height="16"
                  rx="3"
                  fill="var(--bg-panel)"
                  stroke="var(--border-primary)"
                />
                <text
                  x={Math.max(PAD_L + 37, Math.min(W - PAD_R - 37, xAt(hoverIdx)))}
                  y={chartH - PAD_B + 15}
                  textAnchor="middle"
                  fontSize="9"
                  fill="var(--text-primary)"
                  fontFamily="var(--font-mono, monospace)"
                >
                  {formatCrosshairTime(series[hoverIdx].t, timeframe)}
                </text>
              </g>
            )}

            {/* Bottom X-axis Timestamps */}
            {hoverIdx === null && xTickIndices.map((idx) => (
              <text
                key={idx}
                x={xAt(idx)}
                y={chartH - 7}
                textAnchor={idx === 0 ? 'start' : idx === series.length - 1 ? 'end' : 'middle'}
                fontSize="9.5"
                fill="var(--text-muted)"
                fontFamily="var(--font-mono, monospace)"
              >
                {formatAxisTime(series[idx]?.t, timeframe)}
              </text>
            ))}
          </svg>
        )}
      </div>
    </div>
  )
}
