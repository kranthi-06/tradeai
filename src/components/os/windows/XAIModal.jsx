import { motion, AnimatePresence } from 'framer-motion'
import {
  Brain, X, TrendingUp, Cpu, ShieldCheck, Activity
} from 'lucide-react'

function isNumber(value) {
  return typeof value === 'number' && Number.isFinite(value)
}

function FeatureBar({ label, value, color }) {
  const safeValue = Math.max(0, Math.min(100, isNumber(value) ? value : 0))
  return (
    <div className="xai-feature">
      <div className="xai-feature-label">
        <span>{label}</span>
        <span className="mono">{safeValue.toFixed(1)}%</span>
      </div>
      <div className="xai-feature-track">
        <motion.div
          className="xai-feature-fill"
          style={{ background: color }}
          initial={{ width: 0 }}
          animate={{ width: `${safeValue}%` }}
          transition={{ type: 'spring', stiffness: 200, damping: 25, delay: 0.1 }}
        />
      </div>
    </div>
  )
}

function ConfidenceMeter({ value }) {
  const safeValue = Math.max(0, Math.min(100, isNumber(value) ? value : 0))
  const rotation = (safeValue / 100) * 180 - 90
  const color = safeValue >= 80 ? '#22c55e' : safeValue >= 60 ? '#00f0ff' : safeValue >= 40 ? '#f59e0b' : '#ef4444'

  return (
    <div className="xai-confidence-meter">
      <svg viewBox="0 0 120 70" className="xai-meter-svg">
        <path d="M 10 60 A 50 50 0 0 1 110 60" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="8" strokeLinecap="round" />
        <path d="M 10 60 A 50 50 0 0 1 110 60" fill="none" stroke={color} strokeWidth="8" strokeLinecap="round"
          strokeDasharray={`${(safeValue / 100) * 157} 157`} opacity="0.7"
          style={{ filter: `drop-shadow(0 0 6px ${color})` }} />
        <line x1="60" y1="60" x2="60" y2="18" stroke={color} strokeWidth="2" strokeLinecap="round"
          transform={`rotate(${rotation}, 60, 60)`}
          style={{ filter: `drop-shadow(0 0 4px ${color})` }} />
        <circle cx="60" cy="60" r="4" fill={color} />
      </svg>
      <div className="xai-meter-value mono" style={{ color }}>{Math.round(safeValue)}%</div>
    </div>
  )
}

export default function XAIModal({ signal, onClose }) {
  if (!signal) return null

  const symbol = signal.detectedSymbol || signal.symbol || 'ACTIVE SCREEN'
  const reasons = signal.reasons?.length ? signal.reasons : ['No live reasoning has been published for this frame yet.']
  const features = [
    { label: 'Vision Confidence', value: signal.confidence, color: '#3b82f6' },
    { label: 'Momentum', value: signal.momentumStrength || signal.trendStrength, color: '#22c55e' },
    { label: 'Buy Score', value: signal.buyScore, color: '#00f0ff' },
    { label: 'Sell Score', value: signal.sellScore, color: '#f59e0b' },
    { label: 'Chart Region', value: signal.chartAreaConfidence ? signal.chartAreaConfidence * 100 : null, color: '#8b5cf6' },
  ]

  return (
    <AnimatePresence>
      <motion.div
        className="xai-overlay"
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        onClick={onClose}
      >
        <motion.div
          className="xai-modal"
          initial={{ opacity: 0, scale: 0.92, y: 40 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.92, y: 40 }}
          transition={{ type: 'spring', stiffness: 300, damping: 25 }}
          onClick={e => e.stopPropagation()}
        >
          <div className="xai-modal-header">
            <div className="xai-header-left">
              <Brain size={20} className="text-neon-cyan" />
              <div>
                <h2>EXPLAINABLE AI</h2>
                <p className="mono">LIVE SCREEN REASONING</p>
              </div>
            </div>
            <button className="xai-close" onClick={onClose}><X size={16} /></button>
          </div>

          <div className="xai-signal-summary">
            <div className="xai-signal-badge">
              <TrendingUp size={16} />
              <span>{signal.signal || 'PENDING'}</span>
            </div>
            <span className="xai-symbol">{symbol}</span>
            <span className="xai-entry mono">Entry: {signal.entryPrice || signal.price || 'Pending'}</span>
          </div>

          <div className="xai-content-grid">
            <div className="xai-left-section">
              <h3><Cpu size={14} /> CONFIDENCE ANALYSIS</h3>
              <ConfidenceMeter value={signal.confidence} />

              <h3><Activity size={14} /> LIVE FEATURE IMPORTANCE</h3>
              <div className="xai-features">
                {features.map(f => (
                  <FeatureBar key={f.label} {...f} />
                ))}
              </div>
            </div>

            <div className="xai-right-section">
              <h3><Brain size={14} /> AI REASONING HIERARCHY</h3>
              <div className="xai-reasoning-chain">
                {reasons.map((reason, index) => (
                  <div key={reason} className={`xai-reason-node ${index === 0 ? 'primary' : 'secondary'}`}>
                    <div className="xai-reason-dot" />
                    <div>
                      <strong>{index === 0 ? 'Primary Signal' : `Evidence ${index + 1}`}</strong>
                      <p>{reason}</p>
                    </div>
                  </div>
                ))}
              </div>

              <h3><ShieldCheck size={14} /> RISK ASSESSMENT</h3>
              <div className="xai-risk-grid">
                <div className={`xai-risk-item ${String(signal.riskLevel || '').toLowerCase()}`}>
                  <span>Overall Risk</span>
                  <strong>{signal.riskLevel || 'PENDING'}</strong>
                </div>
                <div className="xai-risk-item">
                  <span>Stop Loss</span>
                  <strong className="mono">{signal.stopLoss || 'Pending'}</strong>
                </div>
                <div className="xai-risk-item">
                  <span>Take Profit</span>
                  <strong className="mono">{signal.takeProfit || 'Pending'}</strong>
                </div>
                <div className="xai-risk-item">
                  <span>Timeframe</span>
                  <strong className="mono">{signal.detectedTimeframe || 'Live'}</strong>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  )
}
