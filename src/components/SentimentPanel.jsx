import { useEffect } from 'react'
import { motion } from 'framer-motion'
import { TrendingUp, TrendingDown, Minus, ExternalLink, AlertCircle, RefreshCw, Newspaper } from 'lucide-react'
import { useSentimentStore, useUIStore } from '../store'

export default function SentimentPanel() {
  const { overallSentiment, sentimentScore, fearGreedIndex, news, aiSummary, isLoading, fetchNews } = useSentimentStore()
  const { backendConnected } = useUIStore()

  // Fetch news on mount if backend is connected
  useEffect(() => {
    if (backendConnected) {
      fetchNews()
    }
  }, [backendConnected, fetchNews])

  const sentimentColor = sentimentScore >= 60 ? '#10b981' : sentimentScore >= 40 ? '#f59e0b' : '#ef4444'

  return (
    <div className="card p-4 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-text-secondary flex items-center gap-2">
          <Newspaper size={14} className="text-neon-cyan" />
          Market Sentiment
        </h3>
        <div className="flex items-center gap-2">
          {isLoading && (
            <RefreshCw size={12} className="text-neon-cyan animate-spin" />
          )}
          <span className="text-[10px] px-2 py-0.5 rounded-md mono font-bold" style={{
            background: `${sentimentColor}15`,
            color: sentimentColor,
            border: `1px solid ${sentimentColor}30`,
          }}>
            {overallSentiment}
          </span>
        </div>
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
              initial={{ marginLeft: '50%' }}
              animate={{ marginLeft: `${Math.min(95, fearGreedIndex)}%` }}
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

      {/* AI Summary */}
      {aiSummary?.summary && (
        <div className="p-2.5 rounded-lg border border-neon-cyan/10" style={{ background: 'rgba(0, 240, 255, 0.03)' }}>
          <p className="text-[10px] text-neon-cyan font-semibold mb-1">🤖 AI Market Summary</p>
          <p className="text-[11px] text-text-secondary leading-relaxed">{aiSummary.summary}</p>
          {aiSummary.key_themes?.length > 0 && (
            <div className="flex flex-wrap gap-1 mt-2">
              {aiSummary.key_themes.slice(0, 4).map((theme, i) => (
                <span key={i} className="text-[9px] px-1.5 py-0.5 rounded bg-neon-cyan/10 text-neon-cyan">{theme}</span>
              ))}
            </div>
          )}
        </div>
      )}

      {/* News feed */}
      <div>
        <h4 className="text-xs font-semibold text-text-secondary mb-2">
          {backendConnected ? 'Live Market News' : 'Market News'}
          {backendConnected && <span className="text-[9px] text-neon-green ml-2">● LIVE</span>}
        </h4>
        <div className="space-y-2 max-h-[280px] overflow-y-auto pr-1">
          {news.length === 0 && !isLoading && (
            <p className="text-[11px] text-text-muted text-center py-4">
              {backendConnected ? 'Fetching news...' : 'Connect backend for live news'}
            </p>
          )}
          {news.map((item, i) => (
            <motion.div
              key={item.id || i}
              className="p-2.5 rounded-lg cursor-pointer transition-colors hover:bg-white/3"
              style={{ background: 'rgba(255,255,255,0.02)' }}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.03 }}
              onClick={() => item.url && window.open(item.url, '_blank')}
            >
              <div className="flex items-start gap-2">
                <div className={`w-1 h-1 rounded-full mt-1.5 flex-shrink-0 ${
                  item.sentiment === 'positive' ? 'bg-neon-green' : 
                  item.sentiment === 'negative' ? 'bg-neon-red' : 'bg-neon-orange'
                }`} />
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
                    {item.url && <ExternalLink size={9} className="text-text-muted" />}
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
