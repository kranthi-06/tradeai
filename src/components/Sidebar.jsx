import { motion, AnimatePresence } from 'framer-motion'
import { 
  LayoutDashboard, TrendingUp, BarChart3, Brain, Newspaper, 
  History, Settings, ChevronLeft, ChevronRight, Activity,
  Eye, Zap, Target, Shield, Bell, Search, Moon, Sun,
  Wifi, WifiOff, LogOut, User, HelpCircle, Cpu
} from 'lucide-react'
import { useUIStore } from '../store'

const menuItems = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'signals', label: 'AI Signals', icon: Brain },
  { id: 'charts', label: 'Live Charts', icon: TrendingUp },
  { id: 'analysis', label: 'Technical Analysis', icon: BarChart3 },
  { id: 'vision', label: 'Chart Vision', icon: Eye },
  { id: 'sentiment', label: 'Sentiment', icon: Newspaper },
  { id: 'opportunities', label: 'Opportunities', icon: Target },
  { id: 'backtest', label: 'Backtesting', icon: History },
  { id: 'risk', label: 'Risk Manager', icon: Shield },
  { id: 'alerts', label: 'Smart Alerts', icon: Zap },
  { id: 'diagnostics', label: 'Diagnostics', icon: Activity },
]

const bottomItems = [
  { id: 'settings', label: 'Settings', icon: Settings },
  { id: 'help', label: 'Help', icon: HelpCircle },
]

export default function Sidebar() {
  const { sidebarCollapsed, toggleSidebar, activePanel, setActivePanel, backendConnected } = useUIStore()
  const isConnected = backendConnected

  return (
    <motion.aside
      initial={false}
      animate={{ width: sidebarCollapsed ? 72 : 260 }}
      transition={{ duration: 0.3, ease: [0.4, 0, 0.2, 1] }}
      className="fixed left-0 top-0 h-screen z-50 flex flex-col glass-strong"
      style={{ borderRight: '1px solid rgba(255,255,255,0.06)' }}
    >
      {/* Logo */}
      <div className="flex items-center gap-3 px-4 py-5" style={{ borderBottom: '1px solid rgba(255,255,255,0.06)' }}>
        <motion.div 
          className="flex items-center justify-center w-10 h-10 rounded-xl"
          style={{ 
            background: 'linear-gradient(135deg, rgba(0,240,255,0.2), rgba(139,92,246,0.2))',
            border: '1px solid rgba(0,240,255,0.3)'
          }}
          whileHover={{ scale: 1.05 }}
          whileTap={{ scale: 0.95 }}
        >
          <Cpu size={20} className="text-neon-cyan" />
        </motion.div>
        <AnimatePresence>
          {!sidebarCollapsed && (
            <motion.div
              initial={{ opacity: 0, x: -10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -10 }}
              transition={{ duration: 0.2 }}
            >
              <h1 className="text-sm font-bold display gradient-text tracking-wider">NEUROTRADE</h1>
              <p className="text-[10px] text-text-muted tracking-widest">AI INTELLIGENCE</p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Navigation */}
      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {menuItems.map((item) => {
          const Icon = item.icon
          const isActive = activePanel === item.id
          return (
            <motion.button
              key={item.id}
              onClick={() => setActivePanel(item.id)}
              className={`w-full sidebar-item ${isActive ? 'active' : ''}`}
              whileHover={{ x: 4 }}
              whileTap={{ scale: 0.98 }}
              title={sidebarCollapsed ? item.label : undefined}
            >
              <Icon size={18} />
              <AnimatePresence>
                {!sidebarCollapsed && (
                  <motion.span
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="whitespace-nowrap"
                  >
                    {item.label}
                  </motion.span>
                )}
              </AnimatePresence>
              {isActive && !sidebarCollapsed && (
                <motion.div
                  layoutId="activeIndicator"
                  className="ml-auto w-1.5 h-1.5 rounded-full bg-neon-cyan"
                  style={{ boxShadow: '0 0 8px rgba(0,240,255,0.6)' }}
                />
              )}
            </motion.button>
          )
        })}
      </nav>

      {/* Bottom section */}
      <div className="px-3 py-3 space-y-1" style={{ borderTop: '1px solid rgba(255,255,255,0.06)' }}>
        {bottomItems.map((item) => {
          const Icon = item.icon
          return (
            <motion.button
              key={item.id}
              onClick={() => setActivePanel(item.id)}
              className={`w-full sidebar-item ${activePanel === item.id ? 'active' : ''}`}
              whileHover={{ x: 4 }}
              whileTap={{ scale: 0.98 }}
            >
              <Icon size={18} />
              <AnimatePresence>
                {!sidebarCollapsed && (
                  <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                    {item.label}
                  </motion.span>
                )}
              </AnimatePresence>
            </motion.button>
          )
        })}

        {/* Connection Status */}
        <div className={`sidebar-item ${isConnected ? 'text-neon-green' : 'text-neon-red'}`}>
          {isConnected ? <Wifi size={16} /> : <WifiOff size={16} />}
          <AnimatePresence>
            {!sidebarCollapsed && (
              <motion.span 
                initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="text-xs"
              >
                {isConnected ? 'Connected' : 'Disconnected'}
              </motion.span>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Collapse toggle */}
      <motion.button
        onClick={toggleSidebar}
        className="absolute -right-3 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full flex items-center justify-center bg-dark-700 border border-white/10 text-text-secondary hover:text-neon-cyan hover:border-neon-cyan/30 transition-colors z-10"
        whileHover={{ scale: 1.1 }}
        whileTap={{ scale: 0.9 }}
      >
        {sidebarCollapsed ? <ChevronRight size={12} /> : <ChevronLeft size={12} />}
      </motion.button>
    </motion.aside>
  )
}
