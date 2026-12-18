import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { motion } from 'framer-motion'
import {
  ArrowRight, ArrowDown, ScanEye, Newspaper, TrendingUp, Radio,
  LayoutPanelLeft, ShieldCheck, Sun, Moon, FlaskConical, CheckCircle2,
  LayoutDashboard, ChevronLeft, ChevronRight, ArrowUpRight, ArrowDownRight,
  CandlestickChart, LineChart
} from 'lucide-react'
import { useTheme } from '../theme/ThemeProvider'
import { fetchLiveSignal, fetchMarketNews } from '../services/api'
import InteractiveMarketBackground from '../components/InteractiveMarketBackground'

const CHAPTERS = [
  {
    num: '01',
    title: 'Ingest Free Market Feeds',
    desc: 'Pulls NSE/BSE and global equity OHLCV candles via Yahoo Finance alongside live market news RSS feeds—zero subscription walls.',
    tag: 'DATA LAYER',
    accent: 'var(--accent-secondary)',
  },
  {
    num: '02',
    title: 'See Patterns with Computer Vision',
    desc: 'Upload screenshots or inspect active chart windows through local OpenCV and YOLOv8 pipelines to surface candlestick structures.',
    tag: 'VISION AI',
    accent: 'var(--color-warning)',
  },
  {
    num: '03',
    title: 'Score Market Sentiment',
    desc: 'Parses headlines and polarity distribution across bullish, bearish, and neutral news so technical setups stay anchored in context.',
    tag: 'NLP LAYER',
    accent: 'var(--color-bullish)',
  },
  {
    num: '04',
    title: 'Fuse Evidence into Clear Signals',
    desc: 'Combines RSI, EMA momentum, volatility risk, and visual cues into explainable BUY/SELL/HOLD research breakdowns.',
    tag: 'SIGNAL ENGINE',
    accent: 'var(--color-bearish)',
  },
]

const SYSTEM_MODULES = [
  {
    icon: LayoutDashboard,
    title: 'Laboratory Overview',
    desc: 'Unified trading desk showing breadth, active signal state, watchlist, and quick launches.',
    path: '/overview',
    badge: 'START HERE',
  },
  {
    icon: FlaskConical,
    title: 'Research Lab',
    desc: 'Draggable, resizable multi-window trading workspace with real-time scrolling ticker tape.',
    path: '/lab',
    badge: 'MULTI-WINDOW',
  },
  {
    icon: TrendingUp,
    title: 'Market Explorer',
    desc: 'Live interactive charts paired with RSI, EMA, SMA, ATR, and quick NSE/global tickers.',
    path: '/market',
    badge: 'LIVE CHARTS',
  },
  {
    icon: ScanEye,
    title: 'Chart Intelligence',
    desc: 'Drag-and-drop screenshot analyzer wired to the local FastAPI vision endpoint.',
    path: '/chart-intelligence',
    badge: 'OPENCV / YOLO',
  },
  {
    icon: Radio,
    title: 'Signal Lab',
    desc: 'Transparent factor scoring across trend, momentum, and volatility risk.',
    path: '/signals',
    badge: 'QUANT ENGINE',
  },
  {
    icon: Newspaper,
    title: 'News Intelligence',
    desc: 'Sentiment-filtered live news stream with Fear & Greed readout and article inspection.',
    path: '/news',
    badge: 'SENTIMENT',
  },
]

const PREVIEW_SERIES = [
  { t: 1734500700, o: 1244.0, h: 1247.5, l: 1242.2, c: 1246.4 },
  { t: 1734501600, o: 1246.4, h: 1249.1, l: 1245.0, c: 1248.2 },
  { t: 1734502500, o: 1248.2, h: 1248.9, l: 1244.8, c: 1245.5 },
  { t: 1734503400, o: 1245.5, h: 1247.4, l: 1243.6, c: 1246.9 },
  { t: 1734504300, o: 1246.9, h: 1251.0, l: 1246.2, c: 1250.3 },
  { t: 1734505200, o: 1250.3, h: 1252.8, l: 1249.1, c: 1251.9 },
  { t: 1734506100, o: 1251.9, h: 1252.4, l: 1248.5, c: 1249.2 },
  { t: 1734507000, o: 1249.2, h: 1253.6, l: 1248.8, c: 1253.1 },
  { t: 1734507900, o: 1253.1, h: 1256.2, l: 1252.0, c: 1255.4 },
  { t: 1734508800, o: 1255.4, h: 1257.0, l: 1253.1, c: 1254.0 },
  { t: 1734509700, o: 1254.0, h: 1258.5, l: 1253.8, c: 1257.8 },
  { t: 1734510600, o: 1257.8, h: 1261.2, l: 1256.9, c: 1260.4 },
  { t: 1734511500, o: 1260.4, h: 1262.0, l: 1258.2, c: 1259.1 },
  { t: 1734512400, o: 1259.1, h: 1263.4, l: 1258.9, c: 1262.8 },
  { t: 1734513300, o: 1262.8, h: 1265.1, l: 1261.4, c: 1264.6 },
  { t: 1734514200, o: 1264.6, h: 1265.8, l: 1262.0, c: 1263.2 },
  { t: 1734515100, o: 1263.2, h: 1266.9, l: 1262.8, c: 1266.4 },
  { t: 1734516000, o: 1266.4, h: 1268.2, l: 1264.7, c: 1267.5 },
]

