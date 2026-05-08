import { motion, AnimatePresence } from 'framer-motion'
import {
  Activity,
  Bell,
  Bot,
  ChevronLeft,
  ChevronRight,
  Eye,
  LayoutDashboard,
  Newspaper,
  Settings,
  Target,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react'
import { useUIStore } from '../store'

const menuItems = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'opportunities', label: 'Opportunities', icon: Target },
  { id: 'intelligence', label: 'Market Intelligence', icon: Newspaper },
  { id: 'sentiment', label: 'Sentiment', icon: Activity },
  { id: 'alerts', label: 'Alerts', icon: Bell },
  { id: 'watchlist', label: 'Watchlist', icon: Eye },
  { id: 'assistant', label: 'AI Assistant', icon: Bot },
  { id: 'settings', label: 'Settings', icon: Settings },
]

export default function Sidebar() {
  const { sidebarCollapsed, toggleSidebar, activePanel, setActivePanel, backendConnected } = useUIStore()

  return (
    <motion.aside
      initial={false}
      animate={{ width: sidebarCollapsed ? 76 : 244 }}
      transition={{ duration: 0.28, ease: [0.4, 0, 0.2, 1] }}
      className="app-sidebar glass-strong"
    >
      <div className="sidebar-brand">
        <motion.div
          className="brand-mark"
          whileHover={{ scale: 1.04 }}
          whileTap={{ scale: 0.96 }}
        >
          <Zap size={19} />
        </motion.div>

        <AnimatePresence>
          {!sidebarCollapsed && (
            <motion.div
              initial={{ opacity: 0, x: -8 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -8 }}
              transition={{ duration: 0.18 }}
              className="min-w-0"
            >
              <h1 className="text-sm font-semibold tracking-wide text-text-primary">NeuroTrade AI</h1>
              <p className="mt-0.5 text-[10px] uppercase tracking-[0.2em] text-text-muted">Market OS</p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <nav className="sidebar-nav">
        {menuItems.map((item) => {
          const Icon = item.icon
          const isActive = activePanel === item.id

          return (
            <motion.button
              key={item.id}
              onClick={() => setActivePanel(item.id)}
              className={`sidebar-link ${isActive ? 'active' : ''}`}
              whileHover={{ x: sidebarCollapsed ? 0 : 3 }}
              whileTap={{ scale: 0.98 }}
              title={sidebarCollapsed ? item.label : undefined}
              type="button"
            >
              <Icon size={18} />
              <AnimatePresence>
                {!sidebarCollapsed && (
                  <motion.span
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={{ opacity: 0 }}
                    className="truncate"
                  >
                    {item.label}
                  </motion.span>
                )}
              </AnimatePresence>
              {isActive && <motion.span layoutId="sidebarActiveDot" className="sidebar-active-dot" />}
            </motion.button>
          )
        })}
      </nav>

      <div className="sidebar-footer">
        <div className={`connection-pill ${backendConnected ? 'connected' : ''}`}>
          {backendConnected ? <Wifi size={15} /> : <WifiOff size={15} />}
          <AnimatePresence>
            {!sidebarCollapsed && (
              <motion.span initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
                {backendConnected ? 'Live data connected' : 'Live data pending'}
              </motion.span>
            )}
          </AnimatePresence>
        </div>
      </div>

      <motion.button
        onClick={toggleSidebar}
        className="sidebar-toggle"
        whileHover={{ scale: 1.08 }}
        whileTap={{ scale: 0.94 }}
        type="button"
        title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
      >
        {sidebarCollapsed ? <ChevronRight size={13} /> : <ChevronLeft size={13} />}
      </motion.button>
    </motion.aside>
  )
}
