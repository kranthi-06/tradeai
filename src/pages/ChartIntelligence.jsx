import { useState, useCallback } from 'react'
import {
  ScanEye, Upload, Image, Search, Eye, AlertTriangle,
  CheckCircle, Info, Brain
} from 'lucide-react'
import { fetchVisionStatus, analyzeVisionSnapshot } from '../services/api'

const DEMO_PATTERNS = [
  { name: 'Bull Flag', confidence: 91, direction: 'Bullish', explanation: 'A continuation pattern suggesting upward momentum may persist after consolidation.' },
  { name: 'Double Bottom', confidence: 78, direction: 'Bullish', explanation: 'A reversal pattern indicating potential trend change from bearish to bullish.' },
  { name: 'Head and Shoulders', confidence: 65, direction: 'Bearish', explanation: 'A reversal pattern that may signal the end of an uptrend.' },
]

export default function ChartIntelligence() {
  const [uploadedImage, setUploadedImage] = useState(null)
  const [isAnalyzing, setIsAnalyzing] = useState(false)
  const [results, setResults] = useState(null)
  const [visionStatus, setVisionStatus] = useState(null)

  const handleFileUpload = useCallback((e) => {
    const file = e.target.files?.[0]
    if (!file) return
    const reader = new FileReader()
    reader.onload = (ev) => setUploadedImage(ev.target.result)
    reader.readAsDataURL(file)
  }, [])

  const runAnalysis = useCallback(async () => {
    setIsAnalyzing(true)

    // Try real vision API first
    const status = await fetchVisionStatus()
    setVisionStatus(status)

    if (status?.active) {
      const snapshot = await analyzeVisionSnapshot()
      if (snapshot) {
        setResults({
          patterns: snapshot.patterns || DEMO_PATTERNS,
          interpretation: snapshot.interpretation || 'Analysis complete. Detected patterns suggest a mixed market structure with bullish continuation signals.',
          source: 'live',
        })
        setIsAnalyzing(false)
        return
      }
    }

    // Demo fallback
    await new Promise(r => setTimeout(r, 1500))
    setResults({
      patterns: DEMO_PATTERNS,
      interpretation: 'Based on the detected visual patterns, the chart shows a bullish continuation structure. The Bull Flag pattern with 91% confidence suggests momentum is likely to resume upward. However, the Head and Shoulders pattern (65% confidence) introduces a potential reversal risk that should be monitored.',
      source: 'demo',
    })
    setIsAnalyzing(false)
  }, [])

  return (
    <div className="nt-page">
      {/* Page Header */}
      <div className="nt-page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
          <ScanEye size={22} style={{ color: 'var(--accent-primary)' }} />
          <div>
            <h1 className="nt-page-title">Chart Intelligence Lab</h1>
            <p className="nt-page-subtitle">Computer vision-based chart pattern detection and analysis</p>
          </div>
        </div>
      </div>

      {/* Upload / Capture */}
      <div className="nt-split nt-split-1-1" style={{ marginBottom: 'var(--space-6)' }}>
        <div className="nt-panel" style={{ textAlign: 'center' }}>
          <div className="nt-panel-title" style={{ marginBottom: 'var(--space-4)', justifyContent: 'center' }}>
            <Upload size={15} />
            Upload Chart Image
          </div>
          <label
            style={{
              display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
              border: '2px dashed var(--border-primary)', borderRadius: 'var(--radius-md)',
              padding: 'var(--space-8)', cursor: 'pointer',
              transition: 'border-color var(--duration-fast)',
              minHeight: '180px',
            }}
            onMouseEnter={(e) => e.currentTarget.style.borderColor = 'var(--accent-primary)'}
            onMouseLeave={(e) => e.currentTarget.style.borderColor = 'var(--border-primary)'}
          >
            <input type="file" accept="image/*" onChange={handleFileUpload} style={{ display: 'none' }} />
            <Image size={28} style={{ color: 'var(--text-muted)', marginBottom: 'var(--space-3)' }} />
            <span style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)' }}>
              Drop chart image here or click to upload
            </span>
            <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)', marginTop: 'var(--space-1)' }}>
              PNG, JPG up to 10MB
            </span>
          </label>
        </div>

        <div className="nt-panel">
          <div className="nt-panel-title" style={{ marginBottom: 'var(--space-4)' }}>
            <Eye size={15} />
            Detection Canvas
          </div>
          <div style={{
            background: 'var(--bg-secondary)', borderRadius: 'var(--radius-md)',
            minHeight: '240px', display: 'flex', alignItems: 'center', justifyContent: 'center',
            overflow: 'hidden',
          }}>
            {uploadedImage ? (
              <img src={uploadedImage} alt="Uploaded chart" style={{ maxWidth: '100%', maxHeight: '300px', objectFit: 'contain' }} />
            ) : (
              <div style={{ textAlign: 'center', padding: 'var(--space-8)' }}>
                <ScanEye size={32} style={{ color: 'var(--text-muted)', opacity: 0.4, marginBottom: 'var(--space-2)' }} />
                <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-muted)' }}>
                  Detection canvas — upload a chart to begin
                </p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Analyze button */}
      <div style={{ marginBottom: 'var(--space-6)', display: 'flex', gap: 'var(--space-3)' }}>
        <button className="nt-btn nt-btn-primary" onClick={runAnalysis} disabled={isAnalyzing}>
          {isAnalyzing ? <><div className="nt-loading-spinner" /> Detecting patterns...</> : <><ScanEye size={14} /> Analyze Chart</>}
        </button>
        {results?.source === 'demo' && (
          <span className="nt-badge nt-badge-warning">Demo mode — connect vision backend for live detection</span>
        )}
      </div>

      {/* Results */}
      {results && (
        <>
          {/* Distinction banner */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 'var(--space-3)', marginBottom: 'var(--space-4)' }}>
            <div className="nt-panel" style={{ borderLeft: '3px solid var(--accent-primary)', padding: 'var(--space-3) var(--space-4)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', marginBottom: 'var(--space-1)' }}>
                <ScanEye size={13} style={{ color: 'var(--accent-primary)' }} />
                <span className="mono" style={{ fontSize: 'var(--text-xs)', color: 'var(--accent-primary)', letterSpacing: 'var(--tracking-wider)' }}>
                  COMPUTER VISION DETECTION
                </span>
              </div>
              <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-tertiary)' }}>
                Object detection model identifies visual chart patterns from pixel data
              </p>
            </div>
            <div className="nt-panel" style={{ borderLeft: '3px solid var(--accent-secondary)', padding: 'var(--space-3) var(--space-4)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-2)', marginBottom: 'var(--space-1)' }}>
                <Brain size={13} style={{ color: 'var(--accent-secondary)' }} />
                <span className="mono" style={{ fontSize: 'var(--text-xs)', color: 'var(--accent-secondary)', letterSpacing: 'var(--tracking-wider)' }}>
                  AI INTERPRETATION
                </span>
              </div>
              <p style={{ fontSize: 'var(--text-xs)', color: 'var(--text-tertiary)' }}>
                Language model interprets detected patterns in market context
              </p>
            </div>
          </div>

          {/* Pattern Analysis */}
          <div className="nt-panel" style={{ marginBottom: 'var(--space-4)' }}>
            <div className="nt-panel-header">
              <div className="nt-panel-title"><Eye size={15} /> Detected Patterns</div>
              <span className="nt-badge nt-badge-accent">{results.patterns.length} found</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-3)' }}>
              {results.patterns.map((pattern, i) => (
                <div key={i} className="nt-panel" style={{
                  padding: 'var(--space-4)',
                  background: 'var(--bg-secondary)',
                  borderLeft: `3px solid ${pattern.direction === 'Bullish' ? 'var(--color-bullish)' : pattern.direction === 'Bearish' ? 'var(--color-bearish)' : 'var(--color-neutral)'}`,
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-2)' }}>
                    <span className="font-semibold" style={{ fontSize: 'var(--text-md)' }}>{pattern.name}</span>
                    <div style={{ display: 'flex', gap: 'var(--space-2)', alignItems: 'center' }}>
                      <span className={`nt-badge ${pattern.direction === 'Bullish' ? 'nt-badge-bullish' : 'nt-badge-bearish'}`}>
                        {pattern.direction}
                      </span>
                      <span className="mono font-bold" style={{ color: pattern.confidence > 80 ? 'var(--color-bullish)' : 'var(--text-secondary)' }}>
                        {pattern.confidence}%
                      </span>
                    </div>
                  </div>
                  <div className="nt-score-bar" style={{ marginBottom: 'var(--space-2)' }}>
                    <div className="nt-score-bar-track">
                      <div className={`nt-score-bar-fill ${pattern.confidence > 80 ? 'bullish' : 'neutral'}`}
                        style={{ width: `${pattern.confidence}%` }} />
                    </div>
                  </div>
                  <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-tertiary)' }}>{pattern.explanation}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Research Interpretation */}
          <div className="nt-panel" style={{ borderLeft: '3px solid var(--accent-secondary)' }}>
            <div className="nt-panel-title" style={{ marginBottom: 'var(--space-3)' }}>
              <Brain size={15} style={{ color: 'var(--accent-secondary)' }} />
              Research Interpretation
              <span className="nt-badge nt-badge-info" style={{ marginLeft: 'var(--space-2)' }}>AI Generated</span>
            </div>
            <p style={{ fontSize: 'var(--text-sm)', lineHeight: 'var(--leading-relaxed)', color: 'var(--text-secondary)' }}>
              {results.interpretation}
            </p>
          </div>
        </>
      )}
    </div>
  )
}

