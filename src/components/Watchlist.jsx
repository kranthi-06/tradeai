import { motion } from 'framer-motion'
import { TrendingUp, TrendingDown, Eye } from 'lucide-react'
import { useMarketStore, useUIStore } from '../store'

export default function Watchlist() {
  const { watchlist, activeSymbol, setActiveSymbol } = useMarketStore()
  const { backendConnected } = useUIStore()

  return (
    <div className="card p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-text-secondary">Watchlist</h3>
        <div className="flex items-center gap-2">
          <span className="text-[10px] text-text-muted mono">{watchlist.length} stocks</span>
          {backendConnected && <span className="text-[9px] text-neon-green font-semibold mono">● LIVE</span>}
        </div>
      </div>

      <div className="space-y-1">
        {watchlist.map((stock, i) => {
          const isActive = stock.symbol === activeSymbol
          const price = Number(stock.price) || 0
          const change = Number(stock.change) || Number(stock.change_percent) || 0

          return (
            <motion.div
              key={stock.symbol}
              className={`flex items-center gap-3 p-2.5 rounded-lg cursor-pointer transition-all ${
                isActive ? 'bg-neon-cyan/5 border border-neon-cyan/15' : 'hover:bg-white/3'
              }`}
              onClick={() => setActiveSymbol(stock.symbol)}
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: i * 0.03 }}
              whileHover={{ x: 3 }}
            >
              {/* Signal indicator */}
              <div className={`w-1 h-8 rounded-full ${
                stock.signal === 'BUY' ? 'bg-neon-green' : stock.signal === 'SELL' ? 'bg-neon-red' : 'bg-neon-orange'
              }`} />

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs font-semibold text-text-primary">{stock.symbol.replace('.NS', '').replace('.BO', '')}</span>
                  {stock.signal && stock.signal !== '—' && (
                    <span className={`text-[9px] px-1.5 py-0.5 rounded font-bold mono ${
                      stock.signal === 'BUY' ? 'signal-buy' : stock.signal === 'SELL' ? 'signal-sell' : 'signal-hold'
                    }`}>
                      {stock.signal}
                    </span>
                  )}
                </div>
                <p className="text-[10px] text-text-muted truncate">{stock.name}</p>
              </div>

              <div className="text-right">
                <p className="text-xs font-semibold mono text-text-primary">
                  {price > 0 ? `₹${price.toLocaleString('en-IN')}` : '—'}
                </p>
                <div className="flex items-center justify-end gap-0.5">
                  {change >= 0 ? (
                    <TrendingUp size={9} className="text-neon-green" />
                  ) : (
                    <TrendingDown size={9} className="text-neon-red" />
                  )}
                  <span className={`text-[10px] mono font-semibold ${change >= 0 ? 'text-neon-green' : 'text-neon-red'}`}>
                    {change >= 0 ? '+' : ''}{change.toFixed(2)}%
                  </span>
                </div>
              </div>
            </motion.div>
          )
        })}
      </div>
    </div>
  )
}
