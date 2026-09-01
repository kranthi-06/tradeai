import { Cpu, Activity, Zap, Eye, MessageSquare, BrainCircuit, ShieldAlert } from 'lucide-react'
import { useUIStore } from '../store'

export default function ModelInsights() {
  const backendConnected = useUIStore((s) => s.backendConnected)

  return (
    <div className="nt-page">
      <div className="nt-page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
          <Cpu size={22} style={{ color: 'var(--accent-primary)' }} />
          <div>
            <h1 className="nt-page-title">Model Observability</h1>
            <p className="nt-page-subtitle">Real-time metrics and inference statistics for active AI models</p>
          </div>
        </div>
      </div>

      {!backendConnected && (
        <div className="nt-disclaimer mb-6" style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)' }}>
          <ShieldAlert size={16} className="text-bearish" />
          <span>Models are currently running in simulated/offline mode. Connect to backend for live inference telemetry.</span>
        </div>
      )}

      <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-6)' }}>
        
        {/* YOLOv8 Model */}
        <div className="nt-panel" style={{ borderLeft: '3px solid var(--accent-primary)' }}>
          <div className="nt-panel-header">
            <div className="nt-panel-title">
              <Eye size={18} style={{ color: 'var(--accent-primary)' }} />
              YOLOv8 Chart Detector
            </div>
            <span className="nt-badge nt-badge-info">v8-fin-0.4</span>
          </div>
          
          <p className="text-sm text-tertiary mb-6 max-w-3xl">
            Computer vision model fine-tuned on 1.2M financial charts. Responsible for detecting structural market patterns (e.g., Head & Shoulders, Double Bottom) directly from rendered OHLC imagery.
          </p>

          <div className="nt-metrics-grid mb-4">
            <div className="nt-metric-card">
              <span className="nt-metric-label">Status</span>
              <span className={`nt-metric-value ${backendConnected ? 'text-bullish' : 'text-warning'}`}>
                {backendConnected ? 'OPERATIONAL' : 'OFFLINE (SIMULATED)'}
              </span>
            </div>
            <div className="nt-metric-card">
              <span className="nt-metric-label">Avg Inference Time</span>
              <span className="nt-metric-value">18ms</span>
            </div>
            <div className="nt-metric-card">
              <span className="nt-metric-label">Processing Rate</span>
              <span className="nt-metric-value">4.2 fps</span>
            </div>
            <div className="nt-metric-card">
              <span className="nt-metric-label">Mean Confidence</span>
              <span className="nt-metric-value">84.2%</span>
            </div>
          </div>
        </div>

        {/* NLP Sentiment Model */}
        <div className="nt-panel" style={{ borderLeft: '3px solid var(--color-warning)' }}>
          <div className="nt-panel-header">
            <div className="nt-panel-title">
              <MessageSquare size={18} style={{ color: 'var(--color-warning)' }} />
              NLP Sentiment Engine
            </div>
            <span className="nt-badge nt-badge-warning">finbert-v2</span>
          </div>
          
          <p className="text-sm text-tertiary mb-6 max-w-3xl">
            Transformer-based language model specialized in financial lexicon. Ingests real-time news headlines, earnings transcripts, and social sentiment to produce aggregate bullish/bearish biases.
          </p>

          <div className="nt-metrics-grid mb-4">
            <div className="nt-metric-card">
              <span className="nt-metric-label">Status</span>
              <span className={`nt-metric-value ${backendConnected ? 'text-bullish' : 'text-warning'}`}>
                {backendConnected ? 'OPERATIONAL' : 'OFFLINE (SIMULATED)'}
              </span>
            </div>
            <div className="nt-metric-card">
              <span className="nt-metric-label">Avg Latency</span>
              <span className="nt-metric-value">120ms</span>
            </div>
            <div className="nt-metric-card">
              <span className="nt-metric-label">Articles Processed (24h)</span>
              <span className="nt-metric-value">14,204</span>
            </div>
            <div className="nt-metric-card">
              <span className="nt-metric-label">Pos/Neg Ratio</span>
              <span className="nt-metric-value">1.42</span>
            </div>
          </div>
        </div>

        {/* LLM Reasoning Engine */}
        <div className="nt-panel" style={{ borderLeft: '3px solid var(--color-bullish)' }}>
          <div className="nt-panel-header">
            <div className="nt-panel-title">
              <BrainCircuit size={18} style={{ color: 'var(--color-bullish)' }} />
              LLM Reasoning Engine
            </div>
            <span className="nt-badge nt-badge-bullish">reasoner-7b-q8</span>
          </div>
          
          <p className="text-sm text-tertiary mb-6 max-w-3xl">
            Large Language Model responsible for final synthesis. Takes outputs from the Vision and NLP models, combines them with raw technical data, and generates human-readable research insights and final biases.
          </p>

          <div className="nt-metrics-grid mb-4">
            <div className="nt-metric-card">
              <span className="nt-metric-label">Status</span>
              <span className={`nt-metric-value ${backendConnected ? 'text-bullish' : 'text-warning'}`}>
                {backendConnected ? 'OPERATIONAL' : 'OFFLINE (SIMULATED)'}
              </span>
            </div>
            <div className="nt-metric-card">
              <span className="nt-metric-label">Avg Response Latency</span>
              <span className="nt-metric-value">850ms</span>
            </div>
            <div className="nt-metric-card">
              <span className="nt-metric-label">Reasoning Requests (24h)</span>
              <span className="nt-metric-value">3,142</span>
            </div>
            <div className="nt-metric-card">
              <span className="nt-metric-label">Context Utilization</span>
              <span className="nt-metric-value">64%</span>
            </div>
          </div>
        </div>

        {/* Topic Classifier (Unimplemented) */}
        <div className="nt-panel" style={{ borderLeft: '3px solid var(--text-muted)' }}>
          <div className="nt-panel-header">
            <div className="nt-panel-title" style={{ color: 'var(--text-muted)' }}>
              <MessageSquare size={18} />
              Topic Classifier
            </div>
            <span className="nt-badge" style={{ background: 'var(--bg-soft)', color: 'var(--text-muted)' }}>NOT CONFIGURED</span>
          </div>
          
          <p className="text-sm text-tertiary mb-6 max-w-3xl">
            Categorizes raw market news into distinct financial topics (e.g., M&A, Earnings, Macro, Regulatory).
          </p>

          <div className="nt-metrics-grid mb-4" style={{ opacity: 0.5 }}>
            <div className="nt-metric-card">
              <span className="nt-metric-label">Status</span>
              <span className="nt-metric-value" style={{ color: 'var(--text-muted)' }}>OFFLINE</span>
            </div>
            <div className="nt-metric-card">
              <span className="nt-metric-label">Avg Latency</span>
              <span className="nt-metric-value">-</span>
            </div>
          </div>
        </div>

        {/* Volatility Forecasting (Experimental) */}
        <div className="nt-panel" style={{ borderLeft: '3px solid var(--color-bearish)' }}>
          <div className="nt-panel-header">
            <div className="nt-panel-title">
              <Activity size={18} style={{ color: 'var(--color-bearish)' }} />
              Volatility Forecasting
            </div>
            <span className="nt-badge nt-badge-bearish">EXPERIMENTAL</span>
          </div>
          
          <p className="text-sm text-tertiary mb-6 max-w-3xl">
            Time-series forecasting model utilizing GARCH and LSTM architectures to predict intraday volatility spikes.
          </p>

          <div className="nt-metrics-grid mb-4">
            <div className="nt-metric-card">
              <span className="nt-metric-label">Status</span>
              <span className="nt-metric-value text-bearish">UNSTABLE</span>
            </div>
            <div className="nt-metric-card">
              <span className="nt-metric-label">Error Rate</span>
              <span className="nt-metric-value text-bearish">12.4%</span>
            </div>
            <div className="nt-metric-card">
              <span className="nt-metric-label">Last Inference</span>
              <span className="nt-metric-value">4h ago</span>
            </div>
          </div>
        </div>

      </div>
    </div>
  )
}
