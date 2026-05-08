import { useMemo, useState } from 'react'
import { motion } from 'framer-motion'
import {
  Activity,
  ArrowUpRight,
  Bell,
  Bot,
  Brain,
  CheckCircle2,
  MessageSquare,
  Newspaper,
  Radio,
  Send,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
} from 'lucide-react'
import { sendAIChat } from '../services/api'
import { useMarketStore, useSentimentStore, useSignalStore, useUIStore } from '../store'
import {
  buildOpportunityReasons,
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

export function LiveMarketInsights() {
  const { watchlist } = useMarketStore()
  const { trendingStocks, overallSentiment, opportunitiesLoading } = useSentimentStore()
  const { backendConnected } = useUIStore()

  const insightRows = useMemo(() => {
    const movers = watchlist
      .filter((stock) => isNumber(stock.price))
      .sort((a, b) => Math.abs(b.change ?? 0) - Math.abs(a.change ?? 0))
      .slice(0, 4)
      .map((stock) => ({
        id: stock.symbol,
        symbol: cleanSymbol(stock.symbol),
        price: stock.price,
        change: stock.change,
        sentiment: stock.sentiment || overallSentiment,
        summary: stock.sentiment
          ? `Live price update with ${stock.sentiment.toLowerCase()} sentiment.`
          : 'Live price update received from the market feed.',
      }))

    const opportunities = trendingStocks.slice(0, 3).map((stock) => ({
      id: stock.symbol,
      symbol: stock.symbol,
      price: stock.price,
      change: stock.change_percent,
      sentiment: stock.sentiment || overallSentiment,
      summary: buildOpportunityReasons(stock).slice(0, 2).join(' / '),
    }))

    const seen = new Set()
    return [...opportunities, ...movers].filter((row) => {
      if (!row.symbol || seen.has(row.symbol)) return false
      seen.add(row.symbol)
      return true
    }).slice(0, 6)
  }, [overallSentiment, trendingStocks, watchlist])

  return (
    <section className="card panel-card">
      <PanelHeader
        icon={Radio}
        eyebrow="Live Market Insights"
        title="Market Pulse"
        action={<LiveBadge connected={backendConnected} loading={opportunitiesLoading} />}
      />

      {insightRows.length === 0 ? (
        <EmptyState
          icon={Activity}
          loading={backendConnected}
          title={backendConnected ? 'Waiting for live market data...' : 'Connecting to live market data...'}
          detail="Price, opportunity, and sentiment feeds are initializing."
        />
      ) : (
        <div className="mt-4 space-y-2">
          {insightRows.map((item, index) => {
            const changeTone = movementTone(item.change)
            const sentiment = item.sentiment ? signalTone(item.sentiment) : null

            return (
              <motion.article
                key={item.id}
                className="intelligence-row"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.04 }}
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-sm font-semibold text-text-primary">{item.symbol}</p>
                    {sentiment && (
                      <span className={`micro-chip ${sentiment.bg} ${sentiment.text} ${sentiment.border}`}>
                        {item.sentiment}
                      </span>
                    )}
                  </div>
                  {item.summary && <p className="mt-1 line-clamp-2 text-xs text-text-muted">{item.summary}</p>}
                </div>
                <div className="shrink-0 text-right">
                  <p className="mono text-xs font-semibold text-text-primary">{formatPrice(item.price) || 'Live price pending'}</p>
                  {formatPercent(item.change) && (
                    <p className={`mt-1 inline-flex items-center justify-end gap-1 text-xs font-semibold ${changeTone.text}`}>
                      {item.change >= 0 ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
                      {formatPercent(item.change)}
                    </p>
                  )}
                </div>
              </motion.article>
            )
          })}
        </div>
      )}
    </section>
  )
}

