import { useEffect, useRef, useState } from 'react'
import { Radio } from 'lucide-react'
import { useMarketStore, useOSStore, useSignalStore, useUIStore } from '../../store'

const formatPrice = (p) => p != null ? Number(p).toFixed(2) : null
const formatPercent = (p) => p != null ? `${Number(p) > 0 ? '+' : ''}${Number(p).toFixed(2)}%` : null

const fallbackSymbols = [
  { symbol: 'RELIANCE', name: 'Reliance', price: 2954.20, change: 1.2 },
  { symbol: 'NIFTY50', name: 'Nifty 50', price: 22450.10, change: 0.8 },
  { symbol: 'BTCUSDT', name: 'Bitcoin', price: 68500.00, change: -1.5 },
  { symbol: 'HDFCBANK', name: 'HDFC Bank', price: 1640.45, change: 0.5 },
  { symbol: 'INFY', name: 'Infosys', price: 1480.90, change: -0.3 },
  { symbol: 'TCS', name: 'TCS', price: 3950.25, change: 2.1 },
  { symbol: 'EURUSD', name: 'EUR/USD', price: 1.0850, change: 0.1 },
]

function TickerPrint({ stock }) {
  const previous = useRef(stock.price)
  const [flash, setFlash] = useState(null)
  
  const isUp = stock.change > 0
  const isDown = stock.change < 0

  useEffect(() => {
    if (stock.price !== previous.current) {
      setFlash(stock.price > previous.current ? 'up' : 'down')
      previous.current = stock.price
      const timeout = window.setTimeout(() => setFlash(null), 420)
      return () => window.clearTimeout(timeout)
    }
  }, [stock.price])

  return (
    <button
      className={`os-ticker-item ${flash || ''} ${isUp ? 'up' : isDown ? 'down' : ''}`}
      onClick={() => useOSStore.getState().spawnWindow('chart', { symbol: stock.symbol })}
    >
      <span className="ticker-symbol">{stock.symbol}</span>
      <span className="ticker-price">{formatPrice(stock.price) || 'SYNC'}</span>
      <span className="ticker-change">{formatPercent(stock.change) || '0.00%'}</span>
    </button>
  )
}

export default function OSTopStrip() {
  const { watchlist } = useMarketStore()
  const { backendConnected } = useUIStore()
  const { streamStatus } = useSignalStore()
  
  const symbols = watchlist.length > 0 ? watchlist : fallbackSymbols
  const loop = [...symbols, ...symbols, ...symbols] // triple for smooth infinite scroll

  return (
    <div className="os-top-strip">
      <div className={`os-connection-status ${backendConnected ? 'online' : 'offline'}`}>
        <div className="status-indicator" />
        <span className="mono">MARKET SYNC</span>
      </div>
      
      <div className="os-ticker-marquee">
        <div className="os-ticker-track">
          {loop.map((stock, index) => (
            <TickerPrint key={`${stock.symbol}-${index}`} stock={stock} />
          ))}
        </div>
      </div>

      <div className="os-pulse-indicator">
        <span className="mono text-[10px] text-neon-orange">SYSTEM HEAT: 84%</span>
      </div>
    </div>
  )
}
