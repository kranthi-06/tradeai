import { useState, useEffect, useMemo, useRef } from 'react'
import { useNavigate } from 'react-router-dom'
import {
  Search, Sun, Moon, Menu, PanelLeftClose, PanelLeftOpen,
  X, ArrowRight, TrendingUp, FlaskConical, Brain, ScanEye,
  Newspaper, Radio, List, Beaker, Database, BookOpen, Cpu, Activity, Settings, LayoutPanelLeft
} from 'lucide-react'
import { useTheme } from '../theme/ThemeProvider'
import { useUIStore, useMarketStore } from '../store'

const COMMAND_ITEMS = [
  { label: 'Research Lab', desc: 'Multi-window research workspace', path: '/lab', icon: FlaskConical, category: 'Pages' },
  { label: 'Market Explorer', desc: 'Live charts and technical indicators', path: '/market', icon: TrendingUp, category: 'Pages' },
  { label: 'AI Analysis', desc: 'Multi-modal stock analysis', path: '/analysis', icon: Brain, category: 'Pages' },
  { label: 'Signal Lab', desc: 'Inspect signal scoring & evidence', path: '/signals', icon: Radio, category: 'Pages' },
  { label: 'Watchlists', desc: 'Monitor tracked assets', path: '/watchlists', icon: List, category: 'Pages' },
  { label: 'Chart Intelligence', desc: 'Upload chart images for vision analysis', path: '/chart-intelligence', icon: ScanEye, category: 'Pages' },
  { label: 'News Intelligence', desc: 'Market news & sentiment filter', path: '/news', icon: Newspaper, category: 'Pages' },
  { label: 'Research Workspace', desc: 'Split chart, indicators & news view', path: '/workspace', icon: LayoutPanelLeft, category: 'Pages' },
  { label: 'Model Insights', desc: 'Model status & architecture overview', path: '/models', icon: Cpu, category: 'Pages' },
  { label: 'AI Reasoning', desc: 'Step-by-step reasoning pipeline', path: '/reasoning', icon: Brain, category: 'Pages' },
  { label: 'Experiments', desc: 'Manage hypotheses and experiments', path: '/experiments', icon: Beaker, category: 'Pages' },
  { label: 'Datasets', desc: 'Inspect data sources & formats', path: '/datasets', icon: Database, category: 'Pages' },
  { label: 'Findings', desc: 'Research knowledge base', path: '/findings', icon: BookOpen, category: 'Pages' },
  { label: 'System Status', desc: 'Live backend health & diagnostics', path: '/status', icon: Activity, category: 'System' },
  { label: 'Settings', desc: 'Theme, alerts & API endpoints', path: '/settings', icon: Settings, category: 'System' },
]

const QUICK_TICKERS = [
  'RELIANCE.NS', 'TCS.NS', 'INFY.NS', 'HDFCBANK.NS',
  'ICICIBANK.NS', 'WIPRO.NS', 'SBIN.NS', 'BHARTIARTL.NS',
]