function formatTime(unixSec) {
  if (!unixSec) return ''
  try {
    return new Date(unixSec * 1000).toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    })
  } catch {
    return ''
  }
}

function formatPrice(value) {
  if (typeof value !== 'number' || Number.isNaN(value)) return '—'
  return `₹${value.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`
}

function LiveTradingChart({ data, isLive, mode, onToggleMode }) {
  const [hoverIdx, setHoverIdx] = useState(null)
  const svgRef = useRef(null)

  const series = useMemo(() => {
    if (Array.isArray(data?.series) && data.series.length >= 2) {
      return data.series
    }
    if (typeof data?.price === 'number' && data.price > 0) {
      // Synthesize subtle flat intraday baseline only when quote exists without series
      const base = data.previous_close || data.price
      const step = (data.price - base) / 11
      return Array.from({ length: 12 }, (_, i) => {
        const c = Number((base + step * i).toFixed(2))
        return { t: 0, o: c, h: c, l: c, c }
      })
    }
    return PREVIEW_SERIES
  }, [data])

  const prevClose = typeof data?.previous_close === 'number' ? data.previous_close : series[0]?.o ?? 1244
  const lastPoint = series[series.length - 1]
  const currentPrice = typeof data?.price === 'number' ? data.price : lastPoint?.c ?? 0
  const changePts = typeof data?.change === 'number' ? data.change : currentPrice - prevClose
  const changePct = typeof data?.change_percent === 'number'
    ? data.change_percent
    : prevClose
      ? ((currentPrice - prevClose) / prevClose) * 100
      : 0
  const isUp = changePct >= 0
  const strokeColor = isUp ? 'var(--color-bullish)' : 'var(--color-bearish)'

  const W = 440
  const H = 196
  const PAD_L = 8
  const PAD_R = 54
  const PAD_T = 14
  const PAD_B = 22
  const innerW = W - PAD_L - PAD_R
  const innerH = H - PAD_T - PAD_B

  const { minP, maxP, yTicks, linePath, areaPath, prevY, xAt, yAt } = useMemo(() => {
    let lo = prevClose
    let hi = prevClose
    for (const pt of series) {
      if (pt.l < lo) lo = pt.l
      if (pt.h > hi) hi = pt.h
    }
    const span = Math.max(hi - lo, hi * 0.002, 1)
    const minVal = lo - span * 0.1
    const maxVal = hi + span * 0.1
    const xFn = (i) => PAD_L + (series.length > 1 ? (i / (series.length - 1)) * innerW : innerW / 2)
    const yFn = (val) => PAD_T + ((maxVal - val) / (maxVal - minVal)) * innerH

    const pts = series.map((pt, i) => `${i === 0 ? 'M' : 'L'}${xFn(i).toFixed(1)},${yFn(pt.c).toFixed(1)}`).join(' ')
    const area = `${pts} L${xFn(series.length - 1).toFixed(1)},${(PAD_T + innerH).toFixed(1)} L${xFn(0).toFixed(1)},${(PAD_T + innerH).toFixed(1)} Z`

    const ticks = [0, 0.33, 0.66, 1].map((f) => maxVal - (maxVal - minVal) * f)
    return {
      minP: minVal,
      maxP: maxVal,
      yTicks: ticks,
      linePath: pts,
      areaPath: area,
      prevY: yFn(prevClose),
      xAt: xFn,
      yAt: yFn,
    }
  }, [series, prevClose, innerW, innerH])

  const activePoint = hoverIdx !== null && series[hoverIdx] ? series[hoverIdx] : null
  const displayPrice = activePoint ? activePoint.c : currentPrice

  const handlePointerMove = (e) => {
    const rect = svgRef.current?.getBoundingClientRect()
    if (!rect || !series.length) return
    const relX = ((e.clientX - rect.left) / rect.width) * W
    const ratio = Math.max(0, Math.min(1, (relX - PAD_L) / innerW))
    setHoverIdx(Math.round(ratio * (series.length - 1)))
  }

  const gradId = isUp ? 'ntHeroAreaBull' : 'ntHeroAreaBear'
  const candleW = Math.max(2.5, Math.min(10, (innerW / Math.max(series.length, 1)) * 0.62))

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', height: '100%' }}>
      {/* Quote header inside card */}
      <div style={{ display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: '8px', flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
          <span className="mono font-bold" style={{ fontSize: 'clamp(1.15rem, 2.2vw, 1.45rem)', color: 'var(--text-primary)' }}>
            {formatPrice(displayPrice)}
          </span>
          <span
            className="mono"
            style={{
              fontSize: '11px',
              fontWeight: 600,
              color: strokeColor,
              display: 'inline-flex',
              alignItems: 'center',
              gap: '2px',
            }}
          >
            {isUp ? <ArrowUpRight size={13} /> : <ArrowDownRight size={13} />}
            {changePts >= 0 ? '+' : ''}{changePts.toFixed(2)} ({changePct >= 0 ? '+' : ''}{changePct.toFixed(2)}%)
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onToggleMode('line') }}
            title="Line chart"
            style={{
              padding: '4px 6px',
              borderRadius: '5px',
              border: '1px solid var(--border-secondary)',
              background: mode === 'line' ? 'var(--bg-secondary)' : 'transparent',
              color: mode === 'line' ? 'var(--text-primary)' : 'var(--text-muted)',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
            }}
          >
            <LineChart size={12} />
          </button>
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onToggleMode('candles') }}
            title="Candlestick chart"
            style={{
              padding: '4px 6px',
              borderRadius: '5px',
              border: '1px solid var(--border-secondary)',
              background: mode === 'candles' ? 'var(--bg-secondary)' : 'transparent',
              color: mode === 'candles' ? 'var(--text-primary)' : 'var(--text-muted)',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
            }}
          >
            <CandlestickChart size={12} />
          </button>
        </div>
      </div>

      {/* Real data SVG chart */}
      <div
        style={{
          position: 'relative',
          borderRadius: '8px',
          background: 'var(--bg-root)',
          border: '1px solid var(--border-secondary)',
          overflow: 'hidden',
          padding: '4px 0',
        }}
      >
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          style={{ width: '100%', height: 'auto', display: 'block', touchAction: 'pan-y' }}
          onPointerMove={handlePointerMove}
          onPointerLeave={() => setHoverIdx(null)}
        >
          <defs>
            <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={isUp ? '#00d084' : '#ff4d6a'} stopOpacity="0.28" />
              <stop offset="100%" stopColor={isUp ? '#00d084' : '#ff4d6a'} stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Horizontal grid + Y-axis price labels */}
          {yTicks.map((tick, i) => {
            const y = yAt(tick)
            return (
              <g key={i}>
                <line
                  x1={PAD_L}
                  y1={y}
                  x2={W - PAD_R}
                  y2={y}
                  stroke="var(--border-secondary)"
                  strokeWidth="1"
                  strokeOpacity="0.55"
                />
                <text
                  x={W - PAD_R + 6}
                  y={y + 3}
                  fontSize="9.5"
                  fill="var(--text-muted)"
                  fontFamily="var(--font-mono, monospace)"
                >
                  {tick.toFixed(0)}
                </text>
              </g>
            )
          })}

          {/* Previous close dashed baseline */}
          {prevY >= PAD_T && prevY <= PAD_T + innerH && (
            <line
              x1={PAD_L}
              y1={prevY}
              x2={W - PAD_R}
              y2={prevY}
              stroke="var(--text-muted)"
              strokeWidth="1"
              strokeDasharray="4 4"
              strokeOpacity="0.7"
            />
          )}

          {mode === 'line' ? (
            <>
              <path d={areaPath} fill={`url(#${gradId})`} />
              <path
                d={linePath}
                fill="none"
                stroke={strokeColor}
                strokeWidth="2"
                strokeLinejoin="round"
                strokeLinecap="round"
              />
              {/* Pulsing latest point dot */}
              {series.length > 0 && (
                <circle
                  cx={xAt(series.length - 1)}
                  cy={yAt(series[series.length - 1].c)}
                  r="3.5"
                  fill={strokeColor}
                />
              )}
            </>
          ) : (
            series.map((pt, i) => {
              const cx = xAt(i)
              const bull = pt.c >= pt.o
              const color = bull ? 'var(--color-bullish)' : 'var(--color-bearish)'
              const bodyTop = yAt(Math.max(pt.o, pt.c))
              const bodyBot = yAt(Math.min(pt.o, pt.c))
              return (
                <g key={i}>
                  <line x1={cx} y1={yAt(pt.h)} x2={cx} y2={yAt(pt.l)} stroke={color} strokeWidth="1.2" />
                  <rect
                    x={cx - candleW / 2}
                    y={bodyTop}
                    width={candleW}
                    height={Math.max(1.5, bodyBot - bodyTop)}
                    fill={color}
                    rx="1"
                  />
                </g>
              )
            })
          )}

          {/* Crosshair on hover */}
          {activePoint && hoverIdx !== null && (
            <g>
              <line
                x1={xAt(hoverIdx)}
                y1={PAD_T}
                x2={xAt(hoverIdx)}
                y2={PAD_T + innerH}
                stroke="var(--text-tertiary)"
                strokeWidth="1"
                strokeDasharray="3 3"
              />
              <circle
                cx={xAt(hoverIdx)}
                cy={yAt(activePoint.c)}
                r="4"
                fill="var(--bg-panel)"
                stroke={strokeColor}
                strokeWidth="2"
              />
            </g>
          )}

          {/* Bottom axis labels */}
          <text x={PAD_L} y={H - 6} fontSize="9" fill="var(--text-muted)" fontFamily="var(--font-mono, monospace)">
            {formatTime(series[0]?.t) || '09:15'}
          </text>
          <text x={W - PAD_R} y={H - 6} textAnchor="end" fontSize="9" fill="var(--text-muted)" fontFamily="var(--font-mono, monospace)">
            {activePoint?.t
              ? formatTime(activePoint.t)
              : formatTime(series[series.length - 1]?.t) || '15:30'}
          </text>
        </svg>
      </div>

      {/* Bottom OHLC/Signal readout bar */}
      <div
        className="mono"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          fontSize: '10.5px',
          color: 'var(--text-muted)',
          gap: '8px',
          flexWrap: 'wrap',
        }}
      >
        <span>
          O {activePoint ? activePoint.o.toFixed(1) : (series[0]?.o ?? 0).toFixed(1)} · H {(activePoint ? activePoint.h : maxP).toFixed(1)} · L {(activePoint ? activePoint.l : minP).toFixed(1)}
        </span>
        <span style={{ color: data?.indicators?.rsi > 55 ? 'var(--color-bullish)' : data?.indicators?.rsi < 45 ? 'var(--color-bearish)' : 'var(--text-secondary)' }}>
          RSI {data?.indicators?.rsi ?? '58.4'} · {isLive ? 'NSE 1D LIVE' : 'PREVIEW FEED'}
        </span>
      </div>
    </div>
  )
}

