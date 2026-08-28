import { useNavigate } from 'react-router-dom'
import { FlaskConical, Brain, ScanEye, Newspaper, Activity, Cpu, ArrowRight, Database, Terminal, GitMerge, ChevronRight } from 'lucide-react'

export default function LandingPage() {
  const navigate = useNavigate()

  return (
    <div className="nt-page" style={{ padding: '0', overflowY: 'auto' }}>
      
      {/* Hero Section */}
      <div style={{
        padding: 'var(--space-20) var(--page-padding)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        textAlign: 'center',
        borderBottom: '1px solid var(--border-primary)',
        background: 'radial-gradient(ellipse at top, var(--bg-tertiary), var(--bg-root))'
      }}>
        <div style={{ display: 'inline-flex', alignItems: 'center', gap: 'var(--space-4)', marginBottom: 'var(--space-6)', padding: 'var(--space-2) var(--space-4)', background: 'var(--bg-surface)', borderRadius: 'var(--radius-full)', border: '1px solid var(--border-secondary)' }}>
          <span className="nt-badge nt-badge-bullish animate-pulse-subtle">
            <span className="nt-status-dot online"></span>
            SYSTEM ONLINE
          </span>
          <span className="mono text-xs text-tertiary">RESEARCH BUILD: 0.4.0</span>
          <span className="mono text-xs text-info">REAL-TIME DATA ACTIVE</span>
        </div>

        <h1 style={{ fontSize: 'calc(var(--text-4xl) * 1.5)', fontWeight: 'var(--weight-bold)', marginBottom: 'var(--space-4)', letterSpacing: 'var(--tracking-tight)', maxWidth: '900px', lineHeight: '1.1' }}>
          Researching the Intelligence <span style={{ color: 'var(--accent-primary)' }}>Behind Markets.</span>
        </h1>
        
        <p style={{ fontSize: 'var(--text-xl)', color: 'var(--text-secondary)', maxWidth: '700px', margin: '0 auto var(--space-8)', lineHeight: 'var(--leading-relaxed)' }}>
          An experimental AI research platform combining computer vision, natural language processing, market data, and large language models to study how machines interpret financial information.
        </p>
        
        <div style={{ display: 'flex', gap: 'var(--space-4)', justifyContent: 'center' }}>
          <button className="nt-btn nt-btn-primary nt-btn-lg" onClick={() => navigate('/lab')}>
            Enter Research Lab <ArrowRight size={18} />
          </button>
          <button className="nt-btn nt-btn-secondary nt-btn-lg" onClick={() => navigate('/models')}>
            <Cpu size={18} /> Explore Models
          </button>
        </div>
      </div>

      {/* Research Pipeline */}
      <div style={{ padding: 'var(--space-12) var(--page-padding)', background: 'var(--bg-surface)', borderBottom: '1px solid var(--border-secondary)' }}>
        <h2 className="mono text-sm text-tertiary text-center mb-8 tracking-widest">INTELLIGENCE PIPELINE</h2>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 'var(--space-3)', flexWrap: 'wrap' }}>
          {['DATA', 'PERCEPTION', 'ANALYSIS', 'REASONING', 'INSIGHT'].map((step, i, arr) => (
            <div key={step} style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
              <div className="nt-panel nt-pipeline-active" style={{ padding: 'var(--space-3) var(--space-6)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--accent-primary-muted)' }}>
                <span className="mono font-semibold" style={{ color: 'var(--text-primary)' }}>{step}</span>
              </div>
              {i < arr.length - 1 && <ChevronRight size={20} style={{ color: 'var(--text-tertiary)' }} />}
            </div>
          ))}
        </div>
      </div>

      {/* Research Areas */}
      <div style={{ padding: 'var(--space-16) var(--page-padding)', maxWidth: '1400px', margin: '0 auto' }}>
        <h2 style={{ fontSize: 'var(--text-2xl)', textAlign: 'center', marginBottom: 'var(--space-12)' }}>Core Research Vectors</h2>
        
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 'var(--space-6)' }}>
          {[
            { icon: ScanEye, title: 'Computer Vision', desc: 'YOLOv8-based financial chart pattern and visual structure detection.', path: '/chart-intelligence' },
            { icon: Newspaper, title: 'Natural Language', desc: 'Real-time NLP sentiment analysis of global financial news and events.', path: '/news' },
            { icon: Brain, title: 'LLM Reasoning', desc: 'Deep contextual market reasoning and logical synthesis of multi-modal data.', path: '/reasoning' },
            { icon: Activity, title: 'Market Intelligence', desc: 'Aggregated intelligence streams combining multiple real-time data sources.', path: '/market' },
          ].map((area, i) => (
            <div key={i} className="nt-panel" style={{ cursor: 'pointer', display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }} onClick={() => navigate(area.path)}>
              <area.icon size={28} style={{ color: 'var(--accent-primary)' }} />
              <h3 style={{ fontSize: 'var(--text-lg)', fontWeight: 'var(--weight-semibold)' }}>{area.title}</h3>
              <p style={{ color: 'var(--text-secondary)', fontSize: 'var(--text-sm)', lineHeight: 'var(--leading-relaxed)' }}>{area.desc}</p>
            </div>
          ))}
        </div>
      </div>

      {/* System Metrics */}
      <div style={{ padding: 'var(--space-12) var(--page-padding)', background: 'var(--bg-secondary)', borderTop: '1px solid var(--border-primary)', borderBottom: '1px solid var(--border-primary)' }}>
        <div style={{ maxWidth: '1200px', margin: '0 auto', display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 'var(--space-8)', textAlign: 'center' }}>
          {[
            { label: 'Models Online', value: '4' },
            { label: 'Data Sources', value: '12' },
            { label: 'Active Experiments', value: '8' },
            { label: 'Processing Status', value: 'NOMINAL' },
            { label: 'System Uptime', value: '99.99%' },
          ].map((metric, i) => (
            <div key={i}>
              <div className="mono text-xs text-tertiary mb-2">{metric.label}</div>
              <div className="font-mono text-3xl font-bold text-primary">{metric.value}</div>
            </div>
          ))}
        </div>
      </div>

      {/* Final CTA */}
      <div style={{ padding: 'var(--space-20) var(--page-padding)', textAlign: 'center' }}>
        <h2 style={{ fontSize: 'var(--text-3xl)', marginBottom: 'var(--space-6)' }}>Ready to explore the data?</h2>
        <button className="nt-btn nt-btn-primary nt-btn-lg" onClick={() => navigate('/lab')}>
          <Terminal size={18} /> Initialize Research Session
        </button>
      </div>

    </div>
  )
}
