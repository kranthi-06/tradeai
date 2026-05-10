import { useState, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Activity, BarChart2, BookOpen, Bot, Crosshair,
  Globe, LayoutDashboard, LineChart, PieChart,
  Settings, Target, Zap, ChevronLeft, ChevronRight,
  Cpu, Radio, Wallet, Search, Command, DollarSign,
  Gauge, Layers, Shield, Sparkles
} from 'lucide-react'
import { useOSStore, useUIStore } from '../../store'

const navSections = [
  {
    title: 'INTELLIGENCE',
    items: [
      { id: 'dashboard', label: 'Neuro Workspace', icon: LayoutDashboard, shortcut: '⌘1', type: null },
      { id: 'scanner', label: 'AI Scanner', icon: Target, shortcut: '⌘2', type: 'scanner' },
      { id: 'signals', label: 'Signal Intelligence', icon: Zap, shortcut: '⌘3', type: 'signals' },
      { id: 'patterns', label: 'Pattern Detection', icon: LineChart, shortcut: '⌘4', type: 'patterns' },
    ],
  },
  {
    title: 'MARKET',
    items: [
      { id: 'pulse', label: 'Market Pulse', icon: Activity, shortcut: '⌘5', type: 'sentiment' },
      { id: 'sentiment', label: 'Sentiment Engine', icon: Gauge, shortcut: '⌘6', type: 'sentiment' },
      { id: 'news', label: 'News Intelligence', icon: BookOpen, shortcut: '⌘7', type: 'news' },
    ],
  },
  {
    title: 'EXECUTION',
    items: [
      { id: 'terminal', label: 'Trade Terminal', icon: DollarSign, shortcut: '⌘8', type: 'terminal' },
      { id: 'watchlist', label: 'Watchlists', icon: Crosshair, shortcut: '⌘9', type: 'watchlist' },
      { id: 'portfolio', label: 'Portfolio', icon: PieChart, shortcut: '⌘0', type: null },
    ],
  },
  {
    title: 'SYSTEM',
    items: [
      { id: 'copilot', label: 'AI Assistant', icon: Bot, shortcut: '⌘A', type: 'copilot' },
      { id: 'workspaces', label: 'Workspaces', icon: Layers, shortcut: '⌘W', type: null },
    ],
  },
]

export default function OSSidebar({ collapsed, setCollapsed }) {
  const [activeId, setActiveId] = useState('dashboard')
  const [hovered, setHovered] = useState(null)
  const { spawnWindow, sidebar, setSidebarState, togglePanel, setCommandPaletteOpen } = useOSStore()
  const { backendConnected } = useUIStore()

  const isCompact = collapsed || sidebar.compact

  const handleNavClick = useCallback((item) => {
    setActiveId(item.id)
    if (item.type) {
      spawnWindow(item.type, { title: item.label })
    }
    if (item.id === 'patterns') togglePanel('patterns')
    if (item.id === 'workspaces') setCommandPaletteOpen(true)
  }, [spawnWindow, togglePanel, setCommandPaletteOpen])

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'b') {
        e.preventDefault()
        setCollapsed(prev => !prev)
      }
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault()
        setCommandPaletteOpen(true)
      }
    }
    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [setCollapsed, setCommandPaletteOpen])

  return (
    <motion.aside
      className={`os-sidebar ${isCompact ? 'collapsed' : ''} ${sidebar.floating ? 'is-floating' : ''}`}
      initial={false}
      animate={{ width: isCompact ? 68 : 252 }}
      transition={{ type: 'spring', stiffness: 350, damping: 32 }}
      onMouseEnter={() => sidebar.autoHide && setCollapsed(false)}
      onMouseLeave={() => sidebar.autoHide && setCollapsed(true)}
    >
      {/* Brand */}
      <div className="os-sidebar-header">
        <div className="os-brand">
          <div className="os-brand-mark">
            <Sparkles size={16} />
          </div>
          <AnimatePresence>
            {!isCompact && (
              <motion.div
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -8 }}
                className="os-brand-text"
              >
                <span className="os-brand-label mono">NEUROTRADE</span>
                <h2>Market OS</h2>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <button className="collapse-btn" onClick={() => setCollapsed(!collapsed)} title="Toggle Sidebar (⌘B)">
          {isCompact ? <ChevronRight size={14} /> : <ChevronLeft size={14} />}
        </button>
      </div>

      {/* Mode dots */}
      <div className="os-sidebar-modes">
        <button className={`mode-dot ${sidebar.compact ? 'active' : ''}`} onClick={() => setSidebarState({ compact: !sidebar.compact })} title="Compact" />
        <button className={`mode-dot ${sidebar.autoHide ? 'active' : ''}`} onClick={() => setSidebarState({ autoHide: !sidebar.autoHide })} title="Auto-hide" />
        <button className={`mode-dot ${sidebar.floating ? 'active' : ''}`} onClick={() => setSidebarState({ floating: !sidebar.floating })} title="Floating" />
      </div>

      {/* Quick search */}
      {!isCompact && (
        <button className="sidebar-search-btn" onClick={() => setCommandPaletteOpen(true)}>
          <Search size={13} />
          <span>Search commands...</span>
          <kbd className="mono">⌘K</kbd>
        </button>
      )}

      {/* Navigation */}
      <nav className="os-sidebar-nav">
        {navSections.map(section => (
          <div key={section.title} className="sidebar-section">
            {!isCompact && <div className="sidebar-section-title mono">{section.title}</div>}
            {section.items.map(item => {
              const Icon = item.icon
              const isActive = activeId === item.id
              const isHovered = hovered === item.id

              return (
                <button
                  key={item.id}
                  className={`nav-item ${isActive ? 'active' : ''}`}
                  onClick={() => handleNavClick(item)}
                  onMouseEnter={() => setHovered(item.id)}
                  onMouseLeave={() => setHovered(null)}
                  title={isCompact ? `${item.label} (${item.shortcut})` : undefined}
                >
                  <div className="icon-wrapper">
                    <Icon size={17} />
                    {isActive && <div className="active-glow" />}
                    {isActive && <div className="active-pulse" />}
                  </div>
                  <AnimatePresence>
                    {!isCompact && (
                      <motion.span
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                      >
                        {item.label}
                      </motion.span>
                    )}
                  </AnimatePresence>
                  {!isCompact && isHovered && (
                    <kbd className="nav-shortcut mono">{item.shortcut}</kbd>
                  )}
                </button>
              )
            })}
          </div>
        ))}
      </nav>

      {/* Footer */}
      <div className="os-sidebar-footer">
        <button className="nav-item" title="Settings" onClick={() => setCommandPaletteOpen(true)}>
          <div className="icon-wrapper"><Settings size={17} /></div>
          {!isCompact && <span>Settings</span>}
        </button>

        {!isCompact && (
          <div className={`system-health-bar ${backendConnected ? 'online' : 'offline'}`}>
            <div className="health-indicator">
              <Radio size={11} />
              <span className="mono">{backendConnected ? 'AI ENGINE: ONLINE' : 'CONNECTING...'}</span>
            </div>
            <div className="health-dots">
              <span className="health-dot-item" style={{ background: backendConnected ? '#22c55e' : '#ef4444' }} />
              <span className="health-dot-item" style={{ background: '#22c55e' }} />
              <span className="health-dot-item" style={{ background: '#22c55e' }} />
            </div>
          </div>
        )}

        {isCompact && (
          <div className="compact-status">
            <div className={`compact-status-dot ${backendConnected ? 'online' : 'offline'}`} />
          </div>
        )}
      </div>
    </motion.aside>
  )
}
