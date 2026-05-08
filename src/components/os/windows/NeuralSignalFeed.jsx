import { AnimatePresence, motion } from 'framer-motion'
import { Bolt, BrainCircuit, ShieldCheck, Zap } from 'lucide-react'
import { useSignalStore } from '../../../store'
import { formatPrice, isNumber, signalTone } from '../../LiveDataStates'

const spring = { type: 'spring', stiffness: 300, damping: 30 }

function confidenceTone(confidence) {
  if (!isNumber(confidence)) return 'border-white/10 bg-white/[0.04] text-text-muted'
  if (confidence >= 75) return 'border-neon-green/25 bg-neon-green/10 text-neon-green'
  if (confidence >= 55) return 'border-neon-cyan/25 bg-neon-cyan/10 text-neon-cyan'
  return 'border-neon-orange/25 bg-neon-orange/10 text-neon-orange'
}

export default function NeuralSignalFeed() {
  const { currentSignal, signalHistory, streamStatus } = useSignalStore()
  const feed = [
    ...(currentSignal?.updatedAt ? [{ ...currentSignal, time: 'NOW', id: 'current' }] : []),
    ...signalHistory.slice().reverse().map((item, index) => ({ ...item, id: `${item.time}-${index}` })),
  ].slice(0, 12)

  return (
    <section className="neural-feed-window">
      <div className="os-panel-heading">
        <div>
          <p className="panel-eyebrow">Neural Signal Feed</p>
          <h2>Institutional Intelligence Stream</h2>
        </div>
        <span className={`live-badge ${streamStatus === 'connected' ? 'border-neon-green/25 bg-neon-green/10 text-neon-green' : 'border-neon-orange/25 bg-neon-orange/10 text-neon-orange'}`}>
          {streamStatus}
        </span>
      </div>

      {feed.length === 0 ? (
        <div className="data-ghost">
          <span />
          <span />
          <span />
          <p>Awaiting market pulse from FastAPI signal stream.</p>
        </div>
      ) : (
        <div className="neural-signal-stack">
          <AnimatePresence initial={false}>
            {feed.map((signal) => {
              const tone = signalTone(signal.signal)
              const confidence = signal.confidence
              const reasons = signal.reasons || []

              return (
                <motion.article
                  key={signal.id}
                  className="neural-signal"
                  initial={{ opacity: 0, x: 42, filter: 'blur(8px)' }}
                  animate={{ opacity: 1, x: 0, filter: 'blur(0px)' }}
                  exit={{ opacity: 0, x: -24 }}
                  transition={spring}
                >
                  <div className="neural-signal-head">
                    <span className={`signal-glyph ${tone.bg} ${tone.text} ${tone.border}`}>
                      <BrainCircuit size={16} />
                    </span>
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <strong>{signal.signal || 'MARKET WATCH'}</strong>
                        <span className={`micro-chip ${confidenceTone(confidence)}`}>
                          {isNumber(confidence) ? `${confidence}% CONF` : 'CONF PENDING'}
                        </span>
                      </div>
                      <p className="mono text-[10px] text-text-muted">{signal.time || signal.updatedAt || 'live'}</p>
                    </div>
                  </div>

                  <div className="neural-signal-grid">
                    <span><Zap size={12} /> Entry {formatPrice(signal.entryPrice) || 'syncing'}</span>
                    <span><ShieldCheck size={12} /> Risk {signal.riskLevel || 'adaptive'}</span>
                  </div>

                  {signal.aiExplanation ? (
                    <p className="neural-copy">{signal.aiExplanation}</p>
                  ) : reasons.length > 0 ? (
                    <div className="mt-3 space-y-1.5">
                      {reasons.slice(0, 3).map((reason) => (
                        <p key={reason} className="reason-line"><span className="reason-dot" />{reason}</p>
                      ))}
                    </div>
                  ) : (
                    <p className="neural-copy">Confluence model is waiting for richer live payload evidence.</p>
                  )}

                  <button type="button" className="auto-execute">
                    <Bolt size={13} />
                    Auto-Execute
                  </button>
                </motion.article>
              )
            })}
          </AnimatePresence>
        </div>
      )}
    </section>
  )
}
