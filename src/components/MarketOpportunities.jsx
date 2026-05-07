import { motion } from 'framer-motion'
import { TrendingUp, TrendingDown, Star, ArrowUpRight, Flame, Shield, Zap } from 'lucide-react'
import { useSentimentStore, useMarketStore } from '../store'

export default function MarketOpportunities() {
  const { trendingStocks } = useSentimentStore()
  const { setActiveSymbol } = useMarketStore()

  return (
    <div className="card p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-text-secondary">Market Opportunities</h3>
        <div className="flex items-center gap-1">
          <Flame size={12} className="text-neon-orange" />
          <span className="text-[10px] text-neon-orange mono">LIVE</span>
        </div>
      </div>

      {/* Category tabs */}
      <div className="flex gap-1 p-0.5 rounded-lg" style={{ background: 'rgba(255,255,255,0.03)' }}>
        {['Trending', 'Safest', 'Breakout'].map((tab, i) => (
          <button key={tab} className={`flex-1 text-[11px] py-1.5 rounded-md font-medium transition-colors ${i === 0 ? 'bg-neon-cyan/10 text-neon-cyan' : 'text-text-muted hover:text-text-secondary'}`}>
            {tab}
          </button>
        ))}
      </div>

      {/* Stock list */}
      <div className="space-y-1.5">
        {trendingStocks.map((stock, i) => (
          <motion.div
            key={stock.symbol}
            className="flex items-center gap-3 p-2.5 rounded-lg hover:bg-white/3 cursor-pointer transition-colors"
            style={{ background: 'rgba(255,255,255,0.02)' }}
            onClick={() => setActiveSymbol(stock.symbol + '.NS')}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05 }}
            whileHover={{ x: 4 }}
          >
            {/* Rank */}
            <div className="w-6 h-6 rounded-md flex items-center justify-center text-[10px] font-bold mono" style={{
              background: i < 2 ? 'rgba(0,240,255,0.1)' : 'rgba(255,255,255,0.05)',
              color: i < 2 ? '#00f0ff' : '#64748b',
            }}>
              {i + 1}
            </div>

            {/* Stock info */}
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-text-primary">{stock.symbol}</span>
                {i < 2 && <Star size={10} className="text-neon-orange" fill="#f59e0b" />}
              </div>
              <span className="text-[10px] text-text-muted">{stock.recommendation}</span>
            </div>

            {/* Score */}
            <div className="text-right">
              <div className="flex items-center gap-1">
                <span className={`text-xs font-bold mono ${stock.change >= 0 ? 'text-neon-green' : 'text-neon-red'}`}>
                  {stock.change >= 0 ? '+' : ''}{stock.change}%
                </span>
              </div>
              <div className="flex items-center gap-1 mt-0.5">
                <div className="w-12 h-1 rounded-full bg-white/5 overflow-hidden">
                  <motion.div
                    className="h-full rounded-full"
                    style={{ background: stock.score >= 80 ? '#10b981' : stock.score >= 60 ? '#f59e0b' : '#ef4444' }}
                    initial={{ width: 0 }}
                    animate={{ width: `${stock.score}%` }}
                    transition={{ duration: 1, delay: i * 0.1 }}
                  />
                </div>
                <span className="text-[9px] mono text-text-muted">{stock.score}</span>
              </div>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  )
}
