import { useEffect, useRef, useState } from 'react'
import { motion } from 'framer-motion'
import { createChart, CandlestickSeries, LineSeries, HistogramSeries } from 'lightweight-charts'
import { useMarketStore } from '../store'

// Generate realistic OHLCV data
function generateCandleData(count = 120) {
  const data = []
  let basePrice = 2750
  const now = new Date()
  for (let i = count; i >= 0; i--) {
    const date = new Date(now)
    date.setDate(date.getDate() - i)
    const volatility = 15 + Math.random() * 30
    const trend = Math.sin(i / 20) * 8
    const open = basePrice + (Math.random() - 0.45) * volatility + trend
    const close = open + (Math.random() - 0.45) * volatility
    const high = Math.max(open, close) + Math.random() * volatility * 0.5
    const low = Math.min(open, close) - Math.random() * volatility * 0.5
    data.push({
      time: date.toISOString().split('T')[0],
      open: parseFloat(open.toFixed(2)),
      high: parseFloat(high.toFixed(2)),
      low: parseFloat(low.toFixed(2)),
      close: parseFloat(close.toFixed(2)),
    })
    basePrice = close
  }
  return data
}

function generateVolumeData(candleData) {
  return candleData.map(d => ({
    time: d.time,
    value: Math.floor(500000 + Math.random() * 2000000),
    color: d.close >= d.open ? 'rgba(16,185,129,0.35)' : 'rgba(239,68,68,0.35)',
  }))
}

function calculateEMA(data, period) {
  const k = 2 / (period + 1)
  const result = new Array(data.length).fill(null)
  if (data.length < period) return result
  let sum = 0
  for (let i = 0; i < period; i++) sum += data[i]
  result[period - 1] = sum / period
  for (let i = period; i < data.length; i++) {
    result[i] = data[i] * k + result[i - 1] * (1 - k)
  }
  return result
}

const timeframes = ['1m', '5m', '15m', '1h', '4h', '1D', '1W']

