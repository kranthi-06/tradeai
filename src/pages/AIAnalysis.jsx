import { useState, useCallback, useMemo, useEffect } from 'react'
import {
  Brain, TrendingUp, TrendingDown, BarChart3, Newspaper,
  Shield, AlertTriangle, CheckCircle, Circle, Loader,
  ChevronDown, Zap, Eye
} from 'lucide-react'
import { useMarketStore, useSignalStore, useSentimentStore } from '../store'
import { fetchStockAnalysis, fetchStockNews, generateSignal } from '../services/api'

const ANALYSIS_STEPS = [
  { id: 'market', label: 'Market data & technical indicators' },
  { id: 'patterns', label: 'Chart pattern analysis' },
  { id: 'news', label: 'News sentiment analysis' },
  { id: 'synthesis', label: 'AI synthesis & reasoning' },
]

const ASSETS = [
  'RELIANCE.NS', 'TCS.NS', 'INFY.NS', 'HDFCBANK.NS',
  'ICICIBANK.NS', 'WIPRO.NS', 'SBIN.NS', 'BHARTIARTL.NS',
]

function StepIndicator({ step, currentStep }) {
  const status = step.id === currentStep ? 'active'
    : ANALYSIS_STEPS.indexOf(step) < ANALYSIS_STEPS.findIndex(s => s.id === currentStep) ? 'completed'
    : 'pending'

  return (
    <div className={`nt-loading-step ${status}`}>
      <span className="nt-loading-step-icon">
        {status === 'completed' && <CheckCircle size={14} />}
        {status === 'active' && <div className="nt-loading-spinner" />}
        {status === 'pending' && <Circle size={14} />}
      </span>
      <span>{step.label}</span>
    </div>
  )
}

function AnalysisSection({ title, icon: Icon, children, defaultOpen = true }) {
  const [open, setOpen] = useState(defaultOpen)
  return (
    <div className="nt-panel" style={{ marginBottom: 'var(--space-4)' }}>
      <button
        className="nt-panel-header"
        onClick={() => setOpen(!open)}
        style={{ cursor: 'pointer', width: '100%', background: 'none', border: 'none', textAlign: 'left', margin: 0 }}
      >
        <div className="nt-panel-title">
          {Icon && <Icon size={15} />}
          {title}
        </div>
        <ChevronDown size={14} style={{
          color: 'var(--text-muted)',
          transition: 'transform var(--duration-fast)',
          transform: open ? 'rotate(180deg)' : 'rotate(0deg)',
        }} />
      </button>
      {open && <div style={{ paddingTop: 'var(--space-2)' }}>{children}</div>}
    </div>
  )
}

