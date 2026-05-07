import { motion } from 'framer-motion'
import { TrendingUp, TrendingDown, Minus, ExternalLink, AlertCircle } from 'lucide-react'
import { useSentimentStore } from '../store'

export default function SentimentPanel() {
  const { overallSentiment, sentimentScore, fearGreedIndex, news } = useSentimentStore()

  const sentimentColor = sentimentScore >= 60 ? '#10b981' : sentimentScore >= 40 ? '#f59e0b' : '#ef4444'

  return (
    <div className="card p-4 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-text-secondary">Market Sentiment</h3>
        <span className="text-[10px] px-2 py-0.5 rounded-md mono font-bold" style={{
          background: `${sentimentColor}15`,
          color: sentimentColor,
          border: `1px solid ${sentimentColor}30`,
        }}>
          {overallSentiment}
        </span>
      </div>

      {/* Sentiment gauge */}
      <div className="flex items-center gap-4">
        <div className="flex-1">
          <div className="flex justify-between text-[10px] text-text-muted mb-1.5">
            <span>Fear</span>
            <span>Greed</span>
          </div>
          <div className="w-full h-2 rounded-full overflow-hidden" style={{ background: 'linear-gradient(90deg, #ef4444, #f59e0b, #10b981)' }}>
            <motion.div
              className="w-3 h-3 rounded-full bg-white border-2 border-dark-900 -mt-0.5 relative"
              initial={{ marginLeft: '0%' }}
              animate={{ marginLeft: `${fearGreedIndex}%` }}
              transition={{ duration: 1.5, ease: 'easeOut' }}
              style={{ boxShadow: '0 0 8px rgba(255,255,255,0.3)' }}
            />
          </div>
          <div className="text-center mt-1.5">
            <span className="text-lg font-bold display" style={{ color: sentimentColor }}>{fearGreedIndex}</span>
            <span className="text-[10px] text-text-muted ml-1">/ 100</span>
          </div>
        </div>

        <div className="text-center px-3 py-2 rounded-lg" style={{ background: 'rgba(255,255,255,0.03)' }}>
          <p className="text-[10px] text-text-muted">Sentiment Score</p>
          <p className="text-2xl font-bold display" style={{ color: sentimentColor }}>{sentimentScore}</p>
        </div>
      </div>

      {/* News feed */}
      <div>
        <h4 className="text-xs font-semibold text-text-secondary mb-2">Latest Market News</h4>
        <div className="space-y-2 max-h-[280px] overflow-y-auto pr-1">
          {news.map((item, i) => (
            <motion.div
              key={item.id}
              className="p-2.5 rounded-lg cursor-pointer transition-colors hover:bg-white/3"
              style={{ background: 'rgba(255,255,255,0.02)' }}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
            >
              <div className="flex items-start gap-2">
                <div className={`w-1 h-1 rounded-full mt-1.5 flex-shrink-0 ${item.sentiment === 'positive' ? 'bg-neon-green' : 'bg-neon-red'}`} />
                <div className="flex-1 min-w-0">
                  <p className="text-xs text-text-primary leading-relaxed line-clamp-2">{item.title}</p>
                  <div className="flex items-center gap-2 mt-1">
                    <span className="text-[10px] text-text-muted">{item.source}</span>
                    <span className="text-[10px] text-text-muted">•</span>
                    <span className="text-[10px] text-text-muted">{item.time}</span>
                    <span className={`text-[9px] px-1.5 py-0.5 rounded font-semibold mono ${
                      item.impact === 'HIGH' ? 'bg-neon-red/10 text-neon-red' : 'bg-neon-orange/10 text-neon-orange'
                    }`}>
                      {item.impact}
                    </span>
                  </div>
                </div>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </div>
  )
}
