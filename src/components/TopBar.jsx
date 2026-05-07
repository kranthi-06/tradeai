import { useState, useEffect } from 'react'
import { motion } from 'framer-motion'
import { Bell, Search, User, ChevronDown, TrendingUp, TrendingDown, Zap, X } from 'lucide-react'
import { useMarketStore, useUIStore } from '../store'

export default function TopBar() {
  const { activeSymbol, watchlist } = useMarketStore()
  const { activePanel } = useUIStore()
  const [time, setTime] = useState(new Date())
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')

  useEffect(() => {
    const interval = setInterval(() => setTime(new Date()), 1000)
    return () => clearInterval(interval)
  }, [])

  const panelTitles = {
    dashboard: 'Trading Dashboard', signals: 'AI Signal Engine', charts: 'Live Charts',
    analysis: 'Technical Analysis', vision: 'Chart Vision AI', sentiment: 'Market Sentiment',
    opportunities: 'Market Opportunities', backtest: 'Backtesting Engine',
    risk: 'Risk Management', alerts: 'Smart Alerts', settings: 'Settings',
  }

  return (
    <header className="glass-strong px-6 py-3 flex items-center justify-between" style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
      <div className="flex items-center gap-6">
        <div>
          <h2 className="text-lg font-semibold text-text-primary">{panelTitles[activePanel] || 'Dashboard'}</h2>
          <div className="flex items-center gap-3 mt-0.5">
            <div className="flex items-center gap-1.5">
              <div className="w-1.5 h-1.5 rounded-full bg-neon-green animate-pulse-glow" />
              <span className="text-[11px] text-neon-green mono">MARKET OPEN</span>
            </div>
            <span className="text-[11px] text-text-muted">•</span>
            <span className="text-[11px] text-text-muted mono">NSE</span>
            <span className="text-[11px] text-text-muted">•</span>
            <span className="text-[11px] text-text-muted mono">
              {time.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })}
            </span>
          </div>
        </div>
      </div>

      <div className="hidden lg:flex items-center gap-4">
        {watchlist.slice(0, 4).map((stock) => (
          <div key={stock.symbol} className="flex items-center gap-2 px-3 py-1.5 rounded-lg" style={{ background: 'rgba(255,255,255,0.03)' }}>
            <span className="text-xs font-medium text-text-secondary">{stock.symbol.replace('.NS', '')}</span>
            <span className="text-xs font-semibold mono text-text-primary">₹{stock.price.toLocaleString()}</span>
            <span className={`text-[10px] mono font-semibold flex items-center gap-0.5 ${stock.change >= 0 ? 'text-neon-green' : 'text-neon-red'}`}>
              {stock.change >= 0 ? <TrendingUp size={10} /> : <TrendingDown size={10} />}
              {stock.change >= 0 ? '+' : ''}{stock.change}%
            </span>
          </div>
        ))}
      </div>

      <div className="flex items-center gap-3">
        <motion.button onClick={() => setSearchOpen(!searchOpen)} className="w-9 h-9 rounded-lg flex items-center justify-center text-text-secondary hover:text-text-primary hover:bg-white/5 transition-colors" whileTap={{ scale: 0.95 }}>
          {searchOpen ? <X size={16} /> : <Search size={16} />}
        </motion.button>
        {searchOpen && (
          <motion.div initial={{ opacity: 0, width: 0 }} animate={{ opacity: 1, width: 260 }} className="absolute right-48 top-14 glass rounded-xl p-2 z-50">
            <input type="text" value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} placeholder="Search stocks..." className="w-full bg-dark-800/50 border border-white/10 rounded-lg px-3 py-2 text-sm text-text-primary placeholder-text-muted focus:outline-none focus:border-neon-cyan/30" autoFocus />
          </motion.div>
        )}
        <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg" style={{ background: 'rgba(0,240,255,0.08)', border: '1px solid rgba(0,240,255,0.15)' }}>
          <Zap size={12} className="text-neon-cyan" />
          <span className="text-[11px] font-semibold text-neon-cyan mono">AI ACTIVE</span>
        </div>
        <motion.button className="relative w-9 h-9 rounded-lg flex items-center justify-center text-text-secondary hover:text-text-primary hover:bg-white/5 transition-colors" whileTap={{ scale: 0.95 }}>
          <Bell size={16} />
          <span className="absolute -top-0.5 -right-0.5 w-4 h-4 rounded-full bg-neon-red text-[10px] font-bold flex items-center justify-center text-white">3</span>
        </motion.button>
        <motion.button className="flex items-center gap-2 pl-3 pr-2 py-1.5 rounded-lg hover:bg-white/5 transition-colors" whileHover={{ scale: 1.02 }}>
          <div className="w-7 h-7 rounded-lg flex items-center justify-center" style={{ background: 'linear-gradient(135deg, #00f0ff, #8b5cf6)' }}>
            <User size={14} className="text-dark-950" />
          </div>
          <ChevronDown size={12} className="text-text-muted" />
        </motion.button>
      </div>
    </header>
  )
}
