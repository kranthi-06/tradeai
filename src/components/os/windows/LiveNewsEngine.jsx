import { useEffect, useMemo, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Globe, AlertTriangle, MessageSquare,
  ArrowUpRight, ArrowDownRight, Minus
} from 'lucide-react'
import { useSentimentStore, useOSStore } from '../../../store'

const CATEGORIES = ['All', 'Bullish', 'Bearish', 'Neutral']

function ImpactBadge({ impact }) {
  const colors = {
    High: 'impact-high',
    Medium: 'impact-medium',
    Low: 'impact-low',
  }
  return (
    <span className={`news-impact-badge mono ${colors[impact] || 'impact-low'}`}>
      <AlertTriangle size={9} /> {impact || 'Low'}
    </span>
  )
}

function SentimentIndicator({ sentiment, score }) {
  const normalized = String(sentiment || '').toLowerCase()
  const isPositive = normalized === 'positive' || normalized === 'bullish'
  const isNegative = normalized === 'negative' || normalized === 'bearish'
  const Icon = isPositive ? ArrowUpRight : isNegative ? ArrowDownRight : Minus

  return (
    <span className={`news-sentiment-badge mono ${isPositive ? 'positive' : isNegative ? 'negative' : 'neutral'}`}>
      <Icon size={10} />
      {score != null ? `${score > 0 ? '+' : ''}${score}%` : sentiment || 'neutral'}
    </span>
  )
}

export default function LiveNewsEngine() {
  const { news, aiSummary, fetchNews } = useSentimentStore()
  const { spawnWindow } = useOSStore()
  const [filter, setFilter] = useState('All')

  useEffect(() => {
    fetchNews()
    const interval = setInterval(fetchNews, 60000)
    return () => clearInterval(interval)
  }, [fetchNews])

  const filteredFeed = useMemo(() => {
    if (filter === 'All') return news
    return news.filter((article) => {
      const sentiment = String(article.sentiment || '').toLowerCase()
      if (filter === 'Bullish') return sentiment === 'positive' || sentiment === 'bullish'
      if (filter === 'Bearish') return sentiment === 'negative' || sentiment === 'bearish'
      return sentiment === 'neutral'
    })
  }, [filter, news])

  return (
    <div className="news-engine">
      <div className="news-engine-header">
        <div className="news-title-group">
          <Globe className="news-globe-icon" size={18} />
          <div>
            <h2>NEWS INTELLIGENCE</h2>
            <p className="mono">AI NARRATIVE ENGINE</p>
          </div>
        </div>
        <div className="news-live-badge">
          <div className="pulse-dot" />
          <span className="mono">{news.length ? 'LIVE' : 'WAITING'}</span>
        </div>
      </div>

      {aiSummary && (
        <div className="news-ai-summary">
          <div className="news-ai-summary-header">
            <MessageSquare size={12} />
            <span className="mono">AI MARKET NARRATIVE</span>
          </div>
          <p>{aiSummary}</p>
        </div>
      )}

      <div className="news-filters">
        {CATEGORIES.map(cat => (
          <button key={cat} className={`news-filter-btn ${filter === cat ? 'active' : ''}`} onClick={() => setFilter(cat)}>
            {cat}
          </button>
        ))}
      </div>

      <div className="news-feed-list">
        <AnimatePresence>
          {filteredFeed.length === 0 && (
            <motion.article className="news-article" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              <div className="news-article-top">
                <span className="news-article-meta mono">Waiting for backend news</span>
              </div>
              <h4>No live headlines available</h4>
              <p className="news-article-desc">News cards appear only after the backend returns real articles.</p>
            </motion.article>
          )}

          {filteredFeed.map((article) => (
            <motion.article
              key={article.id}
              className="news-article"
              initial={{ opacity: 0, x: -16 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ type: 'spring', stiffness: 300, damping: 25 }}
              onClick={() => article.url && window.open(article.url, '_blank')}
            >
              <div className="news-article-top">
                <span className="news-article-meta mono">{article.time} / {article.source}</span>
                <div className="news-article-badges">
                  <SentimentIndicator sentiment={article.sentiment} score={article.sentimentScore} />
                  <ImpactBadge impact={article.impact} />
                </div>
              </div>
              <h4>{article.title}</h4>
              {article.description && <p className="news-article-desc">{article.description}</p>}
              <button className="news-analyze-btn" onClick={(e) => { e.stopPropagation(); spawnWindow('copilot', { meta: { article } }) }}>
                ANALYZE IMPACT
              </button>
            </motion.article>
          ))}
        </AnimatePresence>
      </div>
    </div>
  )
}
