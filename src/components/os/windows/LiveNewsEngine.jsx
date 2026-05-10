import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Globe, TrendingUp, TrendingDown, AlertTriangle,
  MessageSquare, ExternalLink, Tag, Layers, Filter,
  ArrowUpRight, ArrowDownRight, Minus
} from 'lucide-react'
import { useSentimentStore, useOSStore } from '../../../store'

const CATEGORIES = ['All', 'Bullish', 'Bearish', 'Neutral']

const MOCK_THEMES = [
  {
    theme: 'AI Regulation Wave',
    sentiment: 'bearish',
    stocks: ['INFY', 'TCS', 'WIPRO'],
    summary: 'New government guidelines on AI deployment may impact IT services revenue. Compliance costs expected to rise 15-20% in FY27.',
  },
  {
    theme: 'Banking Sector Rally',
    sentiment: 'bullish',
    stocks: ['HDFCBANK', 'ICICIBANK', 'SBIN'],
    summary: 'RBI rate cut expectations driving banking sector momentum. Credit growth at 16.2% YoY, highest in 18 months.',
  },
]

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
  const isPositive = sentiment === 'positive'
  const isNegative = sentiment === 'negative'
  const Icon = isPositive ? ArrowUpRight : isNegative ? ArrowDownRight : Minus

  return (
    <span className={`news-sentiment-badge mono ${isPositive ? 'positive' : isNegative ? 'negative' : 'neutral'}`}>
      <Icon size={10} />
      {score != null ? `${score > 0 ? '+' : ''}${score}%` : sentiment}
    </span>
  )
}

export default function LiveNewsEngine() {
  const { news, aiSummary, fetchNews } = useSentimentStore()
  const { spawnWindow } = useOSStore()
  const [filter, setFilter] = useState('All')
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
      setFeed([
        {
          id: 'news-1', title: 'Institutional Money Flowing into Tech Sector Amid AI Boom',
          source: 'Bloomberg Intelligence', sentiment: 'positive', sentimentScore: 88,
          time: 'Just now', impact: 'High',
          description: 'Major accumulation in NVDA, MSFT, and Indian tech giants INFY, TCS. Expect upward momentum in next 48h.',
        },
        {
          id: 'news-2', title: 'RBI Signals Potential Rate Cut in Next Policy Meeting',
          source: 'Reuters', sentiment: 'positive', sentimentScore: 72,
          time: '8m ago', impact: 'High',
          description: 'Banking and real estate sectors likely beneficiaries. HDFCBANK and ICICIBANK showing pre-announcement positioning.',
        },
        {
          id: 'news-3', title: 'Crude Oil Surges 3% on OPEC+ Supply Concerns',
          source: 'Financial Times', sentiment: 'negative', sentimentScore: -45,
          time: '22m ago', impact: 'Medium',
          description: 'Negative for paints, airlines. Bullish for ONGC. RELIANCE mixed reaction expected from refining margins.',
        },
        {
          id: 'news-4', title: 'Global Semiconductor Shortage Easing — Report',
          source: 'Nikkei Asia', sentiment: 'positive', sentimentScore: 55,
          time: '45m ago', impact: 'Medium',
          description: 'Positive for auto and consumer electronics. Tata Electronics benefits from domestic chip push.',
        },
        {
          id: 'news-5', title: 'FII Outflows Continue for Third Consecutive Week',
          source: 'Economic Times', sentiment: 'negative', sentimentScore: -38,
          time: '1h ago', impact: 'High',
          description: 'FII sold ₹8,200cr in equity this week. DII buying providing support at 22,300 Nifty level.',
        },
      ])
    }
  }, [news])

  const filteredFeed = filter === 'All'
    ? feed
    : feed.filter(a => {
        if (filter === 'Bullish') return a.sentiment === 'positive'
        if (filter === 'Bearish') return a.sentiment === 'negative'
        return a.sentiment === 'neutral'
      })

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
          <span className="mono">LIVE</span>
        </div>
      </div>

      {/* AI Summary */}
      {(aiSummary || true) && (
        <div className="news-ai-summary">
          <div className="news-ai-summary-header">
            <MessageSquare size={12} />
            <span className="mono">AI MARKET NARRATIVE</span>
          </div>
          <p>{aiSummary || 'Market showing mixed signals with tech sector strength offset by FII outflows. Banking sector momentum building ahead of RBI policy. AI theme remains dominant driver across global markets.'}</p>
        </div>
      )}

      {/* Detected Themes */}
      <div className="news-themes">
        <h3 className="mono"><Layers size={12} /> DETECTED THEMES</h3>
        <div className="news-theme-cards">
          {MOCK_THEMES.map(theme => (
            <div key={theme.theme} className={`news-theme-card ${theme.sentiment}`}>
              <div className="news-theme-head">
                <Tag size={11} />
                <strong>{theme.theme}</strong>
                <SentimentIndicator sentiment={theme.sentiment} />
              </div>
              <p>{theme.summary}</p>
              <div className="news-theme-stocks">
                {theme.stocks.map(s => (
                  <button key={s} className="news-theme-stock-btn mono" onClick={() => spawnWindow('chart', { symbol: `${s}.NS` })}>
                    {s}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Filter Tabs */}
      <div className="news-filters">
        {CATEGORIES.map(cat => (
          <button key={cat} className={`news-filter-btn ${filter === cat ? 'active' : ''}`} onClick={() => setFilter(cat)}>
            {cat}
          </button>
        ))}
      </div>

      {/* News Feed */}
      <div className="news-feed-list">
        <AnimatePresence>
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
                <span className="news-article-meta mono">{article.time} • {article.source}</span>
                <div className="news-article-badges">
                  <SentimentIndicator sentiment={article.sentiment} score={article.sentimentScore} />
                  <ImpactBadge impact={article.impact} />
                </div>
              </div>
              <h4>{article.title}</h4>
              {article.description && <p className="news-article-desc">{article.description}</p>}
              <button className="news-analyze-btn" onClick={(e) => { e.stopPropagation(); spawnWindow('copilot', { meta: { article } }) }}>
                ANALYZE IMPACT →
              </button>
            </motion.article>
          ))}
        </AnimatePresence>
      </div>
    </div>
  )
}