function Hero3DCarousel({ onEnter }) {
  const [active, setActive] = useState(0)
  const [chartMode, setChartMode] = useState('line')
  const [reliance, setReliance] = useState(null)
  const [tcs, setTcs] = useState(null)
  const [newsState, setNewsState] = useState({ articles: [], sentiment: null, live: false })

  useEffect(() => {
    let mounted = true
    Promise.allSettled([
      fetchLiveSignal('RELIANCE.NS', '1d'),
      fetchLiveSignal('TCS.NS', '1d'),
      fetchMarketNews(),
    ]).then(([relRes, tcsRes, newsRes]) => {
      if (!mounted) return
      if (relRes.status === 'fulfilled' && relRes.value?.price) {
        setReliance(relRes.value)
      }
      if (tcsRes.status === 'fulfilled' && tcsRes.value?.price) {
        setTcs(tcsRes.value)
      }
      if (newsRes.status === 'fulfilled' && newsRes.value) {
        const list = Array.isArray(newsRes.value.articles)
          ? newsRes.value.articles
          : Array.isArray(newsRes.value.news)
            ? newsRes.value.news
            : []
        setNewsState({
          articles: list.slice(0, 4),
          sentiment: newsRes.value.sentiment || null,
          live: list.length > 0,
        })
      }
    })
    return () => { mounted = false }
  }, [])

  const cardCount = 3
  const stepNext = () => setActive((prev) => (prev + 1) % cardCount)
  const stepPrev = () => setActive((prev) => (prev - 1 + cardCount) % cardCount)

  const getSlot = (idx) => {
    const diff = (idx - active + cardCount) % cardCount
    if (diff === 0) return 'front'
    if (diff === 1) return 'right'
    return 'left'
  }

  const slotVariants = {
    front: {
      x: '0%',
      y: 0,
      scale: 1,
      rotateY: 0,
      z: 60,
      opacity: 1,
      zIndex: 3,
      filter: 'brightness(1)',
    },
    right: {
      x: '18%',
      y: 12,
      scale: 0.88,
      rotateY: -18,
      z: -60,
      opacity: 0.5,
      zIndex: 2,
      filter: 'brightness(0.8)',
    },
    left: {
      x: '-18%',
      y: 12,
      scale: 0.88,
      rotateY: 18,
      z: -60,
      opacity: 0.5,
      zIndex: 1,
      filter: 'brightness(0.8)',
    },
  }

  const tcsSignal = tcs?.signal?.signal || 'BUY'
  const tcsColor = tcsSignal === 'SELL' ? 'var(--color-bearish)' : tcsSignal === 'BUY' ? 'var(--color-bullish)' : 'var(--color-warning)'

  const cards = [
    {
      id: 'chart',
      label: 'RELIANCE.NS · 1D',
      badge: reliance ? 'LIVE' : 'PREVIEW',
      badgeClass: reliance ? 'nt-badge-bullish' : 'nt-badge-neutral',
      content: (
        <LiveTradingChart
          data={reliance}
          isLive={Boolean(reliance)}
          mode={chartMode}
          onToggleMode={setChartMode}
        />
      ),
    },
    {
      id: 'signal',
      label: 'TCS.NS · SIGNAL FUSION',
      badge: tcs ? 'LIVE' : 'STANDBY',
      badgeClass: tcs ? 'nt-badge-bullish' : 'nt-badge-neutral',
      content: (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', justifyContent: 'space-between', height: '100%' }}>
          <div style={{
            padding: '12px 14px',
            borderRadius: '10px',
            background: 'var(--bg-root)',
            border: '1px solid var(--border-secondary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}>
            <div>
              <div className="mono text-xs text-muted">MODEL BIAS</div>
              <div className="mono font-bold" style={{ fontSize: '1.35rem', color: tcsColor }}>
                {tcs ? tcsSignal : 'WAITING'}
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div className="mono text-xs text-muted">CONFIDENCE</div>
              <div className="mono font-bold" style={{ fontSize: '1.25rem', color: 'var(--text-primary)' }}>
                {tcs?.signal?.confidence ? `${tcs.signal.confidence}%` : '—'}
              </div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
            {[
              { k: 'LTP', v: tcs ? formatPrice(tcs.price) : 'API offline' },
              { k: 'RSI (14)', v: tcs?.indicators?.rsi ?? '—' },
              { k: 'EMA 20', v: tcs?.indicators?.ema20 ? formatPrice(tcs.indicators.ema20) : '—' },
              { k: 'STOP LOSS', v: tcs?.signal?.stop_loss ? formatPrice(tcs.signal.stop_loss) : '—' },
              { k: 'TARGET', v: tcs?.signal?.take_profit ? formatPrice(tcs.signal.take_profit) : '—' },
              { k: 'REGIME', v: tcs?.signal?.market_regime || '—' },
            ].map((row) => (
              <div key={row.k} style={{ padding: '8px 10px', borderRadius: '6px', background: 'var(--bg-secondary)', border: '1px solid var(--border-secondary)' }}>
                <div className="mono" style={{ fontSize: '9.5px', color: 'var(--text-muted)' }}>{row.k}</div>
                <div className="mono font-bold" style={{ fontSize: '12px', color: 'var(--text-primary)', marginTop: '2px' }}>{row.v}</div>
              </div>
            ))}
          </div>

          <p className="text-xs text-tertiary" style={{ lineHeight: 1.45, margin: 0 }}>
            {tcs?.signal?.ai_explanation || 'Connect to the free API on Vercel or locally to stream live RSI, EMA, stop-loss, and target levels.'}
          </p>
        </div>
      ),
    },
    {
      id: 'news',
      label: 'MARKET NEWS & SENTIMENT',
      badge: newsState.live ? 'LIVE RSS' : 'STANDBY',
      badgeClass: newsState.live ? 'nt-badge-bullish' : 'nt-badge-neutral',
      content: (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', height: '100%' }}>
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '10px 12px',
            borderRadius: '8px',
            background: 'var(--bg-root)',
            border: '1px solid var(--border-secondary)',
          }}>
            <div>
              <div className="mono text-xs text-muted">SENTIMENT</div>
              <div className="mono font-bold" style={{ fontSize: '13px', textTransform: 'uppercase', color: newsState.sentiment?.overall === 'positive' ? 'var(--color-bullish)' : newsState.sentiment?.overall === 'negative' ? 'var(--color-bearish)' : 'var(--text-primary)' }}>
                {newsState.sentiment?.overall || 'NEUTRAL'}
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div className="mono text-xs text-muted">FEAR &amp; GREED</div>
              <div className="mono font-bold" style={{ fontSize: '13px', color: 'var(--text-primary)' }}>
                {newsState.sentiment?.fear_greed ?? '—'}{newsState.sentiment?.fear_greed ? ' / 100' : ''}
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', flex: 1, overflow: 'hidden' }}>
            {newsState.articles.length > 0 ? (
              newsState.articles.map((article, idx) => {
                const badgeCol = article.sentiment === 'positive'
                  ? 'var(--color-bullish)'
                  : article.sentiment === 'negative'
                    ? 'var(--color-bearish)'
                    : 'var(--text-muted)'
                return (
                  <div key={idx} style={{ paddingBottom: '7px', borderBottom: idx < newsState.articles.length - 1 ? '1px solid var(--border-secondary)' : 'none' }}>
                    <div style={{
                      fontSize: '12px',
                      fontWeight: 500,
                      lineHeight: 1.35,
                      color: 'var(--text-primary)',
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden',
                    }}>
                      {article.title}
                    </div>
                    <div className="mono" style={{ display: 'flex', justifyContent: 'space-between', fontSize: '10px', marginTop: '3px', color: 'var(--text-muted)' }}>
                      <span>{article.source || 'News'}</span>
                      <span style={{ color: badgeCol, textTransform: 'uppercase' }}>{article.sentiment || 'neutral'}</span>
                    </div>
                  </div>
                )
              })
            ) : (
              <div className="text-xs text-tertiary" style={{ padding: '16px 0', lineHeight: 1.5 }}>
                Live Google News RSS headlines and local polarity scoring populate automatically when the free API endpoint is reachable.
              </div>
            )}
          </div>
        </div>
      ),
    },
  ]

  return (
    <div className="nt-hero-carousel-wrap">
      <div className="nt-hero-carousel-stage">
        {cards.map((card, idx) => {
          const slot = getSlot(idx)
          return (
            <motion.div
              key={card.id}
              initial={false}
              animate={slotVariants[slot]}
              transition={{ type: 'spring', stiffness: 220, damping: 26 }}
              onClick={() => slot !== 'front' && setActive(idx)}
              className="nt-hero-3d-card"
              style={{
                cursor: slot === 'front' ? 'default' : 'pointer',
              }}
            >
              {/* Top chrome */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingBottom: '10px', marginBottom: '12px', borderBottom: '1px solid var(--border-secondary)' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--color-bearish)', flexShrink: 0 }} />
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--color-warning)', flexShrink: 0 }} />
                  <span style={{ width: 8, height: 8, borderRadius: '50%', background: 'var(--color-bullish)', flexShrink: 0 }} />
                  <span className="mono text-xs text-muted" style={{ marginLeft: '6px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {card.label}
                  </span>
                </div>
                <span className={`nt-badge ${card.badgeClass} mono`} style={{ fontSize: '9.5px', flexShrink: 0 }}>
                  {card.badge}
                </span>
              </div>

              {/* Card Body */}
              <div style={{ flex: 1, minHeight: 0 }}>
                {card.content}
              </div>

              {/* Card Footer CTA */}
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); onEnter() }}
                className="nt-btn nt-btn-primary"
                style={{ width: '100%', marginTop: '12px', justifyContent: 'center' }}
              >
                Enter Trading Laboratory <ArrowRight size={14} />
              </button>
            </motion.div>
          )
        })}

        {/* Left & Right 3D Navigation Arrows */}
        <button
          type="button"
          className="nt-carousel-arrow nt-carousel-arrow-left"
          onClick={stepPrev}
          aria-label="Previous card"
        >
          <ChevronLeft size={18} />
        </button>
        <button
          type="button"
          className="nt-carousel-arrow nt-carousel-arrow-right"
          onClick={stepNext}
          aria-label="Next card"
        >
          <ChevronRight size={18} />
        </button>
      </div>

      {/* Pagination dots */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', marginTop: '14px' }}>
        {cards.map((card, idx) => (
          <button
            key={card.id}
            type="button"
            onClick={() => setActive(idx)}
            aria-label={`Show ${card.label}`}
            style={{
              width: idx === active ? '22px' : '7px',
              height: '7px',
              borderRadius: '99px',
              border: 'none',
              padding: 0,
              background: idx === active ? 'var(--color-bullish)' : 'var(--border-primary)',
              cursor: 'pointer',
              transition: 'all 0.2s ease',
            }}
          />
        ))}
      </div>
    </div>
  )
}

