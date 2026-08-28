import { Settings as SettingsIcon, Moon, Sun, Monitor, Bell, Shield } from 'lucide-react'
import { useTheme } from '../theme/ThemeProvider'
import { getBackendDiagnostics } from '../services/api'

export default function Settings() {
  const { theme, toggleTheme, isDark } = useTheme()
  const diagnostics = getBackendDiagnostics()

  return (
    <div className="nt-page">
      <div className="nt-page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
          <SettingsIcon size={22} style={{ color: 'var(--accent-primary)' }} />
          <div>
            <h1 className="nt-page-title">Settings</h1>
            <p className="nt-page-subtitle">Configure application preferences and connections</p>
          </div>
        </div>
      </div>

      <div style={{ maxWidth: '800px', display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
        {/* Appearance */}
        <div className="nt-panel">
          <div className="nt-panel-header">
            <div className="nt-panel-title">
              <Monitor size={16} /> Appearance
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 'var(--space-3) 0' }}>
            <div>
              <div style={{ fontSize: 'var(--text-sm)', fontWeight: 'var(--weight-medium)', marginBottom: 'var(--space-1)' }}>Theme</div>
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-tertiary)' }}>Toggle between Light and Dark research modes.</div>
            </div>
            <button className="nt-btn nt-btn-secondary" onClick={toggleTheme} style={{ minWidth: '120px' }}>
              {isDark ? <><Sun size={14} /> Light Mode</> : <><Moon size={14} /> Dark Mode</>}
            </button>
          </div>
        </div>

        {/* Network & API */}
        <div className="nt-panel">
          <div className="nt-panel-header">
            <div className="nt-panel-title">
              <Shield size={16} /> Network & API
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)', padding: 'var(--space-3) 0' }}>
            <div className="nt-data-pair">
              <span className="nt-data-label">API Base URL</span>
              <span className="mono" style={{ fontSize: 'var(--text-sm)', color: 'var(--text-primary)' }}>
                {diagnostics.apiBase}
              </span>
            </div>
            <div className="nt-data-pair">
              <span className="nt-data-label">WebSocket URL</span>
              <span className="mono" style={{ fontSize: 'var(--text-sm)', color: 'var(--text-primary)' }}>
                {diagnostics.wsBase || 'Not configured'}
              </span>
            </div>
            
            <div style={{ padding: 'var(--space-3)', background: 'var(--bg-secondary)', borderRadius: 'var(--radius-sm)', marginTop: 'var(--space-2)' }}>
              <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-secondary)' }}>
                To override these connection endpoints, set <code>VITE_API_URL</code> and <code>VITE_WS_URL</code> in your environment variables.
              </p>
            </div>
          </div>
        </div>

        {/* Notifications */}
        <div className="nt-panel">
          <div className="nt-panel-header">
            <div className="nt-panel-title">
              <Bell size={16} /> Notifications
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 'var(--space-3) 0', borderBottom: '1px solid var(--border-secondary)' }}>
            <div>
              <div style={{ fontSize: 'var(--text-sm)', fontWeight: 'var(--weight-medium)', marginBottom: 'var(--space-1)' }}>Signal Alerts</div>
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-tertiary)' }}>Get notified when a strong BUY/SELL signal is generated.</div>
            </div>
            <div className="nt-badge nt-badge-neutral">Disabled</div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 'var(--space-3) 0' }}>
            <div>
              <div style={{ fontSize: 'var(--text-sm)', fontWeight: 'var(--weight-medium)', marginBottom: 'var(--space-1)' }}>News Alerts</div>
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-tertiary)' }}>High impact market news notifications.</div>
            </div>
            <div className="nt-badge nt-badge-neutral">Disabled</div>
          </div>
        </div>
      </div>
    </div>
  )
}