export default function TradingChart() {
  const chartContainerRef = useRef(null)
  const chartRef = useRef(null)
  const { activeSymbol, activeTimeframe, setActiveTimeframe } = useMarketStore()
  const [lastPrice, setLastPrice] = useState(null)
  const [priceChange, setPriceChange] = useState(2.34)

  useEffect(() => {
    if (!chartContainerRef.current) return

    const chart = createChart(chartContainerRef.current, {
      layout: {
        background: { color: 'transparent' },
        textColor: '#64748b',
        fontFamily: 'Inter, sans-serif',
        fontSize: 11,
      },
      grid: {
        vertLines: { color: 'rgba(255,255,255,0.03)' },
        horzLines: { color: 'rgba(255,255,255,0.03)' },
      },
      crosshair: {
        mode: 0,
        vertLine: { color: 'rgba(0,240,255,0.3)', width: 1, style: 2, labelBackgroundColor: '#0f172a' },
        horzLine: { color: 'rgba(0,240,255,0.3)', width: 1, style: 2, labelBackgroundColor: '#0f172a' },
      },
      rightPriceScale: {
        borderColor: 'rgba(255,255,255,0.06)',
        scaleMargins: { top: 0.1, bottom: 0.2 },
      },
      timeScale: {
        borderColor: 'rgba(255,255,255,0.06)',
        timeVisible: true,
        secondsVisible: false,
      },
      handleScroll: { vertTouchDrag: false },
    })

    const candleData = generateCandleData()

    // v5 API: use chart.addSeries(SeriesType, options)
    const candleSeries = chart.addSeries(CandlestickSeries, {
      upColor: '#10b981',
      downColor: '#ef4444',
      borderUpColor: '#10b981',
      borderDownColor: '#ef4444',
      wickUpColor: '#10b981',
      wickDownColor: '#ef4444',
    })
    candleSeries.setData(candleData)

    // EMA 20 overlay
    const ema20Data = calculateEMA(candleData.map(d => d.close), 20).map((v, i) => ({
      time: candleData[i].time, value: v,
    })).filter(d => d.value !== null)
    const ema20Series = chart.addSeries(LineSeries, {
      color: '#00f0ff', lineWidth: 1, priceLineVisible: false, lastValueVisible: false,
    })
    ema20Series.setData(ema20Data)

    // EMA 50 overlay
    const ema50Data = calculateEMA(candleData.map(d => d.close), 50).map((v, i) => ({
      time: candleData[i].time, value: v,
    })).filter(d => d.value !== null)
    const ema50Series = chart.addSeries(LineSeries, {
      color: '#8b5cf6', lineWidth: 1, priceLineVisible: false, lastValueVisible: false,
    })
    ema50Series.setData(ema50Data)

    // Volume histogram
    const volumeSeries = chart.addSeries(HistogramSeries, {
      priceFormat: { type: 'volume' },
      priceScaleId: 'volume',
    })
    chart.priceScale('volume').applyOptions({ scaleMargins: { top: 0.85, bottom: 0 } })
    volumeSeries.setData(generateVolumeData(candleData))

    const last = candleData[candleData.length - 1]
    setLastPrice(last.close)

    chart.timeScale().fitContent()
    chartRef.current = chart

    const handleResize = () => {
      if (chartContainerRef.current) {
        chart.applyOptions({
          width: chartContainerRef.current.clientWidth,
          height: chartContainerRef.current.clientHeight,
        })
      }
    }
    window.addEventListener('resize', handleResize)
    handleResize()

    return () => {
      window.removeEventListener('resize', handleResize)
      chart.remove()
    }
  }, [activeSymbol])

  return (
    <div className="card p-0 overflow-hidden flex flex-col h-full">
      {/* Chart header */}
      <div className="flex items-center justify-between px-4 py-3" style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
        <div className="flex items-center gap-4">
          <div>
            <div className="flex items-center gap-2">
              <h3 className="text-sm font-bold text-text-primary">{activeSymbol.replace('.NS', '')}</h3>
              <span className="text-[10px] px-1.5 py-0.5 rounded bg-neon-cyan/10 text-neon-cyan font-semibold mono">NSE</span>
            </div>
            <div className="flex items-center gap-3 mt-0.5">
              <span className="text-lg font-bold mono text-text-primary">
                ₹{lastPrice?.toLocaleString() || '—'}
              </span>
              <span className={`text-sm font-semibold mono ${priceChange >= 0 ? 'text-neon-green' : 'text-neon-red'}`}>
                {priceChange >= 0 ? '+' : ''}{priceChange}%
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg" style={{ background: 'rgba(255,255,255,0.03)' }}>
          {timeframes.map((tf) => (
            <motion.button
              key={tf}
              onClick={() => setActiveTimeframe(tf)}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-colors mono ${
                activeTimeframe === tf
                  ? 'bg-neon-cyan/15 text-neon-cyan'
                  : 'text-text-muted hover:text-text-secondary'
              }`}
              whileTap={{ scale: 0.95 }}
            >
              {tf}
            </motion.button>
          ))}
        </div>
      </div>

      {/* Legend */}
      <div className="flex items-center gap-4 px-4 py-1.5" style={{ background: 'rgba(255,255,255,0.015)' }}>
        <div className="flex items-center gap-1.5">
          <div className="w-3 h-0.5 bg-neon-cyan rounded-full" />
          <span className="text-[10px] text-text-muted">EMA 20</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-3 h-0.5 bg-neon-purple rounded-full" />
          <span className="text-[10px] text-text-muted">EMA 50</span>
        </div>
        <div className="flex items-center gap-1.5">
          <div className="w-3 h-1.5 bg-neon-green/30 rounded-sm" />
          <span className="text-[10px] text-text-muted">Volume</span>
        </div>
      </div>

      {/* Chart */}
      <div ref={chartContainerRef} className="flex-1 min-h-[300px]" />
    </div>
  )
}
