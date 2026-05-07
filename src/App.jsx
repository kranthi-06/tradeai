import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Activity, TrendingUp, Brain, Zap, ArrowUpRight, ArrowDownRight } from 'lucide-react'
import Sidebar from './components/Sidebar'
import TopBar from './components/TopBar'
import TradingChart from './components/TradingChart'
import AISignalPanel from './components/AISignalPanel'
import MarketOpportunities from './components/MarketOpportunities'
import SentimentPanel from './components/SentimentPanel'
import BacktestPanel from './components/BacktestPanel'
import Watchlist from './components/Watchlist'
import TechnicalPanel from './components/TechnicalPanel'
import WorkspacePanel from './components/WorkspacePanel'
import { useLiveSignalStream } from './hooks/useLiveSignalStream'
import { useUIStore } from './store'

function StatWidget({ icon: Icon, label, value, change, color, delay = 0 }) {
  const isPositive = change >= 0
  return (
    <motion.div
      className="card p-4"
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ delay, duration: 0.5 }}
    >
      <div className="flex items-center justify-between mb-3">
        <div className="w-9 h-9 rounded-xl flex items-center justify-center" style={{ background: `${color}15`, border: `1px solid ${color}25` }}>
          <Icon size={16} style={{ color }} />
        </div>
        <div className={`flex items-center gap-0.5 text-xs font-semibold mono ${isPositive ? 'text-neon-green' : 'text-neon-red'}`}>
          {isPositive ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
          {isPositive ? '+' : ''}{change}%
        </div>
      </div>
      <p className="text-[11px] text-text-muted mb-0.5">{label}</p>
      <p className="text-xl font-bold text-text-primary">{value}</p>
    </motion.div>
  )
}

function LiveIndicator() {
  return (
    <div className="flex items-center gap-1.5">
      <div className="relative">
        <div className="w-2 h-2 rounded-full bg-neon-green" />
        <div className="absolute inset-0 w-2 h-2 rounded-full bg-neon-green animate-ping opacity-75" />
      </div>
      <span className="text-[10px] text-neon-green mono font-semibold">LIVE</span>
    </div>
  )
}

export default function App() {
  const { sidebarCollapsed, activePanel } = useUIStore()
  const [loaded, setLoaded] = useState(false)
  useLiveSignalStream('signals', true)

  useEffect(() => {
    setLoaded(true)
  }, [])

  return (
    <div className="min-h-screen bg-dark-950 grid-bg">
      {/* Background effects */}
      <div className="fixed inset-0 pointer-events-none z-0">
        <div className="absolute inset-x-0 top-0 h-px bg-neon-cyan/20" />
        <div className="absolute inset-y-0 left-[260px] w-px bg-neon-cyan/5" />
      </div>

      <Sidebar />

      <motion.main
        className="relative z-10 min-h-screen transition-all duration-300"
        style={{ marginLeft: sidebarCollapsed ? 72 : 260 }}
      >
        <TopBar />

        <AnimatePresence mode="wait">
          {activePanel === 'dashboard' && (
            <motion.div
              key="dashboard"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="p-4 space-y-4"
            >
              {/* Stats row */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <StatWidget icon={TrendingUp} label="Portfolio Value" value="Rs. 12,45,890" change={4.23} color="#00f0ff" delay={0} />
                <StatWidget icon={Brain} label="AI Accuracy (30d)" value="84.7%" change={2.1} color="#10b981" delay={0.05} />
                <StatWidget icon={Activity} label="Signals Today" value="23" change={12} color="#8b5cf6" delay={0.1} />
                <StatWidget icon={Zap} label="Active Alerts" value="7" change={-3} color="#f59e0b" delay={0.15} />
              </div>

              {/* Main grid */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
                {/* Chart */}
                <div className="xl:col-span-8">
                  <TradingChart />
                </div>

                {/* AI Signal */}
                <div className="xl:col-span-4">
                  <AISignalPanel />
                </div>
              </div>

              {/* Second row */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
                {/* Watchlist */}
                <div className="lg:col-span-3">
                  <Watchlist />
                </div>

                {/* Technical Analysis */}
                <div className="lg:col-span-3">
                  <TechnicalPanel />
                </div>

                {/* Market Opportunities */}
                <div className="lg:col-span-3">
                  <MarketOpportunities />
                </div>

                {/* Sentiment */}
                <div className="lg:col-span-3">
                  <SentimentPanel />
                </div>
              </div>

              {/* Backtesting row */}
              <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
                <div className="xl:col-span-12">
                  <BacktestPanel />
                </div>
              </div>
            </motion.div>
          )}

          {activePanel !== 'dashboard' && (
            <motion.div
              key={activePanel}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="p-4"
            >
              <WorkspacePanel panel={activePanel} />
            </motion.div>
          )}
        </AnimatePresence>
      </motion.main>
    </div>
  )
}