export function ReasoningFeed() {
  const { currentSignal, signalHistory, streamStatus } = useSignalStore()
  const { activeSymbol } = useMarketStore()
  const { trendingStocks, news } = useSentimentStore()
  const { backendConnected } = useUIStore()

  const feedItems = useMemo(() => {
    const items = []
    const hasSignal = currentSignal?.signal || isNumber(currentSignal?.confidence)

    if (hasSignal) {
      items.push({
        id: 'current-signal',
        label: `${cleanSymbol(activeSymbol)} signal refreshed`,
        detail: currentSignal.aiExplanation || currentSignal.reasons?.[0] || 'Live AI signal update received.',
        meta: formatCompactTime(currentSignal.updatedAt) || 'now',
        tone: currentSignal.signal,
      })
    }

    signalHistory
      .slice(-4)
      .reverse()
      .forEach((item, index) => {
        if (!item.signal && !isNumber(item.confidence)) return
        items.push({
          id: `history-${index}-${item.time}`,
          label: `${item.signal || 'Signal'} frame received`,
          detail: isNumber(item.confidence) ? `Confidence ${item.confidence}% from ${item.source || 'live stream'}.` : 'Live reasoning frame processed.',
          meta: item.time,
          tone: item.signal,
        })
      })

    trendingStocks.slice(0, 3).forEach((stock) => {
      const reasons = buildOpportunityReasons(stock)
      items.push({
        id: `opportunity-${stock.symbol}`,
        label: `${stock.symbol} surfaced as ${stock.category || 'an opportunity'}`,
        detail: reasons.slice(0, 2).join(' / ') || 'Live scanner returned a market opportunity.',
        meta: stock.recommendation || stock.signal || '',
        tone: stock.signal,
      })
    })

    news.slice(0, 2).forEach((item) => {
      items.push({
        id: `news-${item.id}`,
        label: `${item.source} intelligence processed`,
        detail: item.title,
        meta: item.time,
        tone: item.sentiment,
      })
    })

    const seen = new Set()
    return items.filter((item) => {
      if (!item.detail || seen.has(item.id)) return false
      seen.add(item.id)
      return true
    }).slice(0, 8)
  }, [activeSymbol, currentSignal, news, signalHistory, trendingStocks])

  return (
    <section className="card panel-card console-panel">
      <PanelHeader
        icon={Brain}
        eyebrow="AI Reasoning Feed"
        title="Live Intelligence Console"
        action={<LiveBadge connected={backendConnected} label={streamStatus === 'connected' ? 'Streaming' : streamStatus} />}
      />

      {feedItems.length === 0 ? (
        <EmptyState
          icon={Brain}
          loading={backendConnected}
          title={backendConnected ? 'Listening for AI reasoning...' : 'Connecting to AI market engine...'}
          detail="Signal, scanner, and news reasoning streams are initializing."
        />
      ) : (
        <div className="console-feed mt-4">
          {feedItems.map((item, index) => {
            const tone = signalTone(item.tone)
            return (
              <motion.article
                key={item.id}
                className="console-event"
                initial={{ opacity: 0, x: -8 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: index * 0.035 }}
              >
                <span className="console-node" style={{ background: tone.hex, boxShadow: `0 0 16px ${tone.hex}66` }} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs font-semibold text-text-primary">{item.label}</p>
                    {item.meta && <span className="mono text-[10px] text-text-muted">{item.meta}</span>}
                  </div>
                  <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-text-muted">{item.detail}</p>
                </div>
              </motion.article>
            )
          })}
        </div>
      )}
    </section>
  )
}

