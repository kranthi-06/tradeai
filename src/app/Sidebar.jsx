import { NavLink, Link } from 'react-router-dom'
import {
  FlaskConical, TrendingUp, Brain, ScanEye, Newspaper,
  Radio, LayoutPanelLeft, List, Beaker, Cpu, Database,
  Activity, Settings, Sparkles, LayoutDashboard, BookOpen, ExternalLink
} from 'lucide-react'
import { useUIStore } from '../store'

const navSections = [
  {
    title: 'LABORATORY',
    items: [
      { to: '/overview', label: 'Overview', icon: LayoutDashboard },
      { to: '/lab', label: 'Research Lab', icon: FlaskConical },
      { to: '/workspace', label: 'Workspace', icon: LayoutPanelLeft },
    ],
  },
  {
    title: 'MARKETS & SIGNALS',
    items: [
      { to: '/market', label: 'Market Explorer', icon: TrendingUp },
      { to: '/watchlists', label: 'Watchlists', icon: List },
      { to: '/signals', label: 'Signal Lab', icon: Radio },
      { to: '/analysis', label: 'AI Analysis', icon: Brain },
    ],
  },
  {
    title: 'INTELLIGENCE',
    items: [
      { to: '/news', label: 'News & Sentiment', icon: Newspaper },
      { to: '/chart-intelligence', label: 'Vision Analysis', icon: ScanEye },
      { to: '/reasoning', label: 'AI Reasoning', icon: Brain },
      { to: '/models', label: 'Model Insights', icon: Cpu },
    ],
  },
  {
    title: 'RESEARCH',
    items: [
      { to: '/experiments', label: 'Experiments', icon: Beaker },
      { to: '/datasets', label: 'Datasets', icon: Database },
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

  return (
    <aside className={`nt-sidebar ${collapsed ? 'collapsed' : ''} ${mobileOpen ? 'mobile-open' : ''}`}>
      <div className="nt-sidebar-header">
        <Link to="/overview" style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', margin: collapsed ? '0 auto' : 0, textDecoration: 'none' }}>
          <div className="nt-header-brand-icon">
            <Sparkles size={15} />
          </div>
          {!collapsed && (
            <div className="nt-header-brand-text">
              <span className="nt-header-brand-name">NEUROTRADE</span>
              <span className="nt-header-brand-tagline">Trading AI Lab</span>
            </div>
          )}
        </Link>
      </div>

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

        <NavLink
          to="/"
          className="nt-nav-item"
          onClick={onCloseMobile}
          title={collapsed ? 'Landing Page' : undefined}
        >
          <span className="nt-nav-icon"><ExternalLink size={16} /></span>
          <span className="nt-nav-label">Project Story</span>
        </NavLink>

        <div className="nt-sidebar-status" style={{ marginTop: 'var(--space-2)' }}>
          <span className={`nt-status-dot ${backendConnected ? 'online' : 'connecting'}`} />
          <span>{backendConnected ? 'API ONLINE' : 'FREE LOCAL MODE'}</span>
        </div>
      </div>
    </aside>
  )
}
