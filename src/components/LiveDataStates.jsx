import { motion } from 'framer-motion'
import { Activity, Loader2, WifiOff } from 'lucide-react'

export function cleanSymbol(symbol = '') {
  return String(symbol).replace('.NS', '').replace('.BO', '')
}

export function isNumber(value) {
  return typeof value === 'number' && Number.isFinite(value)
}

export function formatPrice(value) {
  if (!isNumber(value) || value <= 0) return null
  return `INR ${value.toLocaleString('en-IN', { maximumFractionDigits: 2 })}`
}

export function formatPercent(value) {
  if (!isNumber(value)) return null
  return `${value >= 0 ? '+' : ''}${value.toFixed(2)}%`
}

export function formatCompactTime(value) {
  if (!value) return null
  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return null
  return date.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false })
}

export function signalTone(signal) {
  const normalized = String(signal || '').toUpperCase()
  if (normalized.includes('BUY') || normalized === 'POSITIVE' || normalized === 'BULLISH') {
    return { text: 'text-neon-green', bg: 'bg-neon-green/10', border: 'border-neon-green/25', hex: '#10b981' }
  }
  if (normalized.includes('SELL') || normalized === 'NEGATIVE' || normalized === 'BEARISH') {
    return { text: 'text-neon-red', bg: 'bg-neon-red/10', border: 'border-neon-red/25', hex: '#ef4444' }
  }
  return { text: 'text-neon-cyan', bg: 'bg-neon-cyan/10', border: 'border-neon-cyan/25', hex: '#00f0ff' }
}

export function movementTone(value) {
  if (!isNumber(value)) return signalTone('neutral')
  return value >= 0 ? signalTone('buy') : signalTone('sell')
}

export function buildOpportunityReasons(stock) {
  const reasons = []

  if (stock.recommendation) reasons.push(`Recommendation: ${stock.recommendation}`)
  if (stock.trend) reasons.push(`Trend: ${stock.trend}`)
  if (stock.momentum) reasons.push(`Momentum: ${stock.momentum}`)
  if (stock.risk) reasons.push(`Risk: ${stock.risk}`)
  if (isNumber(stock.change_percent)) reasons.push(`Live move: ${formatPercent(stock.change_percent)}`)
  if (stock.breakoutPotential) reasons.push('Breakout potential detected')
  if (isNumber(stock.indicators?.volume_ratio)) reasons.push(`Volume ratio: ${stock.indicators.volume_ratio.toFixed(2)}x`)
  if (isNumber(stock.rsi)) reasons.push(`RSI: ${stock.rsi.toFixed(1)}`)

  return reasons
}

export function PanelHeader({ icon: Icon = Activity, title, eyebrow, action }) {
  return (
    <div className="panel-header">
      <div className="min-w-0">
        {eyebrow && <p className="panel-eyebrow">{eyebrow}</p>}
        <h3 className="panel-title">
          <Icon size={15} className="text-neon-cyan" />
          <span>{title}</span>
        </h3>
      </div>
      {action}
    </div>
  )
}

export function LiveBadge({ connected, loading, label }) {
  if (loading) {
    return (
      <span className="live-badge text-neon-cyan border-neon-cyan/25 bg-neon-cyan/10">
        <Loader2 size={11} className="animate-spin" />
        Syncing
      </span>
    )
  }

  return (
    <span className={`live-badge ${connected ? 'text-neon-green border-neon-green/25 bg-neon-green/10' : 'text-text-muted border-white/10 bg-white/[0.03]'}`}>
      {connected ? <span className="status-dot bg-neon-green" /> : <WifiOff size={11} />}
      {label || (connected ? 'Live' : 'Waiting')}
    </span>
  )
}

export function EmptyState({ icon: Icon = Activity, title, detail, loading = false }) {
  return (
    <motion.div
      className="empty-state"
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25 }}
    >
      <div className="empty-state-icon">
        {loading ? <Loader2 size={18} className="animate-spin text-neon-cyan" /> : <Icon size={18} className="text-neon-cyan" />}
      </div>
      <p className="text-sm font-semibold text-text-primary">{title}</p>
      {detail && <p className="mt-1 max-w-sm text-xs leading-relaxed text-text-muted">{detail}</p>}
    </motion.div>
  )
}
