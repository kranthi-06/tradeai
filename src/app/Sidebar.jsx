import { NavLink, useLocation } from 'react-router-dom'
import {
  FlaskConical, TrendingUp, Brain, ScanEye, Newspaper,
  Radio, LayoutPanelLeft, List, Beaker, Cpu, Database, Network,
  Activity, Settings, ChevronLeft, ChevronRight, Sparkles, Home, BookOpen, GitCompare
} from 'lucide-react'
import { useUIStore } from '../store'

const navSections = [
  {
    title: 'OVERVIEW',
    items: [
      { to: '/', label: 'Overview', icon: Home },
      { to: '/lab', label: 'Research Lab', icon: FlaskConical },
    ],
  },
  {
    title: 'INTELLIGENCE',
    items: [
      { to: '/models', label: 'Model Insights', icon: Cpu },
      { to: '/market', label: 'Market Intelligence', icon: TrendingUp },
      { to: '/news', label: 'Sentiment Analysis', icon: Newspaper },
      { to: '/chart-intelligence', label: 'Vision Analysis', icon: ScanEye },
      { to: '/reasoning', label: 'AI Reasoning', icon: Brain },
    ],
  },
  {
    title: 'RESEARCH',
    items: [
      { to: '/experiments', label: 'Experiments', icon: Beaker },
      { to: '/datasets', label: 'Datasets', icon: Database },
      { to: '/workspace', label: 'Research Notes', icon: LayoutPanelLeft },
      { to: '/findings', label: 'Findings', icon: BookOpen },
    ],
  },
  {
    title: 'SYSTEM',
    items: [
      { to: '/status', label: 'System Status', icon: Activity },
    ],
  },
]

export default function Sidebar({ collapsed, mobileOpen, onCloseMobile }) {
  const backendConnected = useUIStore((s) => s.backendConnected)
  const location = useLocation()

  return (
    <aside className={`nt-sidebar ${collapsed ? 'collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`}>
      {/* Brand */}
      <div className="nt-sidebar-header">
        {!collapsed && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
            <div className="nt-header-brand-icon">
              <Sparkles size={15} />
            </div>
            <div className="nt-header-brand-text">
              <span className="nt-header-brand-name">NEUROTRADE</span>
              <span className="nt-header-brand-tagline">AI Research Lab</span>
            </div>
          </div>
        )}
        {collapsed && (
          <div className="nt-header-brand-icon" style={{ margin: '0 auto' }}>
            <Sparkles size={15} />
          </div>
        )}
      </div>

      {/* Navigation */}
      <nav className="nt-sidebar-nav" role="navigation" aria-label="Main navigation">
        {navSections.map((section) => (
          <div key={section.title} className="nt-sidebar-section">
            <div className="nt-sidebar-section-title">{section.title}</div>
            {section.items.map((item) => {
              const Icon = item.icon
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) => `nt-nav-item ${isActive ? 'active' : ''}`}
                  onClick={onCloseMobile}
                  title={collapsed ? item.label : undefined}
                >
                  <span className="nt-nav-icon"><Icon size={17} /></span>
                  <span className="nt-nav-label">{item.label}</span>
                </NavLink>
              )
            })}
          </div>
        ))}
      </nav>

      {/* Footer */}
      <div className="nt-sidebar-footer">
        <NavLink
          to="/settings"
          className={({ isActive }) => `nt-nav-item ${isActive ? 'active' : ''}`}
          onClick={onCloseMobile}
          title={collapsed ? 'Settings' : undefined}
        >
          <span className="nt-nav-icon"><Settings size={17} /></span>
          <span className="nt-nav-label">Settings</span>
        </NavLink>

        <div className="nt-sidebar-status" style={{ marginTop: 'var(--space-2)' }}>
          <span className={`nt-status-dot ${backendConnected ? 'online' : 'connecting'}`} />
          <span>{backendConnected ? 'AI ENGINE ONLINE' : 'CONNECTING...'}</span>
        </div>
      </div>
    </aside>
  )
}
