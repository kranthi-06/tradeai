import { useEffect, useRef, useState } from 'react'
import { Radio } from 'lucide-react'
import { useMarketStore, useOSStore, useSignalStore, useUIStore } from '../../store'
import { cleanSymbol, formatPercent, formatPrice, isNumber, movementTone } from '../LiveDataStates'

const fallbackSymbols = [
  { symbol: 'RELIANCE.NS', name: 'Reliance', price: null, change: null },
  { symbol: 'NIFTY50', name: 'Nifty 50', price: null, change: null },
  { symbol: 'BTCUSDT', name: 'Bitcoin', price: null, change: null },
  { symbol: 'TSLA', name: 'Tesla', price: null, change: null },
  { symbol: 'INFY.NS', name: 'Infosys', price: null, change: null },
  { symbol: 'HDFCBANK.NS', name: 'HDFC Bank', price: null, change: null },
]

function TickerPrint({ stock }) {
  const previous = useRef(stock.price)
  const [flash, setFlash] = useState(null)
  const changeTone = movementTone(stock.change)

  useEffect(() => {
    if (!isNumber(stock.price) || !isNumber(previous.current)) {
      previous.current = stock.price
      return
    }
    if (stock.price !== previous.current) {
      setFlash(stock.price > previous.current ? 'up' : 'down')
      previous.current = stock.price
      const timeout = window.setTimeout(() => setFlash(null), 420)
      return () => window.clearTimeout(timeout)
    }
  }, [stock.price])

  return (
    <button
      type="button"
      className={`liquidity-print ${flash || ''}`}
      onClick={() => useOSStore.getState().spawnWindow('chart', { id: `chart-${stock.symbol}`, symbol: stock.symbol })}
    >
      <span className="font-semibold text-text-primary">{cleanSymbol(stock.symbol)}</span>
      <span className="mono">{formatPrice(stock.price) || 'SYNC'}</span>
      <span className={`mono ${changeTone.text}`}>{formatPercent(stock.change) || '0.00%'}</span>
    </button>
  )
}

export default function LiquidityStrip() {
  const { watchlist } = useMarketStore()
  const { backendConnected } = useUIStore()
  const { streamStatus } = useSignalStore()
  const symbols = watchlist.length > 0 ? watchlist : fallbackSymbols
  const loop = [...symbols, ...symbols]

  return (
    <div className="liquidity-strip">
      <div className={`liquidity-status ${backendConnected ? 'online' : 'offline'}`}>
        <Radio size={13} />
        <span className="mono">{streamStatus}</span>
      </div>
      <div className="liquidity-marquee">
        <div className="liquidity-track">
          {loop.map((stock, index) => (
            <TickerPrint key={`${stock.symbol}-${index}`} stock={stock} />
          ))}
        </div>
      </div>
    </div>
  )
}
