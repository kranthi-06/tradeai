import { motion } from 'framer-motion'
import { Eye, TrendingDown, TrendingUp } from 'lucide-react'
import { useMarketStore, useUIStore } from '../store'
import { cleanSymbol, EmptyState, formatPercent, formatPrice, isNumber, LiveBadge, movementTone, PanelHeader, signalTone } from './LiveDataStates'

export default function Watchlist() {
  const { watchlist, activeSymbol, setActiveSymbol } = useMarketStore()
  const { backendConnected } = useUIStore()

  return (
    <section className="card panel-card watchlist-panel">
      <PanelHeader
        icon={Eye}
        eyebrow="Personal Watchlist"
        title="Live Symbols"
        action={<LiveBadge connected={backendConnected} label={watchlist.length > 0 ? `${watchlist.length} live` : undefined} />}
      />

      {watchlist.length === 0 ? (
        <EmptyState
          icon={Eye}
          loading={backendConnected}
          title={backendConnected ? 'Loading live watchlist...' : 'Waiting for live market connection...'}
          detail="Symbol prices are syncing from the live market feed."
        />
      ) : (
        <div className="mt-4 space-y-1.5">
          {watchlist.map((stock, index) => {
            const isActive = stock.symbol === activeSymbol
            const changeTone = movementTone(stock.change)
            const signal = stock.signal ? signalTone(stock.signal) : null
            const DirectionIcon = isNumber(stock.change) && stock.change < 0 ? TrendingDown : TrendingUp

            return (
              <motion.button
                type="button"
                key={stock.symbol}
                className={`watchlist-row ${isActive ? 'active' : ''}`}
                onClick={() => setActiveSymbol(stock.symbol)}
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: index * 0.025 }}
                whileHover={{ x: 2 }}
              >
                <div className="min-w-0 text-left">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-semibold text-text-primary">{cleanSymbol(stock.symbol)}</span>
                    {signal && (
                      <span className={`micro-chip ${signal.bg} ${signal.text} ${signal.border}`}>
                        {stock.signal}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 truncate text-[11px] text-text-muted">{stock.name || stock.symbol}</p>
                </div>

                <div className="shrink-0 text-right">
                  <p className="mono text-xs font-semibold text-text-primary">{formatPrice(stock.price) || 'Price pending'}</p>
                  {formatPercent(stock.change) && (
                    <span className={`mt-1 inline-flex items-center justify-end gap-1 text-[11px] font-semibold ${changeTone.text}`}>
                      <DirectionIcon size={11} />
                      {formatPercent(stock.change)}
                    </span>
                  )}
                </div>
              </motion.button>
            )
          })}
        </div>
      )}
    </section>
  )
}