export default function LandingPage() {
  const navigate = useNavigate()
  const { isDark, toggleTheme } = useTheme()

  return (
    <div className="nt-landing-root" style={{ minHeight: '100vh', background: 'var(--bg-root)', color: 'var(--text-primary)', overflowX: 'clip', position: 'relative' }}>
      <InteractiveMarketBackground isDark={isDark} />
      <style>{`
        .nt-landing-root > header,
        .nt-landing-root > section,
        .nt-landing-root > footer {
          position: relative;
          z-index: 1;
        }
        .nt-landing-nav-links {
          display: flex;
          align-items: center;
          gap: var(--space-4);
        }
        .nt-hero-carousel-wrap {
          width: 100%;
          max-width: 560px;
          margin: 0 auto;
        }
        .nt-hero-carousel-stage {
          position: relative;
          height: 396px;
          perspective: 1400px;
          transform-style: preserve-3d;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .nt-hero-3d-card {
          position: absolute;
          width: calc(100% - 56px);
          max-width: 470px;
          min-height: 368px;
          padding: 18px;
          border-radius: 14px;
          background: var(--bg-panel);
          border: 1px solid var(--border-primary);
          box-shadow: var(--shadow-xl);
          display: flex;
          flex-direction: column;
          transform-style: preserve-3d;
          backface-visibility: hidden;
        }
        .nt-carousel-arrow {
          position: absolute;
          top: 50%;
          transform: translateY(-50%);
          z-index: 10;
          width: 34px;
          height: 34px;
          border-radius: 50%;
          border: 1px solid var(--border-primary);
          background: var(--bg-panel);
          color: var(--text-primary);
          display: inline-flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          box-shadow: var(--shadow-md);
          transition: transform 0.15s ease, border-color 0.15s ease;
        }
        .nt-carousel-arrow:hover {
          border-color: var(--color-bullish);
          transform: translateY(-50%) scale(1.06);
        }
        .nt-carousel-arrow-left { left: 2px; }
        .nt-carousel-arrow-right { right: 2px; }
        @media (max-width: 720px) {
          .nt-landing-nav-links { display: none; }
          .nt-landing-badge-free { display: none; }
          .nt-hero-carousel-stage { height: 372px; }
          .nt-hero-3d-card {
            width: calc(100% - 44px);
            min-height: 342px;
            padding: 14px;
          }
          .nt-carousel-arrow { width: 30px; height: 30px; }
        }
      `}</style>

      {/* Sticky Header */}
      <header style={{
        position: 'sticky',
        top: 0,
        zIndex: 50,
        height: 'var(--header-height)',
        background: 'var(--bg-glass)',
        backdropFilter: 'blur(12px)',
        borderBottom: '1px solid var(--border-secondary)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        padding: '0 clamp(14px, 3vw, 24px)',
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
          <span style={{
            width: 8,
            height: 8,
            borderRadius: '2px',
            background: 'var(--color-bullish)',
            display: 'inline-block',
          }} />
          <span className="mono font-bold" style={{ fontSize: 'var(--text-sm)', letterSpacing: 'var(--tracking-wide)' }}>
            NEUROTRADE AI
          </span>
          <span className="nt-badge nt-badge-bullish nt-landing-badge-free" style={{ fontSize: '10px', marginLeft: '4px' }}>
            100% FREE
          </span>
        </div>

        <nav style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
          <div className="nt-landing-nav-links">
            <a href="#story" className="text-xs text-tertiary" style={{ fontWeight: 500 }}>Story</a>
            <a href="#modules" className="text-xs text-tertiary" style={{ fontWeight: 500 }}>Modules</a>
            <a href="#stack" className="text-xs text-tertiary" style={{ fontWeight: 500 }}>Free Stack</a>
          </div>
          <button
            className="nt-theme-toggle"
            onClick={toggleTheme}
            aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          >
            {isDark ? <Sun size={16} /> : <Moon size={16} />}
          </button>
          <button className="nt-btn nt-btn-primary nt-btn-sm" onClick={() => navigate('/overview')}>
            Open Lab <ArrowRight size={13} />
          </button>
        </nav>
      </header>

      {/* Hero Section */}
      <section style={{
        maxWidth: '1240px',
        margin: '0 auto',
        padding: 'clamp(36px, 6vw, 84px) clamp(16px, 4vw, 24px)',
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 340px), 1fr))',
        gap: 'clamp(28px, 4vw, 52px)',
        alignItems: 'center',
        borderBottom: '1px solid var(--border-secondary)',
      }}>
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.55 }}
        >
          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', marginBottom: 'var(--space-5)' }}>
            <ShieldCheck size={14} style={{ color: 'var(--color-bullish)' }} />
            <span className="mono text-xs text-tertiary" style={{ letterSpacing: 'var(--tracking-wider)' }}>
              LOCAL-FIRST TRADING RESEARCH LABORATORY
            </span>
          </div>

          <h1 style={{
            fontSize: 'clamp(2rem, 4.4vw, 3.45rem)',
            fontWeight: 700,
            letterSpacing: 'var(--tracking-tight)',
            lineHeight: 1.08,
            marginBottom: 'var(--space-5)',
          }}>
            Read markets with{' '}
            <span style={{ color: 'var(--color-bullish)' }}>clarity</span>,{' '}
            vision, and zero paid gates.
          </h1>

          <p style={{
            fontSize: 'var(--text-lg)',
            color: 'var(--text-secondary)',
            lineHeight: 'var(--leading-relaxed)',
            marginBottom: 'var(--space-8)',
            maxWidth: '540px',
          }}>
            NeuroTrade AI turns live candlestick feeds, financial headlines, and technical indicators into a fast, structured research desk built entirely on free, open-source tools.
          </p>

          <div style={{ display: 'flex', gap: 'var(--space-3)', flexWrap: 'wrap', marginBottom: 'var(--space-6)' }}>
            <button
              className="nt-btn nt-btn-primary"
              style={{ padding: '11px 22px', fontSize: 'var(--text-sm)' }}
              onClick={() => navigate('/overview')}
            >
              Open Laboratory Overview <ArrowRight size={15} />
            </button>
            <button
              className="nt-btn nt-btn-secondary"
              style={{ padding: '11px 20px', fontSize: 'var(--text-sm)' }}
              onClick={() => navigate('/lab')}
            >
              <FlaskConical size={14} /> Launch Multi-Window Lab
            </button>
          </div>

          <a href="#story" style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', color: 'var(--text-muted)', fontSize: 'var(--text-xs)' }}>
            <ArrowDown size={13} /> Use the arrows to rotate live cards · Scroll for the story
          </a>
        </motion.div>

        <Hero3DCarousel onEnter={() => navigate('/overview')} />
      </section>

      {/* Story Section */}
      <section id="story" style={{ maxWidth: '1240px', margin: '0 auto', padding: 'clamp(44px, 6vw, 72px) clamp(16px, 4vw, 24px)', borderBottom: '1px solid var(--border-secondary)' }}>
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.5 }}
          style={{ maxWidth: '640px', marginBottom: 'var(--space-10)' }}
        >
          <span className="mono text-xs" style={{ color: 'var(--color-bullish)', letterSpacing: 'var(--tracking-widest)' }}>
            HOW IT&apos;S BUILT · 01 — 04
          </span>
          <h2 style={{ fontSize: 'clamp(1.6rem, 3vw, 2.25rem)', marginTop: '8px', marginBottom: '10px' }}>
            From raw price ticks to structured research.
          </h2>
          <p className="text-md text-secondary">
            Instead of jumping between scattered broker tabs, news feeds, and spreadsheets, NeuroTrade AI chains four transparent stages into one workspace.
          </p>
        </motion.div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 240px), 1fr))', gap: 'var(--space-4)' }}>
          {CHAPTERS.map((step, i) => (
            <motion.div
              key={step.num}
              initial={{ opacity: 0, y: 20 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.2 }}
              transition={{ duration: 0.45, delay: i * 0.08 }}
              className="nt-panel"
              style={{
                borderTop: `2px solid ${step.accent}`,
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
                padding: 'var(--space-5)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span className="mono font-bold" style={{ fontSize: 'var(--text-xl)', color: step.accent }}>{step.num}</span>
                <span className="mono text-xs text-muted">{step.tag}</span>
              </div>
              <h3 style={{ fontSize: 'var(--text-md)', fontWeight: 600 }}>{step.title}</h3>
              <p className="text-sm text-tertiary" style={{ lineHeight: 'var(--leading-relaxed)' }}>{step.desc}</p>
            </motion.div>
          ))}
        </div>
      </section>

      {/* Modules Portfolio Grid */}
      <section id="modules" style={{ maxWidth: '1240px', margin: '0 auto', padding: 'clamp(44px, 6vw, 72px) clamp(16px, 4vw, 24px)', borderBottom: '1px solid var(--border-secondary)' }}>
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, amount: 0.25 }}
          transition={{ duration: 0.5 }}
          style={{ marginBottom: 'var(--space-8)' }}
        >
          <span className="mono text-xs" style={{ color: 'var(--accent-secondary)', letterSpacing: 'var(--tracking-widest)' }}>
            SYSTEM ARCHITECTURE
          </span>
          <h2 style={{ fontSize: 'clamp(1.6rem, 3vw, 2.25rem)', marginTop: '8px', marginBottom: '10px' }}>
            Every tool inside the laboratory.
          </h2>
          <p className="text-md text-secondary">
            Click any module to launch it directly. Use <kbd className="mono">Ctrl+K</kbd> inside the app for instant navigation.
          </p>
        </motion.div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: 'var(--space-4)' }}>
          {SYSTEM_MODULES.map((mod, i) => {
            const Icon = mod.icon
            return (
              <motion.button
                key={mod.path}
                initial={{ opacity: 0, y: 18 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.15 }}
                transition={{ duration: 0.4, delay: i * 0.05 }}
                whileHover={{ y: -3 }}
                onClick={() => navigate(mod.path)}
                className="nt-panel"
                style={{
                  textAlign: 'left',
                  cursor: 'pointer',
                  padding: 'var(--space-5)',
                  border: '1px solid var(--border-primary)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '10px',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', width: '100%' }}>
                  <Icon size={19} style={{ color: 'var(--color-bullish)' }} />
                  <span className="mono text-xs text-muted" style={{ fontSize: '10px' }}>{mod.badge}</span>
                </div>
                <div style={{ fontSize: 'var(--text-md)', fontWeight: 600, color: 'var(--text-primary)' }}>{mod.title}</div>
                <div className="text-sm text-tertiary" style={{ lineHeight: 'var(--leading-relaxed)', flex: 1 }}>{mod.desc}</div>
                <div className="mono text-xs" style={{ color: 'var(--color-bullish)', display: 'flex', alignItems: 'center', gap: '6px', marginTop: '4px' }}>
                  Open module <ArrowRight size={12} />
                </div>
              </motion.button>
            )
          })}
        </div>
      </section>

      {/* Free & Local-First Stack */}
      <section id="stack" style={{ maxWidth: '1240px', margin: '0 auto', padding: 'clamp(44px, 6vw, 72px) clamp(16px, 4vw, 24px)' }}>
        <div className="nt-panel" style={{ padding: 'clamp(20px, 4vw, 36px)', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 260px), 1fr))', gap: 'var(--space-8)', alignItems: 'center' }}>
          <div>
            <span className="mono text-xs" style={{ color: 'var(--color-bullish)', letterSpacing: 'var(--tracking-widest)' }}>
              ZERO PAID DEPENDENCIES
            </span>
            <h2 style={{ fontSize: 'clamp(1.35rem, 2.6vw, 1.85rem)', marginTop: '8px', marginBottom: '12px' }}>
              Built to run free on Vercel or locally.
            </h2>
            <p className="text-sm text-secondary" style={{ marginBottom: 'var(--space-5)', lineHeight: 'var(--leading-relaxed)' }}>
              No credit card required, no paid data vendors, no mandatory cloud keys. Every chart, quote, and headline runs on free public feeds.
            </p>
            <button className="nt-btn nt-btn-primary" onClick={() => navigate('/overview')}>
              <LayoutPanelLeft size={15} /> Enter Laboratory
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
            {[
              { label: 'React 19 + Vite + Framer Motion', sub: 'Fast responsive frontend with 3D rotating showcase' },
              { label: 'Yahoo Finance + Google News RSS', sub: 'Live 1D OHLCV charts, NSE/BSE quotes, and scored headlines' },
              { label: 'FastAPI + OpenCV / YOLOv8', sub: 'Optional local Python backend for chart vision' },
              { label: 'LocalStorage Persistence', sub: 'Watchlists, experiments, alerts, and API overrides' },
            ].map((item) => (
              <div key={item.label} style={{ display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                <CheckCircle2 size={16} style={{ color: 'var(--color-bullish)', flexShrink: 0, marginTop: '2px' }} />
                <div>
                  <div style={{ fontSize: 'var(--text-sm)', fontWeight: 600 }}>{item.label}</div>
                  <div className="text-xs text-muted">{item.sub}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Footer */}
      <footer style={{
        borderTop: '1px solid var(--border-secondary)',
        padding: 'var(--space-6)',
        textAlign: 'center',
        fontSize: 'var(--text-xs)',
        color: 'var(--text-muted)',
      }}>
        <span className="mono">NEUROTRADE AI</span> · Local-First Market Intelligence Laboratory
      </footer>
    </div>
  )
}
