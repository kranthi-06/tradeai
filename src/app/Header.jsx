import { Search, Sun, Moon, Menu } from 'lucide-react'
import { useTheme } from '../theme/ThemeProvider'
import { useUIStore } from '../store'

export default function Header({ onToggleSidebar, onToggleMobile, sidebarCollapsed }) {
  const { isDark, toggleTheme } = useTheme()
  const backendConnected = useUIStore((s) => s.backendConnected)

  return (
    <header className="nt-header" role="banner">
      {/* Mobile menu button */}
      <button
        className="nt-btn-icon"
        onClick={onToggleMobile}
        aria-label="Toggle menu"
        style={{ display: 'none' }}
      >
        <Menu size={18} />
      </button>

      <style>{`
        @media (max-width: 768px) {
          .nt-header .nt-mobile-menu { display: flex !important; }
        }
      `}</style>

      <div className="nt-header-brand" style={{ marginRight: 'auto' }}>
        <span className="nt-header-brand-name" style={{ fontSize: 'var(--text-sm)' }}>NEUROTRADE AI</span>
        <span style={{
          fontFamily: 'var(--font-mono)',
          fontSize: '9px',
          color: 'var(--text-muted)',
          letterSpacing: 'var(--tracking-wider)',
          marginLeft: 'var(--space-2)',
          textTransform: 'uppercase',
        }}>
          Financial Research Laboratory
        </span>
      </div>

      {/* Center: Search */}
      <button className="nt-header-search-trigger" aria-label="Search">
        <Search size={13} />
        <span>Search assets, commands...</span>
        <kbd className="mono" style={{ marginLeft: 'auto' }}>⌘K</kbd>
      </button>

      <div className="nt-header-right">
        {/* Status */}
        <div className="nt-header-status">
          <span className={`nt-status-dot ${backendConnected ? 'online' : 'connecting'}`} />
          <span>{backendConnected ? 'Connected' : 'Connecting'}</span>
        </div>

        <div className="nt-header-divider" />

        {/* Theme toggle */}
        <button
          className="nt-theme-toggle"
          onClick={toggleTheme}
          aria-label={isDark ? 'Switch to light mode' : 'Switch to dark mode'}
          title={isDark ? 'Light Research Mode' : 'Dark Research Mode'}
        >
          {isDark ? <Sun size={16} /> : <Moon size={16} />}
        </button>
      </div>
    </header>
  )
}
