import { useState, useCallback, useMemo, useEffect } from 'react'
import { Newspaper, Search, Filter, ArrowUpDown, ExternalLink, TrendingUp, TrendingDown, Minus } from 'lucide-react'
import { useSentimentStore } from '../store'

const SENTIMENT_FILTERS = ['all', 'positive', 'negative', 'neutral']
const SORT_OPTIONS = [
  { id: 'recent', label: 'Most Recent' },
  { id: 'sentiment', label: 'Sentiment Score' },
  { id: 'impact', label: 'Impact' },
]

export default function NewsIntelligence() {
  const news = useSentimentStore((s) => s.news)
  const overallSentiment = useSentimentStore((s) => s.overallSentiment)
  const sentimentScore = useSentimentStore((s) => s.sentimentScore)
  const fearGreedIndex = useSentimentStore((s) => s.fearGreedIndex)
  const newsLoading = useSentimentStore((s) => s.newsLoading)
  const fetchNews = useSentimentStore((s) => s.fetchNews)
  const newsError = useSentimentStore((s) => s.newsError)

  const [searchQuery, setSearchQuery] = useState('')
  const [sentimentFilter, setSentimentFilter] = useState('all')
  const [sortBy, setSortBy] = useState('recent')
  const [selectedArticle, setSelectedArticle] = useState(null)

  useEffect(() => {
    if (news.length === 0) fetchNews()
  }, [news.length, fetchNews])

  const filteredNews = useMemo(() => {
    let items = [...news]

    if (searchQuery) {
      const q = searchQuery.toLowerCase()
      items = items.filter((a) => a.title?.toLowerCase().includes(q) || a.description?.toLowerCase().includes(q))
    }

    if (sentimentFilter !== 'all') {
      items = items.filter((a) => a.sentiment === sentimentFilter)
    }

    if (sortBy === 'sentiment') {
      items.sort((a, b) => (b.sentimentScore || 0) - (a.sentimentScore || 0))
    }

    return items
  }, [news, searchQuery, sentimentFilter, sortBy])

  const sentimentCounts = useMemo(() => {
    const counts = { positive: 0, negative: 0, neutral: 0 }
    news.forEach((a) => { if (a.sentiment && counts[a.sentiment] !== undefined) counts[a.sentiment]++ })
    return counts
  }, [news])

  return (
    <div className="nt-page">
      <div className="nt-page-header">
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-3)' }}>
          <Newspaper size={22} style={{ color: 'var(--accent-primary)' }} />
          <div>
            <h1 className="nt-page-title">News Intelligence</h1>
            <p className="nt-page-subtitle">Financial news research center with AI sentiment analysis</p>
          </div>
        </div>
      </div>

      {/* Sentiment Overview */}
      <div className="nt-metrics-grid" style={{ marginBottom: 'var(--space-5)' }}>
        <div className="nt-metric-card">
          <span className="nt-metric-label">Overall Sentiment</span>
          <span className={`nt-metric-value ${overallSentiment === 'positive' ? 'text-bullish' : overallSentiment === 'negative' ? 'text-bearish' : ''}`}
            style={{ fontSize: 'var(--text-lg)', textTransform: 'capitalize' }}>
            {overallSentiment || '—'}
          </span>
        </div>
        <div className="nt-metric-card">
          <span className="nt-metric-label">Sentiment Score</span>
          <span className="nt-metric-value" style={{ fontSize: 'var(--text-lg)' }}>
            {sentimentScore != null ? sentimentScore.toFixed(2) : '—'}
          </span>
        </div>
        <div className="nt-metric-card">
          <span className="nt-metric-label">Fear & Greed</span>
          <span className="nt-metric-value" style={{ fontSize: 'var(--text-lg)' }}>
            {fearGreedIndex != null ? fearGreedIndex : '—'}
          </span>
        </div>
        <div className="nt-metric-card">
          <span className="nt-metric-label">Articles Analyzed</span>
          <span className="nt-metric-value" style={{ fontSize: 'var(--text-lg)' }}>{news.length}</span>
        </div>
      </div>

      {/* Sentiment distribution */}
      <div style={{ display: 'flex', gap: 'var(--space-2)', marginBottom: 'var(--space-5)' }}>
        <span className="nt-badge nt-badge-bullish">
          <TrendingUp size={11} /> {sentimentCounts.positive} Positive
        </span>
        <span className="nt-badge nt-badge-bearish">
          <TrendingDown size={11} /> {sentimentCounts.negative} Negative
        </span>
        <span className="nt-badge nt-badge-neutral">
          <Minus size={11} /> {sentimentCounts.neutral} Neutral
        </span>
      </div>

      {/* Filters */}
      <div style={{ display: 'flex', gap: 'var(--space-3)', marginBottom: 'var(--space-4)', flexWrap: 'wrap', alignItems: 'center' }}>
        <div className="nt-search" style={{ flex: '1', minWidth: '200px', maxWidth: '400px' }}>
          <Search size={14} className="nt-search-icon" />
          <input className="nt-search-input" placeholder="Search news..." value={searchQuery} onChange={(e) => setSearchQuery(e.target.value)} />
        </div>

        <div className="nt-tabs-pills">
          {SENTIMENT_FILTERS.map((f) => (
            <button key={f} className={`nt-tab-pill ${sentimentFilter === f ? 'active' : ''}`} onClick={() => setSentimentFilter(f)}>
              {f === 'all' ? 'All' : f.charAt(0).toUpperCase() + f.slice(1)}
            </button>
          ))}
        </div>

        <button className="nt-btn nt-btn-ghost nt-btn-sm" onClick={fetchNews} disabled={newsLoading}>
          {newsLoading ? <div className="nt-loading-spinner" /> : 'Refresh'}
        </button>
      </div>

      {/* News feed */}
      <div className="nt-split nt-split-2-1">
        <div className="nt-panel-flush">
          {newsLoading && news.length === 0 ? (
            <div style={{ padding: 'var(--space-4)' }}>
              {Array.from({ length: 5 }).map((_, i) => (
                <div key={i} className="nt-skeleton-row">
                  <div className="nt-skeleton nt-skeleton-cell" style={{ flex: 3 }} />
                  <div className="nt-skeleton nt-skeleton-cell" style={{ flex: 1 }} />
                  <div className="nt-skeleton nt-skeleton-cell" style={{ flex: 1 }} />
                </div>
              ))}
            </div>
          ) : newsError ? (
            <div className="nt-empty-state">
              <Newspaper size={28} className="nt-empty-state-icon" style={{ color: 'var(--negative)' }} />
              <span className="nt-empty-state-title" style={{ color: 'var(--negative)' }}>SENTIMENT SERVICE ERROR</span>
              <span className="nt-empty-state-text">{newsError}</span>
              <button className="nt-btn nt-btn-secondary" onClick={fetchNews} style={{ marginTop: 'var(--space-3)' }}>
                Retry
              </button>
            </div>
          ) : filteredNews.length === 0 ? (
            <div className="nt-empty-state">
              <Newspaper size={28} className="nt-empty-state-icon" />
              <span className="nt-empty-state-title">No articles found</span>
              <span className="nt-empty-state-text">
                {searchQuery ? 'Try adjusting your search query' : 'Connect to the backend to receive market news'}
              </span>
            </div>
          ) : (
            <div style={{ maxHeight: '600px', overflowY: 'auto' }}>
              {filteredNews.map((article) => (
                <div
                  key={article.id}
                  style={{
                    padding: 'var(--space-4) var(--space-5)',
                    borderBottom: '1px solid var(--border-secondary)',
                    cursor: 'pointer',
                    transition: 'background var(--duration-fast)',
                    background: selectedArticle?.id === article.id ? 'var(--bg-surface-hover)' : 'transparent',
                  }}
                  onClick={() => setSelectedArticle(article)}
                  onMouseEnter={(e) => e.currentTarget.style.background = 'var(--bg-surface-hover)'}
                  onMouseLeave={(e) => { if (selectedArticle?.id !== article.id) e.currentTarget.style.background = 'transparent' }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 'var(--space-3)' }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <h4 style={{ fontSize: 'var(--text-sm)', fontWeight: 'var(--weight-medium)', color: 'var(--text-primary)', marginBottom: 'var(--space-1)', lineHeight: 'var(--leading-normal)' }}>
                        {article.title}
                      </h4>
                      <div style={{ display: 'flex', gap: 'var(--space-3)', alignItems: 'center' }}>
                        <span className="mono" style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>{article.source}</span>
                        <span style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>{article.time}</span>
                      </div>
                    </div>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 'var(--space-1)', flexShrink: 0 }}>
                      <span className={`nt-badge ${
                        article.sentiment === 'positive' ? 'nt-badge-bullish' :
                        article.sentiment === 'negative' ? 'nt-badge-bearish' : 'nt-badge-neutral'
                      }`}>
                        {article.sentiment || 'neutral'}
                      </span>
                      {article.sentimentScore != null && (
                        <span className="mono" style={{ fontSize: 'var(--text-xs)', color: 'var(--text-tertiary)' }}>
                          {(article.sentimentScore * 100).toFixed(0)}%
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Detail panel */}
        <div className="nt-panel">
          {selectedArticle ? (
            <div>
              <h3 style={{ fontSize: 'var(--text-md)', fontWeight: 'var(--weight-semibold)', marginBottom: 'var(--space-3)', lineHeight: 'var(--leading-normal)' }}>
                {selectedArticle.title}
              </h3>
              <div style={{ display: 'flex', gap: 'var(--space-2)', marginBottom: 'var(--space-4)', flexWrap: 'wrap' }}>
                <span className="nt-badge nt-badge-accent">{selectedArticle.source}</span>
                <span className={`nt-badge ${
                  selectedArticle.sentiment === 'positive' ? 'nt-badge-bullish' :
                  selectedArticle.sentiment === 'negative' ? 'nt-badge-bearish' : 'nt-badge-neutral'
                }`}>
                  Sentiment: {selectedArticle.sentiment || 'neutral'}
                </span>
                {selectedArticle.impact && <span className="nt-badge nt-badge-warning">Impact: {selectedArticle.impact}</span>}
              </div>
              {selectedArticle.sentimentScore != null && (
                <div className="nt-score-bar" style={{ marginBottom: 'var(--space-4)' }}>
                  <div className="nt-score-bar-label">
                    <span>Sentiment Confidence</span>
                    <span className="mono">{(selectedArticle.sentimentScore * 100).toFixed(0)}%</span>
                  </div>
                  <div className="nt-score-bar-track">
                    <div className={`nt-score-bar-fill ${selectedArticle.sentiment === 'positive' ? 'bullish' : selectedArticle.sentiment === 'negative' ? 'bearish' : 'neutral'}`}
                      style={{ width: `${selectedArticle.sentimentScore * 100}%` }} />
                  </div>
                </div>
              )}
              {selectedArticle.description && (
                <p style={{ fontSize: 'var(--text-sm)', color: 'var(--text-secondary)', lineHeight: 'var(--leading-relaxed)', marginBottom: 'var(--space-4)' }}>
                  {selectedArticle.description}
                </p>
              )}
              <div style={{ fontSize: 'var(--text-xs)', color: 'var(--text-muted)' }}>
                Published: {selectedArticle.time || selectedArticle.publishedAt || '—'}
              </div>
              {selectedArticle.url && (
                <a href={selectedArticle.url} target="_blank" rel="noopener noreferrer" className="nt-btn nt-btn-secondary nt-btn-sm" style={{ marginTop: 'var(--space-3)' }}>
                  <ExternalLink size={12} /> Read Full Article
                </a>
              )}
            </div>
          ) : (
            <div className="nt-empty-state" style={{ padding: 'var(--space-8)' }}>
              <Newspaper size={24} className="nt-empty-state-icon" />
              <span className="nt-empty-state-title">Select an article</span>
              <span className="nt-empty-state-text">Click on a news item to view its details and sentiment analysis</span>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
