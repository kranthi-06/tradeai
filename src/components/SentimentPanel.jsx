import { useEffect } from 'react'
import { motion } from 'framer-motion'
import { Activity, Brain, Gauge, RefreshCw, Sparkles } from 'lucide-react'
import { useSentimentStore, useUIStore } from '../store'
import { EmptyState, isNumber, LiveBadge, PanelHeader, signalTone } from './LiveDataStates'

export default function SentimentPanel() {
  const {
    overallSentiment,
    sentimentScore,
    fearGreedIndex,
    aiSummary,
    newsLoading,
    fetchNews,
    newsError,
  } = useSentimentStore()
  const { backendConnected } = useUIStore()

  useEffect(() => {
    if (backendConnected) fetchNews()
  }, [backendConnected, fetchNews])

  const hasSentiment = overallSentiment || isNumber(sentimentScore) || isNumber(fearGreedIndex)
  const tone = signalTone(overallSentiment)

  return (
    <section className="card panel-card sentiment-panel">
      <PanelHeader
        icon={Activity}
        eyebrow="Market Sentiment"
        title="Sentiment Intelligence"
        action={<LiveBadge connected={backendConnected} loading={newsLoading} />}
      />

      {newsError ? (
        <div className="nt-empty-state" style={{ padding: 'var(--space-4)', textAlign: 'center' }}>
          <Activity size={24} className="nt-empty-state-icon" style={{ color: 'var(--negative)' }} />
          <span className="nt-empty-state-title" style={{ color: 'var(--negative)' }}>SENTIMENT SERVICE</span>
          <span className="nt-empty-state-text">{newsError}</span>
          <button className="nt-btn nt-btn-secondary nt-btn-sm" onClick={fetchNews} style={{ marginTop: 'var(--space-3)' }}>
            Retry
          </button>
        </div>
      ) : !hasSentiment ? (
        <EmptyState
          icon={Activity}
          loading={backendConnected}
          title={backendConnected ? 'Live sentiment feed initializing...' : 'Waiting for live sentiment connection...'}
          detail="News sentiment analysis is syncing with the market feed."
        />
      ) : (
        <div className="mt-4 space-y-4">
          <div className="flex flex-wrap gap-2">
            {overallSentiment && (
              <motion.span
                className={`sentiment-chip ${tone.bg} ${tone.text} ${tone.border}`}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
              >
                <Brain size={13} />
                {overallSentiment}
              </motion.span>
            )}
            {isNumber(sentimentScore) && (
              <motion.span
                className="sentiment-chip border-neon-cyan/25 bg-neon-cyan/10 text-neon-cyan"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.05 }}
              >
                <Sparkles size={13} />
                Sentiment {sentimentScore}
              </motion.span>
            )}
            {isNumber(fearGreedIndex) && (
              <motion.span
                className="sentiment-chip border-neon-purple/25 bg-neon-purple/10 text-neon-purple"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.1 }}
              >
                <Gauge size={13} />
                Fear/Greed {fearGreedIndex}
              </motion.span>
            )}
          </div>

          {aiSummary?.summary ? (
            <div className="ai-summary-band">
              <div className="flex items-start gap-3">
                <Sparkles size={15} className="mt-0.5 shrink-0 text-neon-purple" />
                <div className="min-w-0">
                  <p className="text-sm font-semibold leading-relaxed text-text-primary">{aiSummary.summary}</p>
                  {Array.isArray(aiSummary.action_items) && aiSummary.action_items.length > 0 && (
                    <div className="mt-3 space-y-1.5">
                      {aiSummary.action_items.slice(0, 3).map((item) => (
                        <div key={item} className="reason-line">
                          <span className="reason-dot" />
                          <span>{item}</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            </div>
          ) : (
            <div className="subtle-empty">
              <RefreshCw size={14} className="text-neon-cyan" />
              <span>AI market summary will appear when the live news batch is summarized.</span>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
