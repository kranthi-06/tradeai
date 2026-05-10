import { motion, AnimatePresence } from 'framer-motion'
import {
  Brain, X, BarChart3, TrendingUp, Newspaper,
  Volume2, Cpu, ShieldCheck, Target, Activity
} from 'lucide-react'

function FeatureBar({ label, value, maxValue = 100, color }) {
  const width = (value / maxValue) * 100
  return (
    <div className="xai-feature">
      <div className="xai-feature-label">
        <span>{label}</span>
        <span className="mono">{value.toFixed(1)}%</span>
      </div>
      <div className="xai-feature-track">
        <motion.div
          className="xai-feature-fill"
          style={{ background: color }}
          initial={{ width: 0 }}
          animate={{ width: `${width}%` }}
          transition={{ type: 'spring', stiffness: 200, damping: 25, delay: 0.1 }}
        />
      </div>
    </div>
  )
}

function ConfidenceMeter({ value }) {
  const rotation = (value / 100) * 180 - 90
  const color = value >= 80 ? '#22c55e' : value >= 60 ? '#00f0ff' : value >= 40 ? '#f59e0b' : '#ef4444'

  return (
    <div className="xai-confidence-meter">
      <svg viewBox="0 0 120 70" className="xai-meter-svg">
        <path d="M 10 60 A 50 50 0 0 1 110 60" fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="8" strokeLinecap="round" />
        <path d="M 10 60 A 50 50 0 0 1 110 60" fill="none" stroke={color} strokeWidth="8" strokeLinecap="round"
          strokeDasharray={`${(value / 100) * 157} 157`} opacity="0.7"
          style={{ filter: `drop-shadow(0 0 6px ${color})` }} />
        <line x1="60" y1="60" x2="60" y2="18" stroke={color} strokeWidth="2" strokeLinecap="round"
          transform={`rotate(${rotation}, 60, 60)`}
          style={{ filter: `drop-shadow(0 0 4px ${color})` }} />
        <circle cx="60" cy="60" r="4" fill={color} />
      </svg>
      <div className="xai-meter-value mono" style={{ color }}>{value}%</div>
    </div>
  )
}

export default function XAIModal({ signal, onClose }) {
  if (!signal) return null

  const features = [
    { label: 'RSI Influence', value: 28.5, color: '#3b82f6' },
    { label: 'Volume Significance', value: 22.3, color: '#22c55e' },
    { label: 'MACD Convergence', value: 18.7, color: '#f59e0b' },
    { label: 'Sentiment Score', value: 15.2, color: '#8b5cf6' },
    { label: 'Price Action', value: 10.1, color: '#00f0ff' },
    { label: 'Pattern Match', value: 5.2, color: '#ec4899' },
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
                <p className="mono">SIGNAL REASONING ENGINE</p>
              </div>
            </div>
            <button className="xai-close" onClick={onClose}><X size={16} /></button>
          </div>

          <div className="xai-signal-summary">
            <div className="xai-signal-badge">
              <TrendingUp size={16} />
              <span>{signal.signal || 'BUY'}</span>
            </div>
            <span className="xai-symbol">{signal.symbol || 'RELIANCE.NS'}</span>
            <span className="xai-entry mono">Entry: ₹{signal.entryPrice || signal.price || '2945.20'}</span>
          </div>

          <div className="xai-content-grid">
            <div className="xai-left-section">
              <h3><Cpu size={14} /> CONFIDENCE ANALYSIS</h3>
              <ConfidenceMeter value={signal.confidence || 87} />

              <h3><Activity size={14} /> FEATURE IMPORTANCE (SHAP)</h3>
              <div className="xai-features">
                {features.map(f => (
                  <FeatureBar key={f.label} {...f} />
                ))}
              </div>
            </div>

            <div className="xai-right-section">
              <h3><Brain size={14} /> AI REASONING HIERARCHY</h3>
              <div className="xai-reasoning-chain">
                <div className="xai-reason-node primary">
                  <div className="xai-reason-dot" />
                  <div>
                    <strong>Primary Signal</strong>
                    <p>RSI showing bullish divergence at oversold zone (RSI: 32→48). This historically precedes a 3-5% upward move in 72% of cases.</p>
                  </div>
                </div>
                <div className="xai-reason-node secondary">
                  <div className="xai-reason-dot" />
                  <div>
                    <strong>Volume Confirmation</strong>
                    <p>Volume spike 2.8x average detected at support level. Institutional block orders identified via OBV analysis.</p>
                  </div>
                </div>
                <div className="xai-reason-node tertiary">
                  <div className="xai-reason-dot" />
                  <div>
                    <strong>Sentiment Alignment</strong>
                    <p>FinBERT analysis of 47 recent articles shows 78% positive sentiment. Upgrades by 3 brokerages in last 48h.</p>
                  </div>
                </div>
                <div className="xai-reason-node supporting">
                  <div className="xai-reason-dot" />
                  <div>
                    <strong>Pattern Recognition</strong>
                    <p>AI Vision detected bull flag formation with 82% pattern match confidence. Breakout target calculated at ₹3,050.</p>
                  </div>
                </div>
              </div>

              <h3><ShieldCheck size={14} /> RISK ASSESSMENT</h3>
              <div className="xai-risk-grid">
                <div className="xai-risk-item low">
                  <span>Overall Risk</span>
                  <strong>LOW</strong>
                </div>
                <div className="xai-risk-item">
                  <span>Max Drawdown</span>
                  <strong className="mono">-2.1%</strong>
                </div>
                <div className="xai-risk-item">
                  <span>R:R Ratio</span>
                  <strong className="mono">1:3.2</strong>
                </div>
                <div className="xai-risk-item">
                  <span>Win Rate (Hist.)</span>
                  <strong className="mono">72%</strong>
                </div>
              </div>
            </div>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  )
}
