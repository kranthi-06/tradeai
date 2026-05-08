import { motion } from 'framer-motion'
import { Brain, ChevronRight, Clock3, Shield, Sparkles, Target, TrendingDown, TrendingUp } from 'lucide-react'
import { useMarketStore, useSignalStore, useUIStore } from '../store'
import {
  cleanSymbol,
  EmptyState,
  formatCompactTime,
  formatPercent,
  formatPrice,
  isNumber,
  LiveBadge,
  movementTone,
  PanelHeader,
  signalTone,
} from './LiveDataStates'

export default function AISignalPanel() {
  const { currentSignal, streamStatus } = useSignalStore()
  const { activeSymbol, livePrice, priceChangePercent, isLoading } = useMarketStore()
  const { backendConnected } = useUIStore()

  const hasLiveSignal = currentSignal?.source !== 'initializing' && (currentSignal?.signal || isNumber(currentSignal?.confidence))
  const tone = signalTone(currentSignal?.signal)
  const moveTone = movementTone(priceChangePercent)
  const SignalIcon = String(currentSignal?.signal || '').toUpperCase().includes('SELL') ? TrendingDown : TrendingUp
  const MoveIcon = isNumber(priceChangePercent) && priceChangePercent < 0 ? TrendingDown : TrendingUp

  return (
    <section className="card panel-card signal-panel">
      <PanelHeader
        icon={Brain}
        eyebrow="Live AI Suggestion"
        title={cleanSymbol(activeSymbol)}
        action={<LiveBadge connected={backendConnected} loading={isLoading} label={streamStatus === 'connected' ? 'Streaming' : undefined} />}
      />

      {!hasLiveSignal ? (
        <EmptyState
          icon={Brain}
          loading={backendConnected}
          title={backendConnected ? 'Connecting to live AI reasoning...' : 'Waiting for AI market engine...'}
          detail="Live signal context is initializing for the active symbol."
        />
      ) : (
        <div className="mt-4 space-y-4">
          <motion.div
            className={`signal-hero ${tone.bg} ${tone.border}`}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            key={`${currentSignal.signal}-${currentSignal.updatedAt}`}
          >
            <div className="flex min-w-0 items-center gap-3">
              <div className={`signal-icon ${tone.text}`}>
                <SignalIcon size={22} />
              </div>
              <div className="min-w-0">
                <p className={`text-2xl font-semibold ${tone.text}`}>{currentSignal.signal || 'Signal received'}</p>
                <p className="mt-1 text-xs text-text-muted">
                  {currentSignal.trend ? `${currentSignal.trend} trend` : 'Live signal update'}
                  {isNumber(currentSignal.trendStrength) ? ` / ${currentSignal.trendStrength}% strength` : ''}
                </p>
              </div>
            </div>

            <div className="text-right">
              {isNumber(currentSignal.confidence) && (
                <>
                  <p className={`mono text-2xl font-semibold ${tone.text}`}>{currentSignal.confidence}%</p>
                  <p className="text-[10px] uppercase tracking-[0.16em] text-text-muted">confidence</p>
                </>
              )}
            </div>
          </motion.div>

          <div className="signal-facts">
            <Fact icon={Target} label="Live Price" value={formatPrice(livePrice || currentSignal.entryPrice) || 'Price pending'} />
            <Fact icon={MoveIcon} label="Live Move" value={formatPercent(priceChangePercent) || 'Move pending'} tone={moveTone.text} />
            <Fact icon={Shield} label="Risk" value={currentSignal.riskLevel || 'Risk pending'} />
            <Fact icon={Clock3} label="Updated" value={formatCompactTime(currentSignal.updatedAt) || 'Live'} />
          </div>

          {currentSignal.aiExplanation && (
            <motion.div
              className="ai-summary-band"
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
            >
              <div className="flex items-start gap-3">
                <Sparkles size={15} className="mt-0.5 shrink-0 text-neon-purple" />
                <p className="text-xs leading-relaxed text-text-secondary">{currentSignal.aiExplanation}</p>
              </div>
            </motion.div>
          )}

          {currentSignal.reasons?.length > 0 && (
            <div>
              <p className="mb-2 text-xs font-semibold text-text-secondary">Confidence Reasoning</p>
              <div className="space-y-1.5">
                {currentSignal.reasons.slice(0, 5).map((reason, index) => (
                  <motion.div
                    key={`${reason}-${index}`}
                    className="reason-line"
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: index * 0.05 }}
                  >
                    <ChevronRight size={13} className="shrink-0 text-neon-cyan" />
                    <span>{reason}</span>
                  </motion.div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  )
}

function Fact({ icon: Icon, label, value, tone = 'text-text-primary' }) {
  return (
    <div className="fact-tile">
      <div className="mb-2 flex items-center gap-2 text-text-muted">
        <Icon size={13} />
        <span className="text-[10px] uppercase tracking-[0.14em]">{label}</span>
      </div>
      <p className={`mono text-xs font-semibold ${tone}`}>{value}</p>
    </div>
  )
}
