import { useState } from 'react'
import { motion } from 'framer-motion'
import { 
  Activity, BarChart2, BookOpen, Bot, Crosshair, 
  Globe, LayoutDashboard, LineChart, PieChart, 
  Settings, Target, Zap, ChevronLeft, ChevronRight 
} from 'lucide-react'
import { useOSStore } from '../../store'

const navItems = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'scanner', label: 'AI Scanner', icon: Target },
  { id: 'opportunities', label: 'Live Opportunities', icon: Crosshair },
  { id: 'watchlist', label: 'Watchlist', icon: Activity },
  { id: 'pulse', label: 'Market Pulse', icon: Globe },
  { id: 'news', label: 'News Intelligence', icon: BookOpen },
  { id: 'signals', label: 'AI Signals', icon: Zap },
  { id: 'patterns', label: 'Pattern Detection', icon: LineChart },
  { id: 'sentiment', label: 'Sentiment Engine', icon: BarChart2 },
  { id: 'portfolio', label: 'Portfolio', icon: PieChart },
  { id: 'copilot', label: 'AI Assistant', icon: Bot },
]

export default function OSSidebar({ collapsed, setCollapsed }) {
  const [activeId, setActiveId] = useState('signals')
  const { spawnWindow, sidebar, setSidebarState, togglePanel } = useOSStore()

  const handleNavClick = (id) => {
    setActiveId(id)
    if (['scanner', 'opportunities', 'watchlist', 'pulse', 'news', 'signals', 'copilot'].includes(id)) {
      let type = 'signals'
      if (id === 'copilot') type = 'copilot'
      if (id === 'opportunities') type = 'opportunities'
      if (id === 'watchlist') type = 'watchlist'
      if (id === 'news') type = 'news'
      spawnWindow(type)
    }
    if (id === 'patterns') togglePanel('patterns')
  }

  return (
    <motion.aside 
      className={`os-sidebar ${collapsed ? 'collapsed' : ''} ${sidebar.floating ? 'is-floating' : ''} ${sidebar.compact ? 'is-compact' : ''}`}
      initial={false}
      animate={{ width: collapsed || sidebar.compact ? 64 : 240 }}
      transition={{ type: 'spring', stiffness: 300, damping: 30 }}
    >
      <div className="os-sidebar-header">
        <div className="os-brand">
          <span className="os-brand-mark">N</span>
          {!collapsed && (
            <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="os-brand-text">
              <span className="mono text-[10px] text-neon-cyan">NEUROTRADE</span>
              <h2>Market OS</h2>
            </motion.div>
          )}
        </div>
        <button className="collapse-btn" onClick={() => setCollapsed(!collapsed)}>
          {collapsed ? <ChevronRight size={16} /> : <ChevronLeft size={16} />}
        </button>
      </div>
      <div className="os-sidebar-modes">
        <button className={`mode-dot ${sidebar.compact ? 'active' : ''}`} onClick={() => setSidebarState({ compact: !sidebar.compact })} title="Compact mode" />
        <button className={`mode-dot ${sidebar.autoHide ? 'active' : ''}`} onClick={() => setSidebarState({ autoHide: !sidebar.autoHide })} title="Auto-hide mode" />
        <button className={`mode-dot ${sidebar.floating ? 'active' : ''}`} onClick={() => setSidebarState({ floating: !sidebar.floating })} title="Floating mode" />
      </div>

      <div className="os-sidebar-nav">
        {navItems.map(item => {
          const Icon = item.icon
          const isActive = activeId === item.id
          return (
            <button
              key={item.id}
              className={`nav-item ${isActive ? 'active' : ''}`}
              onClick={() => handleNavClick(item.id)}
              title={item.label}
            >
              <div className="icon-wrapper">
                <Icon size={18} />
                {isActive && <div className="active-glow" />}
              </div>
              {!collapsed && <span>{item.label}</span>}
            </button>
          )
        })}
      </div>

      <div className="os-sidebar-footer">
        <button className="nav-item" title="Settings">
          <div className="icon-wrapper"><Settings size={18} /></div>
          {!collapsed && <span>Settings</span>}
        </button>
        {!collapsed && (
          <div className="system-health">
            <div className="health-dot animate-pulse" />
            <span className="mono text-[10px]">AI ENGINE: ONLINE</span>
          </div>
        )}
      </div>
    </motion.aside>
  )
}
