import { useState, useMemo, useEffect, useCallback } from 'react'
import { Radio, Brain, BarChart3, Newspaper, AlertTriangle, TrendingUp, Zap } from 'lucide-react'
import { useMarketStore, useSignalStore } from '../store'
import { generateSignal } from '../services/api'

const ASSETS = [
  'RELIANCE.NS', 'TCS.NS', 'INFY.NS', 'HDFCBANK.NS',
  'ICICIBANK.NS', 'WIPRO.NS', 'SBIN.NS', 'BHARTIARTL.NS',
]

function ScoreRow({ label, score, icon: Icon }) {
  const absScore = Math.abs(score || 0)
  const isPositive = (score || 0) > 0
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)', padding: 'var(--space-3) 0', borderBottom: '1px solid var(--border-secondary)' }}>
      {Icon && <Icon size={14} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />}
      <span style={{ flex: 1, fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>{label}</span>
      <span className="mono font-semibold" style={{ color: isPositive ? 'var(--color-bullish)' : score < 0 ? 'var(--color-bearish)' : 'var(--text-secondary)', width: '50px', textAlign: 'right' }}>
        {score != null ? `${isPositive ? '+' : ''}${score.toFixed(2)}` : '—'}
      </span>
      <div style={{ width: '120px', flexShrink: 0 }}>
        <div className="nt-score-bar-track">
          <div
            className={`nt-score-bar-fill ${isPositive ? 'bullish' : score < 0 ? 'bearish' : 'neutral'}`}
            style={{ width: `${Math.min(100, absScore * 100)}%` }}
          />
        </div>
      </div>
    </div>
  )
}

