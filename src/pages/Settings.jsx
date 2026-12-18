import { useState } from 'react'
import { Settings as SettingsIcon, Moon, Sun, Monitor, Bell, Shield, Check, RotateCcw } from 'lucide-react'
import { useTheme } from '../theme/ThemeProvider'
import { getBackendDiagnostics, setEndpointOverrides } from '../services/api'
import { useUIStore } from '../store'

const PREFS_KEY = 'neurotrade-alert-prefs'

function loadPrefs() {
  try {
    const raw = localStorage.getItem(PREFS_KEY)
    if (raw) return JSON.parse(raw)
  } catch {}
  return { signalAlerts: false, newsAlerts: false, browserNotifications: false }
}

export default function Settings() {
  const { toggleTheme, isDark } = useTheme()
  const checkBackendAndFetch = useUIStore((s) => s.checkBackendAndFetch)
  const diagnostics = getBackendDiagnostics()

  const [prefs, setPrefs] = useState(loadPrefs)
  const [apiInput, setApiInput] = useState(diagnostics.hasCustomOverride ? diagnostics.apiBase.replace(/\/api\/v1$/, '') : '')
  const [wsInput, setWsInput] = useState(diagnostics.hasCustomOverride ? (diagnostics.wsBase || '') : '')
  const [savedNotice, setSavedNotice] = useState('')

  const togglePref = (key) => {
    setPrefs((prev) => {
      const next = { ...prev, [key]: !prev[key] }
      try { localStorage.setItem(PREFS_KEY, JSON.stringify(next)) } catch {}
      return next
    })
  }

  const handleSaveEndpoints = async (e) => {
    e.preventDefault()
    setEndpointOverrides({ apiUrl: apiInput, wsUrl: wsInput })
    setSavedNotice('Endpoints saved. Re-checking backend...')
    await checkBackendAndFetch()
    setTimeout(() => setSavedNotice(''), 3000)
  }

  const handleResetEndpoints = async () => {
    setApiInput('')
    setWsInput('')
    setEndpointOverrides({ apiUrl: '', wsUrl: '' })
    setSavedNotice('Reset to default local endpoints.')
    await checkBackendAndFetch()
    setTimeout(() => setSavedNotice(''), 3000)
  }

  return (
    <div className="nt-page">
      <div className="nt-page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
          <SettingsIcon size={22} style={{ color: 'var(--accent-primary)' }} />
          <div>
            <h1 className="nt-page-title">Settings</h1>
            <p className="nt-page-subtitle">Configure appearance, local endpoints, and alert preferences</p>
          </div>
        </div>
      </div>

      <div style={{ maxWidth: '820px', display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
        {/* Appearance */}
        <div className="nt-panel">
          <div className="nt-panel-header">
            <div className="nt-panel-title">
              <Monitor size={16} /> Appearance
            </div>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: 'var(--space-2) 0' }}>
            <div>
              <div style={{ fontSize: 'var(--text-sm)', fontWeight: 'var(--weight-medium)', marginBottom: 'var(--space-1)' }}>Theme Mode</div>
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-tertiary)' }}>
                Currently using {isDark ? 'Dark Research' : 'Light Research'} mode.
              </div>
            </div>
            <button className="nt-btn nt-btn-secondary" onClick={toggleTheme} style={{ minWidth: '132px' }}>
              {isDark ? <><Sun size={14} /> Light Mode</> : <><Moon size={14} /> Dark Mode</>}
            </button>
          </div>
        </div>

        {/* Network & API */}
        <form className="nt-panel" onSubmit={handleSaveEndpoints}>
          <div className="nt-panel-header">
            <div className="nt-panel-title">
              <Shield size={16} /> Free Local / Self-Hosted API
            </div>
            <span className="nt-badge nt-badge-bullish">No Paid Keys Required</span>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)', padding: 'var(--space-2) 0' }}>
            <div className="nt-data-pair">
              <span className="nt-data-label">Active API Base</span>
              <span className="mono" style={{ fontSize: 'var(--text-xs)', color: 'var(--text-primary)' }}>
                {diagnostics.apiBase}
              </span>
            </div>
            <div className="nt-data-pair">
              <span className="nt-data-label">Active WebSocket</span>
              <span className="mono" style={{ fontSize: 'var(--text-xs)', color: 'var(--text-primary)' }}>
                {diagnostics.wsBase || 'Not configured'}
              </span>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-3)', marginTop: 'var(--space-2)' }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-tertiary)' }}>Custom API Origin (optional)</span>
                <input
                  type="text"
                  className="nt-search-input"
                  style={{ paddingLeft: '12px', border: '1px solid var(--border-primary)', borderRadius: 'var(--radius-sm)', height: '34px', background: 'var(--bg-input)' }}
                  placeholder="http://localhost:8000"
                  value={apiInput}
                  onChange={(e) => setApiInput(e.target.value)}
                />
              </label>
              <label style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-tertiary)' }}>Custom WebSocket Origin (optional)</span>
                <input
                  type="text"
                  className="nt-search-input"
                  style={{ paddingLeft: '12px', border: '1px solid var(--border-primary)', borderRadius: 'var(--radius-sm)', height: '34px', background: 'var(--bg-input)' }}
                  placeholder="ws://localhost:8000"
                  value={wsInput}
                  onChange={(e) => setWsInput(e.target.value)}
                />
              </label>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', marginTop: 'var(--space-2)' }}>
              <button type="submit" className="nt-btn nt-btn-primary nt-btn-sm">
                <Check size={13} /> Save & Test Connection
              </button>
              <button type="button" className="nt-btn nt-btn-ghost nt-btn-sm" onClick={handleResetEndpoints}>
                <RotateCcw size={13} /> Reset Defaults
              </button>
              {savedNotice && (
                <span className="mono text-xs text-bullish" style={{ marginLeft: 'auto' }}>{savedNotice}</span>
              )}
            </div>
          </div>
        </form>

        {/* Notifications */}
        <div className="nt-panel">
          <div className="nt-panel-header">
            <div className="nt-panel-title">
              <Bell size={16} /> Local Alert Preferences
            </div>
          </div>
          {[
            { key: 'signalAlerts', title: 'Signal Alerts', desc: 'Highlight strong BUY/SELL shifts in the local UI.' },
            { key: 'newsAlerts', title: 'News Sentiment Alerts', desc: 'Flag high-impact sentiment articles as they load.' },
          ].map((item, idx) => (
            <div
              key={item.key}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                padding: 'var(--space-3) 0',
                borderBottom: idx === 0 ? '1px solid var(--border-secondary)' : 'none',
              }}
            >
              <div>
                <div style={{ fontSize: 'var(--text-sm)', fontWeight: 'var(--weight-medium)', marginBottom: '2px' }}>{item.title}</div>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-tertiary)' }}>{item.desc}</div>
              </div>
              <button
                type="button"
                onClick={() => togglePref(item.key)}
                className={`nt-btn nt-btn-sm ${prefs[item.key] ? 'nt-btn-primary' : 'nt-btn-secondary'}`}
                style={{ minWidth: '88px' }}
              >
                {prefs[item.key] ? 'Enabled' : 'Disabled'}
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
