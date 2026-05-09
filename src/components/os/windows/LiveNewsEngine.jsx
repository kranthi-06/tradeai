import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Newspaper, Globe, TrendingUp, AlertTriangle, MessageSquare } from 'lucide-react'
import { useSentimentStore, useOSStore } from '../../../store'

export default function LiveNewsEngine() {
  const { news, fetchNews } = useSentimentStore()
  const { spawnWindow } = useOSStore()
  const [feed, setFeed] = useState([])

  useEffect(() => {
    fetchNews()
    const interval = setInterval(fetchNews, 60000)
    return () => clearInterval(interval)
  }, [fetchNews])

  useEffect(() => {
    if (news.length) {
      setFeed(news)
    } else {
      // Dummy data if news is empty or loading
      setFeed([
        {
          id: 'news-1',
          title: 'Institutional Money Flowing into Tech Sector Amid AI Boom',
          source: 'Bloomberg Intelligence',
          sentiment: 'positive',
          sentimentScore: 88,
          time: 'Just now',
          impact: 'High',
          aiSummary: 'Major accumulation in NVDA, MSFT, and equivalent Indian tech giants like INFY and TCS. Expect upward momentum in next 48h.',
        },
        {
          id: 'news-2',
          title: 'Regulatory Changes Impacting Financials',
          source: 'Reuters',
          sentiment: 'negative',
          sentimentScore: -45,
          time: '12m ago',
          impact: 'Medium',
          aiSummary: 'New RBI guidelines on unsecured lending might compress margins for HDFCBANK and ICICIBANK. Short-term bearish bias.',
        },
        {
          id: 'news-3',
          title: 'Crude Oil Surges 3% on Supply Concerns',
          source: 'Financial Times',
          sentiment: 'neutral',
          sentimentScore: -10,
          time: '45m ago',
          impact: 'High',
          aiSummary: 'Negative for paints and airlines. Bullish for ONGC. RELIANCE expected to show mixed reaction due to refining margins.',
        }
      ])
    }
  }, [news])

  return (
    <div className="neural-feed-window">
      <div className="flex items-center justify-between mb-4 pb-2 border-b border-white/5">
        <div className="flex items-center gap-2">
          <Globe className="text-neon-cyan animate-pulse" size={16} />
          <h3 className="font-semibold text-white">LIVE NEWS ENGINE</h3>
        </div>
        <span className="text-[10px] mono text-text-muted">CONTINUOUS STREAM</span>
      </div>

      <div className="flex-1 overflow-y-auto pr-2 space-y-4">
        <AnimatePresence>
          {feed.map((article) => (
            <motion.div
              key={article.id}
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              className="bg-white/5 border border-white/10 rounded-lg p-4 hover:border-neon-cyan/30 transition-colors cursor-pointer"
              onClick={() => spawnWindow('copilot', { symbol: 'MARKET', meta: { article } })}
            >
              <div className="flex justify-between items-start mb-2">
                <span className="text-[10px] mono text-text-muted">{article.time} • {article.source}</span>
                <span className={`text-[10px] mono px-2 py-0.5 rounded flex items-center gap-1
                  ${article.sentiment === 'positive' ? 'bg-neon-green/20 text-neon-green' : 
                    article.sentiment === 'negative' ? 'bg-neon-red/20 text-neon-red' : 
                    'bg-white/10 text-white/70'}`}
                >
                  <TrendingUp size={10} />
                  {article.sentimentScore}%
                </span>
              </div>
              
              <h4 className="font-bold text-sm text-white mb-2 leading-snug">{article.title}</h4>
              
              <div className="bg-black/30 rounded p-2 border border-white/5 mb-3">
                <div className="flex items-center gap-1.5 mb-1 text-neon-cyan">
                  <MessageSquare size={12} />
                  <span className="text-[10px] font-bold">AI INTELLIGENCE SUMMARY</span>
                </div>
                <p className="text-xs text-text-secondary leading-relaxed">
                  {article.aiSummary}
                </p>
              </div>

              <div className="flex items-center justify-between">
                <span className={`text-[10px] mono flex items-center gap-1
                  ${article.impact === 'High' ? 'text-neon-orange' : 'text-text-muted'}`}
                >
                  <AlertTriangle size={10} />
                  IMPACT: {article.impact}
                </span>
                <button className="text-[10px] text-neon-cyan hover:text-white transition-colors">
                  ANALYZE IMPACT &rarr;
                </button>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  )
}