export default function Header({ onToggleSidebar, onToggleMobile, sidebarCollapsed }) {
  const { isDark, toggleTheme } = useTheme()
  const backendConnected = useUIStore((s) => s.backendConnected)
  const setActiveSymbol = useMarketStore((s) => s.setActiveSymbol)
  const navigate = useNavigate()

  const [cmdOpen, setCmdOpen] = useState(false)
  const [query, setQuery] = useState('')
  const inputRef = useRef(null)

  useEffect(() => {
    const onKeyDown = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setCmdOpen((prev) => !prev)
      } else if (e.key === 'Escape') {
        setCmdOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  useEffect(() => {
    if (cmdOpen) {
      setQuery('')
      setTimeout(() => inputRef.current?.focus(), 20)
    }
  }, [cmdOpen])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    const pages = q
      ? COMMAND_ITEMS.filter((item) =>
          item.label.toLowerCase().includes(q) ||
          item.desc.toLowerCase().includes(q) ||
          item.category.toLowerCase().includes(q)
        )
      : COMMAND_ITEMS

    const tickers = q
      ? QUICK_TICKERS.filter((t) => t.toLowerCase().includes(q))
      : QUICK_TICKERS.slice(0, 4)

    return { pages, tickers }
  }, [query])

  const goTo = (path) => {
    navigate(path)
    setCmdOpen(false)
  }

  const selectTicker = (symbol) => {
    setActiveSymbol(symbol)
    navigate('/market')
    setCmdOpen(false)
  }

  return (
    <>
      <header className="nt-header" role="banner">
        <button
          className="nt-sidebar-toggle nt-mobile-menu"
          onClick={onToggleMobile}
          aria-label="Toggle navigation menu"
          title="Menu"
          style={{ display: 'none' }}
        >
          <Menu size={18} />
        </button>

        <button
          className="nt-sidebar-toggle nt-desktop-sidebar-toggle"
          onClick={onToggleSidebar}
          aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          title={sidebarCollapsed ? 'Expand sidebar (Ctrl+B)' : 'Collapse sidebar (Ctrl+B)'}
        >
          {sidebarCollapsed ? <PanelLeftOpen size={17} /> : <PanelLeftClose size={17} />}
        </button>

        <style>{`
          @media (max-width: 768px) {
            .nt-header .nt-mobile-menu { display: flex !important; }
            .nt-header .nt-desktop-sidebar-toggle { display: none !important; }
            .nt-header .nt-header-subtitle { display: none !important; }
          }
        `}</style>

        <div className="nt-header-brand" style={{ marginRight: 'auto' }}>
          <span className="nt-header-brand-name" style={{ fontSize: 'var(--text-sm)' }}>NEUROTRADE AI</span>
          <span
            className="nt-header-subtitle"
            style={{
              fontFamily: 'var(--font-mono)',
              fontSize: '9px',
              color: 'var(--text-muted)',
              letterSpacing: 'var(--tracking-wider)',
              marginLeft: 'var(--space-2)',
              textTransform: 'uppercase',
            }}
          >
            Market Research OS
          </span>
        </div>

        <button
          className="nt-header-search-trigger"
          aria-label="Open command palette"
          onClick={() => setCmdOpen(true)}
        >
          <Search size={13} />
          <span>Search pages, assets...</span>
          <kbd className="mono" style={{ marginLeft: 'auto', fontSize: '10px', opacity: 0.8 }}>Ctrl+K</kbd>
        </button>

        <div className="nt-header-right">
          <button
            className="nt-header-status"
            onClick={() => navigate('/status')}
            title="View live system status"
            style={{ background: 'none', border: 'none', cursor: 'pointer', borderRadius: 'var(--radius-sm)' }}
          >
            <span className={`nt-status-dot ${backendConnected ? 'online' : 'connecting'}`} />
            <span>{backendConnected ? 'Live API' : 'Offline Mode'}</span>
          </button>

          <div className="nt-header-divider" />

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

      {cmdOpen && (
        <div
          onClick={() => setCmdOpen(false)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'var(--bg-overlay)',
            zIndex: 'var(--z-modal)',
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'center',
            paddingTop: '12vh',
            paddingLeft: 'var(--space-4)',
            paddingRight: 'var(--space-4)',
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            role="dialog"
            aria-modal="true"
            aria-label="Command palette"
            style={{
              width: '100%',
              maxWidth: '560px',
              background: 'var(--bg-panel)',
              border: '1px solid var(--border-primary)',
              borderRadius: 'var(--radius-lg)',
              boxShadow: 'var(--shadow-xl)',
              overflow: 'hidden',
            }}
          >
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: 'var(--space-3)',
              padding: 'var(--space-3) var(--space-4)',
              borderBottom: '1px solid var(--border-secondary)',
            }}>
              <Search size={15} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Jump to a page or ticker (e.g. RELIANCE, news, signals)..."
                style={{
                  flex: 1,
                  background: 'transparent',
                  border: 'none',
                  outline: 'none',
                  color: 'var(--text-primary)',
                  fontSize: 'var(--text-md)',
                }}
              />
              <button
                onClick={() => setCmdOpen(false)}
                aria-label="Close search"
                style={{ background: 'none', border: 'none', color: 'var(--text-muted)', cursor: 'pointer', display: 'flex' }}
              >
                <X size={15} />
              </button>
            </div>

            <div style={{ maxHeight: '380px', overflowY: 'auto', padding: 'var(--space-2)' }}>
              {filtered.tickers.length > 0 && (
                <div style={{ marginBottom: 'var(--space-2)' }}>
                  <div className="nt-sidebar-section-title" style={{ padding: '4px 10px', marginBottom: '2px' }}>ASSETS</div>
                  {filtered.tickers.map((symbol) => (
                    <button
                      key={symbol}
                      className="nt-nav-item"
                      onClick={() => selectTicker(symbol)}
                    >
                      <span className="nt-nav-icon"><TrendingUp size={14} /></span>
                      <span className="nt-nav-label mono">{symbol.replace('.NS', '')}</span>
                      <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>Open chart</span>
                      <ArrowRight size={13} style={{ color: 'var(--text-muted)' }} />
                    </button>
                  ))}
                </div>
              )}

              {filtered.pages.length > 0 && (
                <div>
                  <div className="nt-sidebar-section-title" style={{ padding: '4px 10px', marginBottom: '2px' }}>NAVIGATION</div>
                  {filtered.pages.map((item) => {
                    const Icon = item.icon
                    return (
                      <button
                        key={item.path}
                        className="nt-nav-item"
                        onClick={() => goTo(item.path)}
                      >
                        <span className="nt-nav-icon"><Icon size={15} /></span>
                        <span className="nt-nav-label" style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start' }}>
                          <span style={{ color: 'var(--text-primary)', fontSize: 'var(--text-sm)' }}>{item.label}</span>
                          <span style={{ color: 'var(--text-muted)', fontSize: '11px', fontWeight: 400 }}>{item.desc}</span>
                        </span>
                        <ArrowRight size={13} style={{ color: 'var(--text-muted)' }} />
                      </button>
                    )
                  })}
                </div>
              )}

              {filtered.pages.length === 0 && filtered.tickers.length === 0 && (
                <div style={{ padding: 'var(--space-6)', textAlign: 'center', color: 'var(--text-muted)', fontSize: 'var(--text-sm)' }}>
                  No matches found for &ldquo;{query}&rdquo;
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </>
  )
}
