import { useEffect, useState } from 'react'
import { Activity, CheckCircle2, Clock3, RefreshCw, Wifi, XCircle } from 'lucide-react'
import { apiRequest, getWsUrl } from '../services/api'

function StatusPill({ ok, label }) {
  return (
    <div className={`rounded-md px-2 py-1 text-xs font-semibold ${ok ? 'bg-neon-green/15 text-neon-green' : 'bg-neon-red/15 text-neon-red'}`}>
      {label}
    </div>
  )
}

export default function SystemDiagnosticsPanel() {
  const [loading, setLoading] = useState(false)
  const [lastRunAt, setLastRunAt] = useState(null)
  const [results, setResults] = useState({
    startup: null,
    realtime: null,
    ws: null,
  })

  async function runDiagnostics() {
    setLoading(true)
    const started = performance.now()
    try {
      const [startup, realtime] = await Promise.all([
        apiRequest('/validate/startup'),
        apiRequest('/validate/realtime'),
      ])

      const wsResult = await runWsProbe()
      setResults({
        startup,
        realtime,
        ws: wsResult,
      })
      setLastRunAt(new Date().toISOString())
    } finally {
      const elapsed = performance.now() - started
      console.info(`Diagnostics completed in ${elapsed.toFixed(1)}ms`)
      setLoading(false)
    }
  }

  useEffect(() => {
    runDiagnostics()
    const timer = window.setInterval(runDiagnostics, 45000)
    return () => window.clearInterval(timer)
  }, [])

  async function runWsProbe() {
    const started = performance.now()
    return await new Promise((resolve) => {
      const ws = new WebSocket(getWsUrl('signals'))
      let settled = false
      const timeout = window.setTimeout(() => {
        if (settled) return
        settled = true
        ws.close()
        resolve({ ok: false, elapsed_ms: Math.round(performance.now() - started), error: 'WebSocket timeout' })
      }, 5000)

      ws.onopen = () => {
        ws.send(JSON.stringify({ type: 'subscribe', channel: 'signals' }))
      }

      ws.onmessage = (event) => {
        if (settled) return
        try {
          const payload = JSON.parse(event.data)
          if (payload?.type === 'subscribed') {
            settled = true
            window.clearTimeout(timeout)
            ws.close()
            resolve({ ok: true, elapsed_ms: Math.round(performance.now() - started) })
          }
        } catch {
          // no-op
        }
      }

      ws.onerror = () => {
        if (settled) return
        settled = true
        window.clearTimeout(timeout)
        resolve({ ok: false, elapsed_ms: Math.round(performance.now() - started), error: 'WebSocket error' })
      }

      ws.onclose = () => {
        if (!settled) {
          settled = true
          window.clearTimeout(timeout)
          resolve({ ok: false, elapsed_ms: Math.round(performance.now() - started), error: 'WebSocket closed before subscribe ack' })
        }
      }
    })
  }

  const startupOk = Boolean(results.startup?.ok)
  const realtimeOk = Boolean(results.realtime?.ok)
  const wsOk = Boolean(results.ws?.ok)
  const gateOk = startupOk && realtimeOk && wsOk

  return (
    <div className="card p-4 space-y-4">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Activity size={14} className="text-neon-cyan" />
          <h3 className="text-sm font-semibold text-text-secondary">Runtime Diagnostics</h3>
        </div>
        <button className="btn-ghost text-xs flex items-center gap-1" onClick={runDiagnostics} disabled={loading}>
          <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
          Recheck
        </button>
      </div>

      <div className="flex items-center gap-2">
        <StatusPill ok={gateOk} label={gateOk ? 'DEPLOYMENT GATE: PASS' : 'DEPLOYMENT GATE: FAIL'} />
        {lastRunAt && (
          <div className="text-[10px] text-text-muted mono flex items-center gap-1">
            <Clock3 size={10} />
            {new Date(lastRunAt).toLocaleTimeString('en-IN')}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <ProbeCard
          title="Startup Validation"
          ok={startupOk}
          latency={results.startup?.elapsed_ms}
          detail={startupOk ? 'Env + Mongo + Redis + FinBERT + Vision runtime' : 'Check /validate/startup response'}
        />
        <ProbeCard
          title="Realtime Validation"
          ok={realtimeOk}
          latency={results.realtime?.elapsed_ms}
          detail={realtimeOk ? 'Redis pub/sub loopback OK' : 'Realtime loopback failed'}
        />
        <ProbeCard
          title="WebSocket Probe"
          ok={wsOk}
          latency={results.ws?.elapsed_ms}
          detail={wsOk ? 'Handshake + subscribe ACK OK' : results.ws?.error || 'Subscription failed'}
          icon={Wifi}
        />
      </div>
    </div>
  )
}

function ProbeCard({ title, ok, latency, detail, icon: Icon = Activity }) {
  return (
    <div className="rounded-lg border border-white/8 bg-white/[0.03] p-3">
      <div className="flex items-center justify-between mb-2">
        <div className="flex items-center gap-2">
          <Icon size={13} className="text-neon-cyan" />
          <p className="text-xs font-semibold text-text-primary">{title}</p>
        </div>
        {ok ? <CheckCircle2 size={14} className="text-neon-green" /> : <XCircle size={14} className="text-neon-red" />}
      </div>
      <p className="text-[11px] text-text-muted">{detail}</p>
      <p className="text-[11px] mono mt-2 text-text-secondary">{latency != null ? `${latency} ms` : '—'}</p>
    </div>
  )
}
