import { Brain, ArrowDown, FileText, Activity, Image as ImageIcon, Zap } from 'lucide-react'

export default function AIReasoning() {
  return (
    <div className="nt-page">
      <div className="nt-page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
          <Brain size={22} style={{ color: 'var(--accent-primary)' }} />
          <div>
            <h1 className="nt-page-title">AI Reasoning Interface</h1>
            <p className="nt-page-subtitle">Inspect the step-by-step logic and evidence used by the LLM reasoning engine</p>
          </div>
        </div>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 'var(--space-4)', padding: 'var(--space-4)' }}>
        
        {/* Step 1: Input Context */}
        <div className="nt-panel" style={{ width: '100%', maxWidth: '800px', borderLeft: '4px solid var(--accent-primary)' }}>
          <div className="nt-panel-header">
            <div className="nt-panel-title"><FileText size={16} /> Input Context</div>
          </div>
          <p className="mono text-sm text-tertiary">
            Symbol: BTC/USDT<br/>
            Timeframe: 15m<br/>
            Market Regime: High Volatility<br/>
            Recent News: 14 articles processed in last hour
          </p>
        </div>

        <ArrowDown size={24} style={{ color: 'var(--border-active)' }} />

        {/* Step 2: Detected Signals */}
        <div className="nt-panel" style={{ width: '100%', maxWidth: '800px', borderLeft: '4px solid var(--color-warning)' }}>
          <div className="nt-panel-header">
            <div className="nt-panel-title"><Activity size={16} /> Technical Signals</div>
          </div>
          <div className="nt-evidence-list">
            <div className="nt-evidence-item bullish">
              <span>RSI (14) diverging positively at 32.4</span>
            </div>
            <div className="nt-evidence-item bearish">
              <span>MACD histogram showing decreasing bearish momentum, but still negative</span>
            </div>
          </div>
        </div>

        <ArrowDown size={24} style={{ color: 'var(--border-active)' }} />

        {/* Step 3: Visual Features */}
        <div className="nt-panel" style={{ width: '100%', maxWidth: '800px', borderLeft: '4px solid var(--color-info)' }}>
          <div className="nt-panel-header">
            <div className="nt-panel-title"><ImageIcon size={16} /> YOLOv8 Visual Features</div>
          </div>
          <div className="nt-evidence-list">
            <div className="nt-evidence-item bullish">
              <span>Detected: 'Double Bottom' pattern at support zone (Conf: 88%)</span>
            </div>
          </div>
        </div>

        <ArrowDown size={24} style={{ color: 'var(--border-active)' }} />

        {/* Step 4: Final Reasoning */}
        <div className="nt-panel" style={{ width: '100%', maxWidth: '800px', borderLeft: '4px solid var(--color-bullish)' }}>
          <div className="nt-panel-header">
            <div className="nt-panel-title"><Zap size={16} /> LLM Final Reasoning Synthesis</div>
            <span className="nt-badge nt-badge-bullish">BULLISH BIAS</span>
          </div>
          <p className="text-sm leading-relaxed text-secondary">
            Based on the provided context, the asset is exhibiting a clear Double Bottom pattern (88% confidence) exactly at a known structural support level. Although MACD is technically negative, the histogram shows waning bearish momentum alongside a positive RSI divergence. Combined with neutral-to-positive news sentiment over the last hour, the probability of a short-term reversal is high.
          </p>
        </div>

      </div>
    </div>
  )
}