export default function SignalLab() {
  const activeSymbol = useMarketStore((s) => s.activeSymbol)
  const setActiveSymbol = useMarketStore((s) => s.setActiveSymbol)
  const signal = useSignalStore((s) => s.currentSignal)
  const indicators = useSignalStore((s) => s.indicators)
  const [selectedAsset, setSelectedAsset] = useState(activeSymbol || 'RELIANCE.NS')
  const [isGenerating, setIsGenerating] = useState(false)

  const cleanSymbol = selectedAsset?.replace('.NS', '') || ''

  const handleGenerate = useCallback(async () => {
    setIsGenerating(true)
    setActiveSymbol(selectedAsset)
    await generateSignal(selectedAsset)
    setIsGenerating(false)
  }, [selectedAsset, setActiveSymbol])

  // Compute component scores from available data
  const scores = useMemo(() => {
    const techScore = indicators.overallScore != null ? (indicators.overallScore - 0.5) * 2 : null
    const momentum = indicators.momentum != null ? Math.max(-1, Math.min(1, indicators.momentum / 100)) : null
    const volatilityRisk = signal.volatilityScore != null ? -(signal.volatilityScore) : null
    const confidence = signal.confidence != null ? signal.confidence / 100 : null

    const scores = [
      { label: 'Technical Score', score: techScore, icon: BarChart3 },
      { label: 'Momentum Score', score: momentum, icon: TrendingUp },
      { label: 'Volatility Risk', score: volatilityRisk, icon: AlertTriangle },
    ]

    const validScores = scores.filter((s) => s.score != null)
    const overallScore = validScores.length > 0
      ? validScores.reduce((sum, s) => sum + s.score, 0) / validScores.length
      : null

    return { components: scores, overall: overallScore, confidence }
  }, [indicators, signal])

  const signalDisplay = useMemo(() => {
    const s = signal.signal?.toUpperCase() || ''
    if (s.includes('BUY') || s.includes('BULL')) return { label: 'BULLISH', class: 'buy-bias' }
    if (s.includes('SELL') || s.includes('BEAR')) return { label: 'BEARISH', class: 'sell-bias' }
    if (s.includes('HOLD') || s.includes('WATCH')) return { label: 'WATCH', class: 'watch' }
    return { label: 'NEUTRAL', class: 'neutral-signal' }
  }, [signal.signal])

  return (
    <div className="nt-page">
      <div className="nt-page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
          <Radio size={22} style={{ color: 'var(--accent-primary)' }} />
          <div>
            <h1 className="nt-page-title">Signal Lab</h1>
            <p className="nt-page-subtitle">Understand how research signals are constructed from evidence</p>
          </div>
        </div>
      </div>

      {/* Asset selector */}
      <div style={{ display: 'flex', gap: 'var(--space-3)', marginBottom: 'var(--space-6)', alignItems: 'center', flexWrap: 'wrap' }}>
        <div className="nt-tabs-pills">
          {ASSETS.map((sym) => (
            <button key={sym} className={`nt-tab-pill ${selectedAsset === sym ? 'active' : ''}`} onClick={() => setSelectedAsset(sym)}>
              {sym.replace('.NS', '')}
            </button>
          ))}
        </div>
        <button className="nt-btn nt-btn-primary" onClick={handleGenerate} disabled={isGenerating}>
          {isGenerating ? <><div className="nt-loading-spinner" /> Generating...</> : <><Zap size={14} /> Generate Signal</>}
        </button>
      </div>

      <div className="nt-split nt-split-2-1">
        {/* Signal construction */}
        <div>
          <div className="nt-panel" style={{ marginBottom: 'var(--space-4)' }}>
            <div className="nt-panel-header">
              <div>
                <span className="nt-panel-label">ASSET</span>
                <div className="mono font-bold" style={{ fontSize: 'var(--text-2xl)', color: 'var(--text-primary)', marginTop: 'var(--space-1)' }}>
                  {cleanSymbol}
                </div>
              </div>
              {signal.signal && (
                <div style={{ textAlign: 'right' }}>
                  <div className={`nt-signal-badge ${signalDisplay.class}`}>
                    {signalDisplay.label}
                  </div>
                </div>
              )}
            </div>

            <hr className="nt-divider" />

            {/* Score breakdown */}
            <div style={{ marginBottom: 'var(--space-4)' }}>
              <div className="nt-panel-label" style={{ marginBottom: 'var(--space-2)' }}>SCORE BREAKDOWN</div>
              {scores.components.map((comp) => (
                <ScoreRow key={comp.label} {...comp} />
              ))}
            </div>

            {/* Overall */}
            <div style={{ background: 'var(--bg-secondary)', borderRadius: 'var(--radius-md)', padding: 'var(--space-4)', marginTop: 'var(--space-3)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-2)' }}>
                <span className="font-semibold" style={{ fontSize: 'var(--text-md)' }}>Overall Research Score</span>
                <span className="mono font-bold" style={{
                  fontSize: 'var(--text-xl)',
                  color: scores.overall != null ? (scores.overall > 0 ? 'var(--color-bullish)' : scores.overall < 0 ? 'var(--color-bearish)' : 'var(--text-primary)') : 'var(--text-muted)',
                }}>
                  {scores.overall != null ? `${scores.overall > 0 ? '+' : ''}${scores.overall.toFixed(2)}` : '—'}
                </span>
              </div>
              <div className="nt-score-bar-track" style={{ height: '6px' }}>
                <div
                  className={`nt-score-bar-fill ${scores.overall > 0 ? 'bullish' : scores.overall < 0 ? 'bearish' : 'neutral'}`}
                  style={{ width: `${scores.overall != null ? Math.min(100, Math.abs(scores.overall) * 100) : 0}%`, height: '6px' }}
                />
              </div>
            </div>

            {/* Confidence */}
            {scores.confidence != null && (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 'var(--space-3)', padding: 'var(--space-2) 0' }}>
                <span style={{ fontSize: 'var(--text-sm)', color: 'var(--text-tertiary)' }}>Model Confidence</span>
                <span className="mono font-bold" style={{ fontSize: 'var(--text-lg)', color: 'var(--text-primary)' }}>
                  {(scores.confidence * 100).toFixed(0)}%
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Evidence panel */}
        <div>
          <div className="nt-panel">
            <div className="nt-panel-title" style={{ marginBottom: 'var(--space-3)' }}>
              <Brain size={15} />
              Evidence
            </div>

            {signal.reasons?.length > 0 ? (
              <div className="nt-evidence-list">
                {signal.reasons.map((reason, i) => (
                  <div key={i} className="nt-evidence-item neutral">
                    <span className="nt-evidence-icon">•</span>
                    <span>{reason}</span>
                  </div>
                ))}
              </div>
            ) : (
              <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-tertiary)' }}>
                Generate a signal to see the contributing factors and evidence that construct the research signal.
              </p>
            )}

            {signal.aiExplanation && (
              <div style={{ marginTop: 'var(--space-4)', padding: 'var(--space-3)', background: 'var(--bg-secondary)', borderRadius: 'var(--radius-sm)' }}>
                <div className="nt-panel-label" style={{ marginBottom: 'var(--space-2)' }}>AI REASONING</div>
                <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', lineHeight: 'var(--leading-relaxed)' }}>
                  {signal.aiExplanation}
                </p>
              </div>
            )}
          </div>

          <div className="nt-disclaimer" style={{ marginTop: 'var(--space-4)' }}>
            Signal scores are derived from quantitative analysis and should not be treated as trading recommendations.
          </div>
        </div>
      </div>
    </div>
  )
}
