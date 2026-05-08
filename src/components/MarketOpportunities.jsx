import { useEffect } from 'react'
import { motion } from 'framer-motion'
import { TrendingUp, TrendingDown, Star, ArrowUpRight, Flame, Shield, Zap, RefreshCw } from 'lucide-react'
import { useSentimentStore, useUIStore } from '../store'

export default function MarketOpportunities() {
  const { trendingStocks, fetchOpportunities, isLoading } = useSentimentStore()
  const { backendConnected } = useUIStore()

  useEffect(() => {
    if (backendConnected) {
      fetchOpportunities()
    }
  }, [backendConnected, fetchOpportunities])

  const getCategoryIcon = (cat) => {
    switch (cat) {
      case 'Trending': return <Flame size={10} className="text-neon-orange" />
      case 'Breakout': return <Zap size={10} className="text-neon-cyan" />
      case 'Safest': return <Shield size={10} className="text-neon-green" />
      default: return <Star size={10} className="text-neon-purple" />
    }
  }

  const getScoreColor = (score) => {
    if (score >= 80) return '#10b981'
    if (score >= 60) return '#00f0ff'
    if (score >= 40) return '#f59e0b'
    return '#ef4444'
  }

  return (
    <div className="card p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-text-secondary">AI Opportunities</h3>
        <div className="flex items-center gap-2">
          {isLoading && <RefreshCw size={12} className="text-neon-cyan animate-spin" />}
          {backendConnected && <span className="text-[9px] text-neon-green font-semibold mono">● LIVE</span>}
        </div>
      </div>

      <div className="space-y-2 max-h-[350px] overflow-y-auto pr-1">
        {trendingStocks.length === 0 && !isLoading && (
          <p className="text-[11px] text-text-muted text-center py-6">
            {backendConnected ? 'Scanning market...' : 'Connect backend for live opportunities'}
          </p>
        )}

        {trendingStocks.map((stock, i) => (
          <motion.div
            key={stock.symbol}
            className="p-3 rounded-lg cursor-pointer transition-all hover:scale-[1.01]"
            style={{ background: 'rgba(255,255,255,0.02)', border: '1px solid rgba(255,255,255,0.04)' }}
            initial={{ opacity: 0, x: -10 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: i * 0.05 }}
          >
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2">
                <span className="text-sm font-bold text-text-primary">{stock.symbol}</span>
                <span className="flex items-center gap-0.5 text-[9px] px-1.5 py-0.5 rounded-md" style={{
                  background: 'rgba(255,255,255,0.05)',
                  border: '1px solid rgba(255,255,255,0.08)',
                }}>
                  {getCategoryIcon(stock.category)}
                  <span className="text-text-muted ml-0.5">{stock.category}</span>
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <div className="text-right">
                  <span className="text-xs font-bold mono" style={{ color: getScoreColor(stock.score) }}>
                    {stock.score}
                  </span>
                  <span className="text-[9px] text-text-muted">/100</span>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                {stock.price > 0 && (
                  <span className="text-[11px] text-text-secondary mono">₹{Number(stock.price).toLocaleString('en-IN')}</span>
                )}
                <span className={`text-[11px] flex items-center gap-0.5 font-semibold ${
                  stock.change >= 0 ? 'text-neon-green' : 'text-neon-red'
                }`}>
                  {stock.change >= 0 ? <ArrowUpRight size={10} /> : <TrendingDown size={10} />}
                  {stock.change >= 0 ? '+' : ''}{typeof stock.change === 'number' ? stock.change.toFixed(2) : stock.change}%
                </span>
              </div>

              <span className={`text-[9px] px-2 py-0.5 rounded-full font-bold mono ${
                stock.recommendation === 'Strong Buy' ? 'bg-neon-green/15 text-neon-green' :
                stock.recommendation === 'Buy' ? 'bg-neon-cyan/15 text-neon-cyan' :
                stock.recommendation === 'Sell' ? 'bg-neon-red/15 text-neon-red' :
                'bg-neon-orange/15 text-neon-orange'
              }`}>
                {stock.recommendation}
              </span>
            </div>

            {/* Momentum bar */}
            <div className="mt-2">
              <div className="flex justify-between text-[9px] text-text-muted mb-0.5">
                <span>Momentum</span>
                <span className="font-semibold" style={{ color: getScoreColor(stock.score) }}>{stock.momentum}</span>
              </div>
              <div className="w-full h-1 rounded-full bg-dark-700">
                <motion.div
                  className="h-1 rounded-full"
                  style={{ background: getScoreColor(stock.score) }}
                  initial={{ width: 0 }}
                  animate={{ width: `${stock.score}%` }}
                  transition={{ delay: 0.2 + i * 0.05, duration: 0.8 }}
                />
              </div>
            </div>
          </motion.div>
        ))}
      </div>
    </div>
  )
}
