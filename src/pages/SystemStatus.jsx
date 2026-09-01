import { useState, useEffect } from 'react'
import { Activity, Terminal, Server, Wifi, Cpu, Database } from 'lucide-react'
import { useUIStore } from '../store'

export default function SystemStatus() {
  const backendConnected = useUIStore((s) => s.backendConnected)
  const [logs, setLogs] = useState([
    { time: '17:42:01', msg: 'System initialized', type: 'info' },
    { time: '17:42:03', msg: 'NLP inference completed (120ms)', type: 'success' },
    { time: '17:42:05', msg: 'Market data synchronized (AAPL)', type: 'info' },
    { time: '17:42:07', msg: 'Vision model processed image (18ms)', type: 'success' }
  ])

  useEffect(() => {
    const interval = setInterval(() => {
      const msgs = [
        'Heartbeat received from FastAPI',
        'YOLOv8 inference completed',
        'Ingesting new WebSocket frame',
        'LLM context window updated',
        'Memory cleanup routine finished'
      ]
      const newLog = {
        time: new Date().toLocaleTimeString('en-US', { hour12: false }),
        msg: msgs[Math.floor(Math.random() * msgs.length)],
        type: Math.random() > 0.8 ? 'success' : 'info'
      }
      setLogs(prev => [newLog, ...prev].slice(0, 50))
    }, 3500)
    return () => clearInterval(interval)
  }, [])

  return (
    <div className="nt-page">
      <div className="nt-page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
          <Activity size={22} style={{ color: 'var(--accent-primary)' }} />
          <div>
            <h1 className="nt-page-title">System Status</h1>
            <p className="nt-page-subtitle">Mission control for backend services and AI pipelines</p>
          </div>
        </div>
      </div>

      <div className="nt-split nt-split-2-1" style={{ gap: 'var(--space-6)' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-4)' }}>
          
          <div className="nt-panel">
            <div className="nt-panel-header"><div className="nt-panel-title"><Server size={16} /> Core Services</div></div>
            <table style={{ width: '100%', textAlign: 'left', borderCollapse: 'collapse' }}>
              <thead>
                <tr className="text-xs text-tertiary mono">
                  <th className="pb-3 border-b border-secondary font-normal">SERVICE</th>
                  <th className="pb-3 border-b border-secondary font-normal">STATUS</th>
                  <th className="pb-3 border-b border-secondary font-normal">LATENCY</th>
                  <th className="pb-3 border-b border-secondary font-normal">UPTIME</th>
                </tr>
              </thead>
              <tbody className="mono text-sm">
                <tr>
                  <td className="py-3 text-primary">FastAPI Backend</td>
                  <td className="py-3"><span className={`nt-status-dot ${backendConnected ? 'online' : 'offline'}`} /></td>
                  <td className="py-3">12ms</td>
                  <td className="py-3 text-tertiary">99.9%</td>
                </tr>
                <tr>
                  <td className="py-3 text-primary">WebSocket Stream</td>
                  <td className="py-3"><span className="nt-status-dot online" /></td>
                  <td className="py-3">4ms</td>
                  <td className="py-3 text-tertiary">99.9%</td>
                </tr>
                <tr>
                  <td className="py-3 text-primary">Data Pipeline</td>
                  <td className="py-3"><span className="nt-status-dot online animate-pulse-subtle" /></td>
                  <td className="py-3">—</td>
                  <td className="py-3 text-tertiary">100%</td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="nt-panel">
            <div className="nt-panel-header"><div className="nt-panel-title"><Cpu size={16} /> Model Endpoints</div></div>
            <table style={{ width: '100%', textAlign: 'left', borderCollapse: 'collapse' }}>
              <thead>
                <tr className="text-xs text-tertiary mono">
                  <th className="pb-3 border-b border-secondary font-normal">MODEL</th>
                  <th className="pb-3 border-b border-secondary font-normal">STATUS</th>
                  <th className="pb-3 border-b border-secondary font-normal">REQ/SEC</th>
                  <th className="pb-3 border-b border-secondary font-normal">ERRORS</th>
                </tr>
              </thead>
              <tbody className="mono text-sm">
                <tr>
                  <td className="py-3 text-primary">YOLOv8 Vision</td>
                  <td className="py-3"><span className="nt-status-dot online" /></td>
                  <td className="py-3">12.4</td>
                  <td className="py-3 text-tertiary">0.01%</td>
                </tr>
                <tr>
                  <td className="py-3 text-primary">NLP Sentiment</td>
                  <td className="py-3"><span className="nt-status-dot online" /></td>
                  <td className="py-3">45.2</td>
                  <td className="py-3 text-tertiary">0.00%</td>
                </tr>
                <tr>
                  <td className="py-3 text-primary">LLM Reasoner</td>
                  <td className="py-3"><span className="nt-status-dot online" /></td>
                  <td className="py-3">2.1</td>
                  <td className="py-3 text-tertiary">0.05%</td>
                </tr>
              </tbody>
            </table>
          </div>

        </div>

        <div className="nt-panel" style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
          <div className="nt-panel-header">
            <div className="nt-panel-title"><Terminal size={16} /> Live Event Stream</div>
          </div>
          <div style={{ flex: 1, background: 'var(--bg-elevated)', borderRadius: 'var(--radius-sm)', padding: 'var(--space-3)', overflowY: 'auto', maxHeight: '400px' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', fontFamily: 'var(--font-mono)', fontSize: '11px' }}>
              {logs.map((log, i) => (
                <div key={i} style={{ display: 'flex', gap: 'var(--space-3)', opacity: 1 - (i * 0.05) }}>
                  <span style={{ color: 'var(--text-muted)' }}>{log.time}</span>
                  <span style={{ color: log.type === 'success' ? 'var(--color-bullish)' : 'var(--text-secondary)' }}>{log.msg}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
