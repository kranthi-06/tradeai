import { useState, useEffect, useCallback } from 'react'
import { Activity, Terminal, Server, RefreshCw, Cpu } from 'lucide-react'
import { useUIStore } from '../store'
import { checkHealth, checkReadiness, getBackendDiagnostics } from '../services/api'

function formatUptime(seconds) {
  if (seconds == null) return '—'
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  const s = Math.floor(seconds % 60)
  return `${h}h ${m}m ${s}s`
}

export default function SystemStatus() {
  const backendConnected = useUIStore((s) => s.backendConnected)
  const setBackendConnected = useUIStore((s) => s.setBackendConnected)
  const diagnostics = getBackendDiagnostics()

  const [statusData, setStatusData] = useState(null)
  const [readyData, setReadyData] = useState(null)
  const [latencyMs, setLatencyMs] = useState(null)
  const [checking, setChecking] = useState(false)
  const [logs, setLogs] = useState([])

  const pushLog = useCallback((msg, type = 'info') => {
    const entry = {
      time: new Date().toLocaleTimeString('en-US', { hour12: false }),
      msg,
      type,
    }
    setLogs((prev) => [entry, ...prev].slice(0, 40))
  }, [])

  const runProbe = useCallback(async () => {
    setChecking(true)
    const start = performance.now()
    const [health, ready] = await Promise.all([checkHealth(), checkReadiness()])
    const elapsed = Math.round(performance.now() - start)

    if (health?.status === 'healthy' || health?.alive) {
      setBackendConnected(true)
      setStatusData(health)
      setReadyData(ready)
      setLatencyMs(elapsed)
      pushLog(`Health probe OK (${elapsed}ms) — v${health.version || 'local'}`, 'success')
    } else {
      setBackendConnected(false)
      setStatusData(null)
      setReadyData(null)
      setLatencyMs(null)
      pushLog(`Backend unreachable at ${diagnostics.apiBase} (running in offline UI mode)`, 'warn')
    }
    setChecking(false)
  }, [diagnostics.apiBase, pushLog, setBackendConnected])

  useEffect(() => {
    runProbe()
    const interval = setInterval(runProbe, 30000)
    return () => clearInterval(interval)
  }, [runProbe])

  const services = [
    {
      name: 'FastAPI Backend',
      online: backendConnected,
      detail: latencyMs != null ? `${latencyMs}ms` : 'Offline',
      extra: statusData?.process ? formatUptime(statusData.process.uptime_seconds) : '—',
    },
    {
      name: 'WebSocket Manager',
      online: backendConnected,
      detail: statusData?.connections != null ? `${statusData.connections} active` : '—',
      extra: diagnostics.wsBase || 'Not set',
    },
    {
      name: 'Optional MongoDB',
      online: Boolean(readyData?.services?.mongodb),
      detail: readyData?.services?.mongodb ? 'Connected' : 'Optional / Off',
      extra: 'In-memory safe',
    },
    {
      name: 'Optional Redis Bus',
      online: Boolean(readyData?.services?.redis),
      detail: readyData?.services?.redis ? 'Connected' : 'Optional / Off',
      extra: 'Single-node OK',
    },
  ]

  return (
    <div className="nt-page">
      <div className="nt-page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 'var(--space-3)' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
          <Activity size={22} style={{ color: 'var(--accent-primary)' }} />
          <div>
            <h1 className="nt-page-title">System Status</h1>
            <p className="nt-page-subtitle">Live diagnostics from your local or self-hosted NeuroTrade API</p>
          </div>
        </div>
        <button className="nt-btn nt-btn-secondary nt-btn-sm" onClick={runProbe} disabled={checking}>
          <RefreshCw size={13} className={checking ? 'animate-spin' : ''} />
          {checking ? 'Checking...' : 'Run Check'}
        </button>
      </div>

      <div className="nt-metrics-grid" style={{ marginBottom: 'var(--space-5)' }}>
        <div className="nt-metric-card">
          <span className="nt-metric-label">API State</span>
          <span className={`nt-metric-value ${backendConnected ? 'text-bullish' : ''}`} style={{ fontSize: 'var(--text-lg)' }}>
            {backendConnected ? 'ONLINE' : 'OFFLINE'}
          </span>
        </div>
        <div className="nt-metric-card">
          <span className="nt-metric-label">Probe Latency</span>
          <span className="nt-metric-value" style={{ fontSize: 'var(--text-lg)' }}>
            {latencyMs != null ? `${latencyMs}ms` : '—'}
          </span>
        </div>
        <div className="nt-metric-card">
          <span className="nt-metric-label">Process Memory</span>
          <span className="nt-metric-value" style={{ fontSize: 'var(--text-lg)' }}>
            {statusData?.process?.memory_rss_mb != null ? `${statusData.process.memory_rss_mb} MB` : '—'}
          </span>
        </div>
        <div className="nt-metric-card">
          <span className="nt-metric-label">API Base</span>
          <span className="mono text-xs text-secondary truncate" title={diagnostics.apiBase}>
            {diagnostics.apiBase}
          </span>
        </div>
      </div>

      <div className="nt-split nt-split-2-1" style={{ gap: 'var(--space-5)' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          <div className="nt-panel">
            <div className="nt-panel-header">
              <div className="nt-panel-title"><Server size={16} /> Service Health</div>
              <span className="nt-badge nt-badge-info">Zero-Paid Stack</span>
            </div>
            <table style={{ width: '100%', textAlign: 'left', borderCollapse: 'collapse' }}>
              <thead>
                <tr className="text-xs text-tertiary mono">
                  <th style={{ paddingBottom: '10px', borderBottom: '1px solid var(--border-secondary)', fontWeight: 400 }}>SERVICE</th>
                  <th style={{ paddingBottom: '10px', borderBottom: '1px solid var(--border-secondary)', fontWeight: 400 }}>STATUS</th>
                  <th style={{ paddingBottom: '10px', borderBottom: '1px solid var(--border-secondary)', fontWeight: 400 }}>STATE</th>
                  <th style={{ paddingBottom: '10px', borderBottom: '1px solid var(--border-secondary)', fontWeight: 400 }}>INFO</th>
                </tr>
              </thead>
              <tbody className="mono text-sm">
                {services.map((svc) => (
                  <tr key={svc.name}>
                    <td style={{ padding: '12px 0', color: 'var(--text-primary)' }}>{svc.name}</td>
                    <td style={{ padding: '12px 0' }}>
                      <span className={`nt-status-dot ${svc.online ? 'online' : 'connecting'}`} />
                    </td>
                    <td style={{ padding: '12px 0', color: 'var(--text-secondary)' }}>{svc.detail}</td>
                    <td style={{ padding: '12px 0', color: 'var(--text-muted)' }}>{svc.extra}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="nt-panel">
            <div className="nt-panel-header">
              <div className="nt-panel-title"><Cpu size={16} /> Free Data & AI Engines</div>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-2)', fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>
              <div className="nt-data-pair">
                <span>Market Data</span>
                <span className="nt-badge nt-badge-bullish">yfinance (Free)</span>
              </div>
              <div className="nt-data-pair">
                <span>Chart Widgets</span>
                <span className="nt-badge nt-badge-bullish">TradingView Embed (Free)</span>
              </div>
              <div className="nt-data-pair">
                <span>Vision Engine</span>
                <span className="nt-badge nt-badge-info">OpenCV / YOLOv8 (Local)</span>
              </div>
              <div className="nt-data-pair">
                <span>Signal Scoring</span>
                <span className="nt-badge nt-badge-info">Local Quantitative Engine</span>
              </div>
            </div>
          </div>
        </div>

        <div className="nt-panel" style={{ display: 'flex', flexDirection: 'column' }}>
          <div className="nt-panel-header">
            <div className="nt-panel-title"><Terminal size={16} /> Probe Log</div>
            <button className="nt-btn nt-btn-ghost nt-btn-sm" onClick={() => setLogs([])}>Clear</button>
          </div>
          <div style={{
            flex: 1,
            background: 'var(--bg-secondary)',
            border: '1px solid var(--border-secondary)',
            borderRadius: 'var(--radius-sm)',
            padding: 'var(--space-3)',
            overflowY: 'auto',
            maxHeight: '360px',
            minHeight: '220px',
          }}>
            {logs.length === 0 ? (
              <div className="mono text-xs text-muted">No probe events yet.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontFamily: 'var(--font-mono)', fontSize: '11px' }}>
                {logs.map((log, i) => (
                  <div key={i} style={{ display: 'flex', gap: 'var(--space-3)' }}>
                    <span style={{ color: 'var(--text-muted)', flexShrink: 0 }}>{log.time}</span>
                    <span style={{
                      color: log.type === 'success' ? 'var(--color-bullish)'
                        : log.type === 'warn' ? 'var(--color-warning)'
                        : 'var(--text-secondary)',
                    }}>
                      {log.msg}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