export default function AIAnalysis() {
  const activeSymbol = useMarketStore((s) => s.activeSymbol)
  const setActiveSymbol = useMarketStore((s) => s.setActiveSymbol)
  const signal = useSignalStore((s) => s.currentSignal)
  const indicators = useSignalStore((s) => s.indicators)

  const [selectedAsset, setSelectedAsset] = useState(activeSymbol || 'RELIANCE.NS')
  const [analysis, setAnalysis] = useState(null)
  const [assetNews, setAssetNews] = useState([])
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [currentStep, setCurrentStep] = useState(null)

  const cleanSymbol = selectedAsset?.replace('.NS', '').replace('.BO', '') || ''

  const runAnalysis = useCallback(async () => {
    if (!selectedAsset || isAnalyzing) return
    setIsAnalyzing(true)
    setAnalysis(null)
    setAssetNews([])

    setActiveSymbol(selectedAsset)

    // Simulate step progression while fetching
    setCurrentStep('market')
    const [analysisResult, newsResult] = await Promise.allSettled([
      (async () => {
        const result = await fetchStockAnalysis(selectedAsset)
        setCurrentStep('patterns')
        return result
      })(),
      (async () => {
        await new Promise(r => setTimeout(r, 600))
        setCurrentStep('news')
        const result = await fetchStockNews(selectedAsset)
        return result
      })(),
    ])

    setCurrentStep('synthesis')
    await new Promise(r => setTimeout(r, 400))

    if (analysisResult.status === 'fulfilled' && analysisResult.value) {
      setAnalysis(analysisResult.value)
    }
    if (newsResult.status === 'fulfilled' && newsResult.value) {
      setAssetNews(newsResult.value.articles || newsResult.value.news || [])
    }

    // Also generate signal
    await generateSignal(selectedAsset)

    setCurrentStep(null)
    setIsAnalyzing(false)
  }, [selectedAsset, isAnalyzing, setActiveSymbol])

  // Build signal display
  const signalDisplay = useMemo(() => {
    const s = signal.signal?.toUpperCase() || ''
    if (s.includes('BUY') || s.includes('BULL')) return { label: 'BUY BIAS', class: 'buy-bias' }
    if (s.includes('SELL') || s.includes('BEAR')) return { label: 'SELL BIAS', class: 'sell-bias' }
    if (s.includes('HOLD') || s.includes('WATCH')) return { label: 'WATCH', class: 'watch' }
    return { label: 'NEUTRAL', class: 'neutral-signal' }
  }, [signal.signal])

  return (
    <div className="nt-page">
      {/* Page Header */}
      <div className="nt-page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
          <Brain size={22} style={{ color: 'var(--accent-primary)' }} />
          <div>
            <h1 className="nt-page-title">AI Analysis</h1>
            <p className="nt-page-subtitle">Multi-modal AI research analyst workspace</p>
          </div>
        </div>
      </div>

      {/* Asset selector + Run button */}
      <div style={{ display: 'flex', gap: 'var(--space-3)', marginBottom: 'var(--space-6)', alignItems: 'center', flexWrap: 'wrap' }}>
        <div className="nt-tabs-pills">
          {ASSETS.map((sym) => (
            <button
              key={sym}
              className={`nt-tab-pill ${selectedAsset === sym ? 'active' : ''}`}
              onClick={() => setSelectedAsset(sym)}
            >
              {sym.replace('.NS', '')}
            </button>
          ))}
        </div>
        <button
          className="nt-btn nt-btn-primary"
          onClick={runAnalysis}
          disabled={isAnalyzing}
        >
          {isAnalyzing ? <><div className="nt-loading-spinner" /> Analyzing...</> : <><Brain size={14} /> Run AI Analysis</>}
        </button>
      </div>

      {/* Analysis in progress */}
      {isAnalyzing && currentStep && (
        <div className="nt-panel" style={{ marginBottom: 'var(--space-6)' }}>
          <div className="nt-panel-title" style={{ marginBottom: 'var(--space-3)' }}>
            <Loader size={14} style={{ animation: 'spin 1s linear infinite' }} />
            Analyzing {cleanSymbol}...
          </div>
          <div className="nt-loading-progress">
            {ANALYSIS_STEPS.map((step) => (
              <StepIndicator key={step.id} step={step} currentStep={currentStep} />
            ))}
          </div>
        </div>
      )}

      {/* Results */}
      {!isAnalyzing && (signal.signal || analysis) && (
        <>
          {/* Final Research Signal */}
          <div className="nt-panel" style={{ marginBottom: 'var(--space-6)', textAlign: 'center', padding: 'var(--space-8)' }}>
            <div className="nt-panel-label" style={{ marginBottom: 'var(--space-4)' }}>RESEARCH SIGNAL</div>
            <div className={`nt-signal-badge ${signalDisplay.class}`} style={{ fontSize: 'var(--text-lg)', padding: 'var(--space-3) var(--space-8)' }}>
              {signalDisplay.label}
            </div>
            {signal.confidence != null && (
              <div style={{ marginTop: 'var(--space-4)' }}>
                <span className="mono" style={{ fontSize: 'var(--text-2xl)', fontWeight: 'var(--weight-bold)', color: 'var(--text-primary)' }}>
                  {Math.round(signal.confidence)}%
                </span>
                <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-tertiary)', marginTop: 'var(--space-1)' }}>
                  Model Confidence
                </div>
              </div>
            )}
          </div>

          {/* Market Overview */}
          <AnalysisSection title="Market Overview" icon={BarChart3}>
            <div className="nt-metrics-grid">
              <div className="nt-metric-card">
                <span className="nt-metric-label">Trend</span>
                <span className="nt-metric-value" style={{ fontSize: 'var(--text-md)' }}>{signal.trend || analysis?.trend || '—'}</span>
              </div>
              <div className="nt-metric-card">
                <span className="nt-metric-label">Market Regime</span>
                <span className="nt-metric-value" style={{ fontSize: 'var(--text-md)' }}>{signal.marketRegime || '—'}</span>
              </div>
              <div className="nt-metric-card">
                <span className="nt-metric-label">Volatility</span>
                <span className="nt-metric-value" style={{ fontSize: 'var(--text-md)' }}>
                  {signal.volatilityScore != null ? `${(signal.volatilityScore * 100).toFixed(0)}%` : '—'}
                </span>
              </div>
              <div className="nt-metric-card">
                <span className="nt-metric-label">Risk Level</span>
                <span className="nt-metric-value" style={{ fontSize: 'var(--text-md)' }}>{signal.riskLevel || signal.riskScore || '—'}</span>
              </div>
            </div>
          </AnalysisSection>

          {/* Technical Analysis */}
          <AnalysisSection title="Technical Analysis" icon={BarChart3}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 'var(--space-3)' }}>
              {indicators.rsi != null && (
                <div className="nt-score-bar">
                  <div className="nt-score-bar-label"><span>RSI (14)</span><span className="mono">{indicators.rsi.toFixed(1)}</span></div>
                  <div className="nt-score-bar-track">
                    <div className={`nt-score-bar-fill ${indicators.rsi > 70 ? 'bearish' : indicators.rsi < 30 ? 'bullish' : 'neutral'}`}
                      style={{ width: `${indicators.rsi}%` }} />
                  </div>
                </div>
              )}
              {indicators.momentum != null && (
                <div className="nt-score-bar">
                  <div className="nt-score-bar-label"><span>Momentum</span><span className="mono">{indicators.momentum.toFixed(2)}</span></div>
                  <div className="nt-score-bar-track">
                    <div className={`nt-score-bar-fill ${indicators.momentum > 0 ? 'bullish' : 'bearish'}`}
                      style={{ width: `${Math.min(100, Math.abs(indicators.momentum) * 50 + 50)}%` }} />
                  </div>
                </div>
              )}
            </div>

            {(signal.support?.length > 0 || signal.resistance?.length > 0) && (
              <div style={{ marginTop: 'var(--space-4)', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-3)' }}>
                {signal.support?.length > 0 && (
                  <div>
                    <span className="nt-data-label" style={{ color: 'var(--color-bullish)' }}>Support Levels</span>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-1)', marginTop: 'var(--space-1)' }}>
                      {signal.support.map((s, i) => (
                        <span key={i} className="nt-badge nt-badge-bullish mono">{typeof s === 'number' ? s.toFixed(2) : s}</span>
                      ))}
                    </div>
                  </div>
                )}
                {signal.resistance?.length > 0 && (
                  <div>
                    <span className="nt-data-label" style={{ color: 'var(--color-bearish)' }}>Resistance Levels</span>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-1)', marginTop: 'var(--space-1)' }}>
                      {signal.resistance.map((r, i) => (
                        <span key={i} className="nt-badge nt-badge-bearish mono">{typeof r === 'number' ? r.toFixed(2) : r}</span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}
          </AnalysisSection>

          {/* Pattern Analysis */}
          {signal.candlePatterns?.length > 0 && (
            <AnalysisSection title="Pattern Analysis" icon={Eye} defaultOpen={false}>
              <div className="nt-evidence-list">
                {signal.candlePatterns.map((pattern, i) => (
                  <div key={i} className="nt-evidence-item neutral">
                    <Eye size={12} className="nt-evidence-icon" />
                    <span>{typeof pattern === 'string' ? pattern : pattern.name || JSON.stringify(pattern)}</span>
                  </div>
                ))}
              </div>
            </AnalysisSection>
          )}

          {/* News Analysis */}
          <AnalysisSection title="News Sentiment Analysis" icon={Newspaper}>
            {assetNews.length > 0 ? (
              <table>
                <thead>
                  <tr>
                    <th>Headline</th>
                    <th>Sentiment</th>
                    <th>Confidence</th>
                  </tr>
                </thead>
                <tbody>
                  {assetNews.slice(0, 5).map((article, i) => (
                    <tr key={i}>
                      <td style={{ maxWidth: '400px' }} className="truncate">{article.title}</td>
                      <td>
                        <span className={`nt-badge ${
                          article.sentiment === 'positive' ? 'nt-badge-bullish' :
                          article.sentiment === 'negative' ? 'nt-badge-bearish' :
                          'nt-badge-neutral'
                        }`}>{article.sentiment || 'neutral'}</span>
                      </td>
                      <td className="mono">{article.sentiment_score != null ? `${(article.sentiment_score * 100).toFixed(0)}%` : '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-tertiary)' }}>
                No asset-specific news available. Run analysis to fetch latest news for {cleanSymbol}.
              </p>
            )}
          </AnalysisSection>

          {/* AI Reasoning */}
          <AnalysisSection title="AI Reasoning" icon={Brain}>
            {signal.aiExplanation ? (
              <div style={{ fontSize: 'var(--text-sm)', lineHeight: 'var(--leading-relaxed)', color: 'var(--text-secondary)' }}>
                {signal.aiExplanation}
              </div>
            ) : (
              <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-tertiary)' }}>
                AI reasoning will appear here after running analysis. The system combines technical indicators, chart patterns, and news sentiment to produce an evidence-based explanation.
              </p>
            )}

            {signal.reasons?.length > 0 && (
              <div className="nt-evidence-list" style={{ marginTop: 'var(--space-3)' }}>
                {signal.reasons.map((reason, i) => (
                  <div key={i} className="nt-evidence-item neutral">
                    <span className="nt-evidence-icon">•</span>
                    <span>{reason}</span>
                  </div>
                ))}
              </div>
            )}
          </AnalysisSection>

          {/* Disclaimer */}
          <div className="nt-disclaimer">
            This analysis is generated by AI models and should be used for research purposes only. It does not constitute financial advice. Model confidence reflects statistical certainty, not prediction accuracy.
          </div>
        </>
      )}

      {/* Initial state */}
      {!isAnalyzing && !signal.signal && !analysis && (
        <div className="nt-empty-state" style={{ padding: 'var(--space-16)' }}>
          <Brain size={40} className="nt-empty-state-icon" />
          <span className="nt-empty-state-title">Select an asset and run AI analysis</span>
          <span className="nt-empty-state-text">
            The AI engine will analyze technical indicators, chart patterns, news sentiment, and market conditions to produce evidence-based research insights.
          </span>
        </div>
      )}
    </div>
  )
}
