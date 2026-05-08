import { useEffect, useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import { Flame, RefreshCw, Shield, Sparkles, Target, Zap } from 'lucide-react'
import { useSentimentStore, useUIStore } from '../store'
import {
  buildOpportunityReasons,
  EmptyState,
  formatPercent,
  formatPrice,
  isNumber,
  LiveBadge,
  movementTone,
  PanelHeader,
  signalTone,
} from './LiveDataStates'

const filters = [
  { id: 'all', label: 'Strongest', icon: Sparkles },
  { id: 'Breakout', label: 'Breakouts', icon: Zap },
  { id: 'Safest', label: 'Safest', icon: Shield },
  { id: 'Trending', label: 'Momentum', icon: Flame },
]

export default function MarketOpportunities() {
  const { trendingStocks, fetchOpportunities, opportunitiesLoading, opportunitySummary } = useSentimentStore()
  const { backendConnected } = useUIStore()
  const [activeFilter, setActiveFilter] = useState('all')

  useEffect(() => {
    if (backendConnected) fetchOpportunities()
  }, [backendConnected, fetchOpportunities])

  const filteredStocks = useMemo(() => {
    if (activeFilter === 'all') return trendingStocks
    if (activeFilter === 'Trending') {
      return trendingStocks.filter((stock) => stock.category === 'Trending' || stock.momentum === 'HIGH')
    }
    return trendingStocks.filter((stock) => stock.category === activeFilter || (activeFilter === 'Breakout' && stock.breakoutPotential))
  }, [activeFilter, trendingStocks])

  return (
    <section className="card panel-card opportunities-panel">
      <PanelHeader
        icon={Target}
        eyebrow="AI Stock Opportunities"
        title="Opportunity Radar"
        action={<LiveBadge connected={backendConnected} loading={opportunitiesLoading} />}
      />

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="segmented-control">
          {filters.map((filter) => {
            const Icon = filter.icon
            const active = activeFilter === filter.id
            return (
              <button
                key={filter.id}
                className={active ? 'active' : ''}
                onClick={() => setActiveFilter(filter.id)}
                type="button"
              >
                <Icon size={13} />
                <span>{filter.label}</span>
              </button>
            )
          })}
        </div>

        {isNumber(opportunitySummary?.totalScanned) && (
          <span className="mono text-[10px] text-text-muted">
            {opportunitySummary.totalScanned} symbols scanned
          </span>
        )}
      </div>

      {filteredStocks.length === 0 ? (
        <EmptyState
          icon={backendConnected ? RefreshCw : Target}
          loading={backendConnected}
          title={backendConnected ? 'Scanning live stock opportunities...' : 'Waiting for live opportunities...'}
          detail="The scanner has not returned a qualifying stock yet."
        />
      ) : (
        <div className="mt-4 grid gap-3 lg:grid-cols-2">
          {filteredStocks.slice(0, 8).map((stock, index) => {
            const recommendationTone = signalTone(stock.recommendation || stock.signal)
            const changeTone = movementTone(stock.change_percent)
            const reasons = buildOpportunityReasons(stock)

            return (
              <motion.article
                key={`${stock.symbol}-${stock.category || index}`}
                className="opportunity-card"
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.04 }}
                whileHover={{ y: -2 }}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h4 className="text-base font-semibold text-text-primary">{stock.symbol}</h4>
                      {stock.category && (
                        <span className="micro-chip border-white/10 bg-white/[0.04] text-text-secondary">
                          {stock.category}
                        </span>
                      )}
                    </div>
                    <p className="mt-1 text-xs text-text-muted">{stock.name || stock.fullSymbol}</p>
                  </div>

                  {(stock.recommendation || stock.signal) && (
                    <span className={`micro-chip ${recommendationTone.bg} ${recommendationTone.text} ${recommendationTone.border}`}>
                      {stock.recommendation || stock.signal}
                    </span>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-3">
                  {formatPrice(stock.price) && (
                    <span className="mono text-sm font-semibold text-text-primary">{formatPrice(stock.price)}</span>
                  )}
                  {formatPercent(stock.change_percent) && (
                    <span className={`inline-flex items-center gap-1 text-sm font-semibold ${changeTone.text}`}>
                      {formatPercent(stock.change_percent)}
                    </span>
                  )}
                  {isNumber(stock.score) && (
                    <span className="micro-chip border-neon-cyan/20 bg-neon-cyan/10 text-neon-cyan">
                      Score {stock.score}
                    </span>
                  )}
                  {stock.sentiment && (
                    <span className={`micro-chip ${signalTone(stock.sentiment).bg} ${signalTone(stock.sentiment).text} ${signalTone(stock.sentiment).border}`}>
                      {stock.sentiment}
                    </span>
                  )}
                </div>

                {stock.aiAnalysis ? (
                  <p className="mt-4 line-clamp-3 text-xs leading-relaxed text-text-secondary">{stock.aiAnalysis}</p>
                ) : reasons.length > 0 ? (
                  <div className="mt-4 space-y-1.5">
                    {reasons.slice(0, 4).map((reason) => (
                      <div key={reason} className="reason-line">
                        <span className="reason-dot" />
                        <span>{reason}</span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="mt-4 text-xs text-text-muted">AI reasoning is waiting for a richer live payload for this stock.</p>
                )}
              </motion.article>
            )
          })}
        </div>
      )}
    </section>
  )
}