export function NewsIntelligence() {
  const { news, aiSummary, newsLoading } = useSentimentStore()
  const { watchlist } = useMarketStore()
  const { backendConnected } = useUIStore()

  const universe = useMemo(
    () => watchlist.map((item) => cleanSymbol(item.symbol)).filter(Boolean),
    [watchlist],
  )

  function relatedStocks(item) {
    const text = `${item.title} ${item.description}`.toLowerCase()
    const matches = universe.filter((symbol) => text.includes(symbol.toLowerCase()))
    return matches.slice(0, 3)
  }

  return (
    <section className="card panel-card">
      <PanelHeader
        icon={Newspaper}
        eyebrow="Live News Intelligence"
        title="AI Summarized News"
        action={<LiveBadge connected={backendConnected} loading={newsLoading} />}
      />

      {aiSummary?.summary && (
        <div className="ai-summary-band mt-4">
          <div className="flex items-start gap-3">
            <Sparkles size={16} className="mt-0.5 shrink-0 text-neon-purple" />
            <div className="min-w-0">
              <p className="text-sm font-semibold text-text-primary">{aiSummary.summary}</p>
              {Array.isArray(aiSummary.key_themes) && aiSummary.key_themes.length > 0 && (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {aiSummary.key_themes.slice(0, 5).map((theme) => (
                    <span key={theme} className="micro-chip border-neon-purple/25 bg-neon-purple/10 text-neon-purple">
                      {theme}
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {news.length === 0 ? (
        <EmptyState
          icon={Newspaper}
          loading={backendConnected}
          title={backendConnected ? 'Fetching live financial news...' : 'Waiting for live news intelligence...'}
          detail="Financial news and sentiment analysis are syncing."
        />
      ) : (
        <div className="mt-4 grid gap-2 md:grid-cols-2">
          {news.slice(0, 6).map((item, index) => {
            const tone = signalTone(item.sentiment)
            const stocks = relatedStocks(item)

            return (
              <motion.article
                key={item.id}
                className="news-card"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.04 }}
                onClick={() => item.url && window.open(item.url, '_blank', 'noopener,noreferrer')}
              >
                <div className="mb-3 flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-semibold text-text-secondary">{item.source}</span>
                  {item.time && <span className="text-[11px] text-text-muted">{item.time}</span>}
                  {item.impact && (
                    <span className={`micro-chip ${tone.bg} ${tone.text} ${tone.border}`}>
                      {item.impact}
                    </span>
                  )}
                </div>
                <p className="line-clamp-2 text-sm font-semibold leading-snug text-text-primary">{item.title}</p>
                <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-text-muted">
                  {item.description || `Sentiment analysis marked this item as ${item.sentiment || 'neutral'}.`}
                </p>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {stocks.length > 0 ? (
                    stocks.map((symbol) => (
                      <span key={symbol} className="micro-chip border-white/10 bg-white/[0.03] text-text-secondary">
                        {symbol}
                      </span>
                    ))
                  ) : (
                    <span className="micro-chip border-white/10 bg-white/[0.03] text-text-muted">Market-wide</span>
                  )}
                  {item.sentiment && (
                    <span className={`micro-chip ${tone.bg} ${tone.text} ${tone.border}`}>
                      {item.sentiment}
                    </span>
                  )}
                </div>
              </motion.article>
            )
          })}
        </div>
      )}
    </section>
  )
}

export function SmartAlerts() {
  const { currentSignal } = useSignalStore()
  const { trendingStocks, news } = useSentimentStore()
  const { backendConnected } = useUIStore()

  const alerts = useMemo(() => {
    const nextAlerts = []

    if (currentSignal?.signal) {
      nextAlerts.push({
        id: 'signal',
        title: `Signal update: ${currentSignal.signal}`,
        detail: currentSignal.reasons?.[0] || currentSignal.aiExplanation || 'Live AI signal changed.',
        tone: currentSignal.signal,
      })
    }

    trendingStocks
      .filter((stock) => stock.breakoutPotential || stock.category === 'Breakout')
      .slice(0, 2)
      .forEach((stock) => {
        nextAlerts.push({
          id: `breakout-${stock.symbol}`,
          title: `${stock.symbol} breakout candidate`,
          detail: buildOpportunityReasons(stock).slice(0, 2).join(' / '),
          tone: 'BUY',
        })
      })

    news
      .filter((item) => item.impact === 'HIGH')
      .slice(0, 2)
      .forEach((item) => {
        nextAlerts.push({
          id: `news-${item.id}`,
          title: `${item.source} high-impact news`,
          detail: item.title,
          tone: item.sentiment,
        })
      })

    return nextAlerts.slice(0, 5)
  }, [currentSignal, news, trendingStocks])

  return (
    <section className="card panel-card">
      <PanelHeader icon={Bell} eyebrow="Smart Alerts" title="Signal Watch" action={<LiveBadge connected={backendConnected} />} />

      {alerts.length === 0 ? (
        <EmptyState
          icon={Bell}
          loading={backendConnected}
          title={backendConnected ? 'Monitoring live market shifts...' : 'Waiting for alert stream...'}
          detail="Signal, breakout, and high-impact news monitors are active."
        />
      ) : (
        <div className="mt-4 space-y-2">
          {alerts.map((alert, index) => {
            const tone = signalTone(alert.tone)
            return (
              <motion.article
                key={alert.id}
                className={`alert-row ${tone.bg} ${tone.border}`}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.04 }}
              >
                <CheckCircle2 size={15} className={tone.text} />
                <div className="min-w-0">
                  <p className="text-xs font-semibold text-text-primary">{alert.title}</p>
                  <p className="mt-1 line-clamp-2 text-xs text-text-muted">{alert.detail}</p>
                </div>
              </motion.article>
            )
          })}
        </div>
      )}
    </section>
  )
}

export function AIMarketCopilot() {
  const { backendConnected } = useUIStore()
  const { activeSymbol, livePrice, priceChangePercent } = useMarketStore()
  const { currentSignal } = useSignalStore()
  const { overallSentiment, trendingStocks, news } = useSentimentStore()
  const [message, setMessage] = useState('')
  const [messages, setMessages] = useState([])
  const [loading, setLoading] = useState(false)

  async function submitMessage(event) {
    event.preventDefault()
    const text = message.trim()
    if (!text || loading || !backendConnected) return

    const userMessage = { role: 'user', content: text }
    setMessages((items) => [...items, userMessage])
    setMessage('')
    setLoading(true)

    const response = await sendAIChat(text, {
      activeSymbol,
      livePrice,
      priceChangePercent,
      currentSignal,
      overallSentiment,
      opportunities: trendingStocks.slice(0, 5),
      latestNews: news.slice(0, 5),
    })

    if (response?.response) {
      setMessages((items) => [...items, { role: 'assistant', content: response.response }])
    }
    setLoading(false)
  }

  return (
    <section className="card panel-card copilot-card">
      <PanelHeader icon={Bot} eyebrow="AI Market Copilot" title="Ask The Market OS" action={<LiveBadge connected={backendConnected} loading={loading} />} />

      <div className="mt-4 min-h-[180px] space-y-3">
        {messages.length === 0 ? (
          <EmptyState
            icon={MessageSquare}
            title={backendConnected ? 'Copilot context is live.' : 'Copilot is waiting for the backend.'}
            detail="Live context is available as market feeds return data."
          />
        ) : (
          messages.slice(-4).map((item, index) => (
            <motion.div
              key={`${item.role}-${index}-${item.content.slice(0, 12)}`}
              className={`chat-bubble ${item.role === 'assistant' ? 'assistant' : 'user'}`}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
            >
              {item.content}
            </motion.div>
          ))
        )}
      </div>

      <form className="copilot-form" onSubmit={submitMessage}>
        <input
          value={message}
          onChange={(event) => setMessage(event.target.value)}
          placeholder={backendConnected ? 'Ask about live market context...' : 'Live AI backend required'}
          disabled={!backendConnected || loading}
        />
        <button type="submit" disabled={!backendConnected || loading || !message.trim()} title="Send">
          {loading ? <Activity size={15} className="animate-spin" /> : <Send size={15} />}
        </button>
      </form>
    </section>
  )
}

export function OpportunitySnapshot() {
  const { trendingStocks } = useSentimentStore()
  const leaders = trendingStocks.slice(0, 3)

  if (leaders.length === 0) {
    return (
      <div className="hero-snapshot-empty">
        <p className="text-sm font-semibold text-text-primary">Awaiting live opportunities...</p>
        <p className="mt-1 text-xs text-text-muted">The scanner is syncing with real market data.</p>
      </div>
    )
  }

  return (
    <div className="hero-snapshot">
      {leaders.map((stock) => {
        const tone = signalTone(stock.signal || stock.recommendation)
        return (
          <div key={stock.symbol} className="hero-snapshot-item">
            <div>
              <p className="text-xs font-semibold text-text-primary">{stock.symbol}</p>
              <p className="mt-0.5 text-[10px] text-text-muted">{stock.category || stock.recommendation || 'Live opportunity'}</p>
            </div>
            <div className="text-right">
              <p className={`text-xs font-semibold ${tone.text}`}>{stock.recommendation || stock.signal}</p>
              {formatPercent(stock.change_percent) && <p className="mono text-[10px] text-text-muted">{formatPercent(stock.change_percent)}</p>}
            </div>
          </div>
        )
      })}
    </div>
  )
}

export function HeroMarketLine() {
  const { backendConnected } = useUIStore()
  const { streamStatus } = useSignalStore()
  const { overallSentiment } = useSentimentStore()
  const { priceChangePercent, activeSymbol } = useMarketStore()
  const moveTone = movementTone(priceChangePercent)

  return (
    <div className="hero-market-line">
      <span className={backendConnected ? 'text-neon-green' : 'text-text-muted'}>
        {backendConnected ? 'Live market pulse connected' : 'Waiting for live market pulse'}
      </span>
      <span>{streamStatus}</span>
      {overallSentiment && <span>{overallSentiment} sentiment</span>}
      {formatPercent(priceChangePercent) && (
        <span className={moveTone.text}>
          {cleanSymbol(activeSymbol)} {formatPercent(priceChangePercent)}
        </span>
      )}
      <ArrowUpRight size={13} />
    </div>
  )
}
