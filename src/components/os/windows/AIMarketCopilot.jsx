import { useState, useRef, useEffect, useMemo } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  Activity,
  BarChart3,
  Bot,
  BrainCircuit,
  ChevronDown,
  Cpu,
  Gauge,
  Layers,
  LineChart,
  Loader2,
  Send,
  Shield,
  Sparkles,
  Target,
  TrendingDown,
  TrendingUp,
  User,
  Zap,
} from 'lucide-react'
import { sendAIChat } from '../../../services/api'
import { useMarketStore, useSentimentStore, useSignalStore, useUIStore } from '../../../store'

const WELCOME_MSG = {
  role: 'assistant',
  content: 'Institutional copilot is ready to synthesize live signals, opportunities, risk, volatility, trend, and forecast intelligence.',
  intelligence: {
    type: 'copilot_intro',
    title: 'INSTITUTIONAL COPILOT',
    action: 'READY',
    tone: 'neutral',
    summary: 'Ask for symbol analysis, bullish opportunities, low-risk setups, strategy intelligence, market outlook, or portfolio-quality ideas. Responses are generated from the active market stack when live context is available.',
    market_state: [
      { label: 'Signal Engine', value: 'LIVE CONTEXT READY', tone: 'bullish' },
      { label: 'Response Mode', value: 'STRUCTURED', tone: 'neutral' },
      { label: 'Reasoning', value: 'EXPLAINABLE', tone: 'bullish' },
    ],
    consensus: {
      bias: 'READY',
      confidence: 0,
      reliability: 'Context dependent',
      risk: 'Not assessed',
      alignment: 'Waiting for a query to route through market intelligence modules.',
    },
    meters: [
      { label: 'Live Context', value: 0, tone: 'neutral' },
      { label: 'AI Consensus', value: 0, tone: 'neutral' },
    ],
    key_signals: [],
    forecast: [],
    reasoning: [
      {
        title: 'How I will answer',
        text: 'The copilot detects intent, aggregates live workspace and backend intelligence, builds a consensus layer, then renders a concise institutional trading brief.',
      },
    ],
    data_sources: ['workspace_context', 'live_signal_stream', 'opportunity_engine'],
  },
}

const quickPrompts = [
  'Analyze RELIANCE',
  'Best bullish opportunities',
  'Strongest low-risk setup',
  'Market outlook today',
]

const signalKeys = [
  'signal',
  'confidence',
  'reliability',
  'volatilityScore',
  'riskScore',
  'reversalProbability',
  'breakoutProbability',
  'analysisQuality',
  'marketRegime',
  'strategyMode',
  'strategyName',
  'timeframeAlignment',
  'multiTimeframe',
  'signalPersistence',
  'probabilities',
  'scenarioSimulation',
  'consensus',
  'riskAdjusted',
  'qualityTier',
  'portfolioIntelligence',
  'confidenceDistribution',
  'marketNarrative',
  'opportunityRanking',
  'globalRisk',
  'tradeLifecycle',
  'entryTiming',
  'exitIntelligence',
  'stopIntelligence',
  'positionSizing',
  'executionQuality',
  'tradeAdaptation',
  'strategicMarketNarrative',
  'internalConsensus',
  'uncertaintyIntelligence',
  'cognitiveDecision',
  'futureStateSimulation',
  'strategicForecast',
  'futureConfidenceMap',
  'macroEventAnticipation',
  'strategicForesight',
  'validation',
  'trend',
  'trendStrength',
  'reasons',
  'riskLevel',
  'stopLoss',
  'takeProfit',
  'entryPrice',
  'support',
  'resistance',
  'breakoutAlert',
  'candlePatterns',
  'momentumStrength',
  'aiExplanation',
  'buyScore',
  'sellScore',
  'symbol',
  'detectedSymbol',
  'detectedTimeframe',
  'liquidityZones',
  'trendIntelligence',
  'source',
  'updatedAt',
]

function clampPercent(value) {
  const number = Number(value)
  if (!Number.isFinite(number)) return 0
  return Math.max(0, Math.min(100, number))
}

function cleanSymbol(symbol = '') {
  return String(symbol).replace('.NS', '').replace('.BO', '').toUpperCase()
}

function normalizeAction(value = 'HOLD') {
  const text = String(value).toUpperCase()
  if (text.includes('SELL')) return 'SELL'
  if (text.includes('BUY')) return 'BUY'
  if (text.includes('READY')) return 'READY'
  return 'HOLD'
}

function toneForAction(action) {
  if (action === 'BUY') return 'bullish'
  if (action === 'SELL') return 'bearish'
  return 'neutral'
}

function toneIcon(tone) {
  if (tone === 'bullish') return TrendingUp
  if (tone === 'bearish') return TrendingDown
  if (tone === 'warning') return Shield
  return Activity
}

function compactSignal(signal = {}) {
  return signalKeys.reduce((snapshot, key) => {
    if (signal[key] !== null && signal[key] !== undefined && signal[key] !== '') {
      snapshot[key] = signal[key]
    }
    return snapshot
  }, {})
}

function compactOpportunity(stock = {}) {
  return {
    symbol: stock.symbol,
    fullSymbol: stock.fullSymbol,
    name: stock.name,
    price: stock.price,
    change_percent: stock.change_percent,
    score: stock.score,
    recommendation: stock.recommendation,
    momentum: stock.momentum,
    momentumScore: stock.momentumScore,
    category: stock.category,
    signal: stock.signal,
    risk: stock.risk,
    trend: stock.trend,
    rsi: stock.rsi,
    breakoutPotential: stock.breakoutPotential,
    indicators: stock.indicators,
    aiAnalysis: stock.aiAnalysis,
  }
}

function buildCopilotContext({
  activeSymbol,
  activeTimeframe,
  livePrice,
  priceChangePercent,
  volume,
  currentSignal,
  indicators,
  signalHistory,
  streamStatus,
  overallSentiment,
  sentimentScore,
  fearGreedIndex,
  trendingStocks,
  news,
}) {
  return {
    source: 'copilot',
    activeSymbol,
    activeTimeframe,
    livePrice,
    priceChangePercent,
    volume,
    streamStatus,
    currentSignal: compactSignal(currentSignal),
    indicators,
    signalHistory: signalHistory.slice(-8),
    overallSentiment,
    sentimentScore,
    fearGreedIndex,
    opportunities: trendingStocks.slice(0, 10).map(compactOpportunity),
    latestNews: news.slice(0, 6).map((item) => ({
      title: item.title,
      source: item.source,
      sentiment: item.sentiment,
      sentimentScore: item.sentimentScore,
      impact: item.impact,
      publishedAt: item.publishedAt,
    })),
    generatedAt: new Date().toISOString(),
  }
}

function fallbackIntelligence(query, context, backendText = '') {
  const signal = context.currentSignal || {}
  const opportunities = context.opportunities || []
  const top = opportunities[0]
  const symbol = cleanSymbol(signal.symbol || signal.detectedSymbol || context.activeSymbol || top?.symbol || 'MARKET')
  const action = normalizeAction(signal.signal || top?.signal || 'HOLD')
  const confidence = clampPercent(signal.confidence ?? top?.score ?? 0)
  const risk = signal.riskLevel || top?.risk || 'MODERATE'
  const trend = signal.trend || top?.trend || 'MIXED'
  const summary = backendText || `${symbol} is being assessed from active workspace intelligence. Current bias is ${action} with ${Math.round(confidence)}% confidence, ${risk} risk, and ${trend} trend context.`

  return {
    type: opportunities.length > 1 && !query.toLowerCase().includes(symbol.toLowerCase()) ? 'opportunity_ranking' : 'symbol_analysis',
    title: opportunities.length > 1 ? 'LIVE WORKSPACE INTELLIGENCE' : 'SYMBOL ANALYSIS',
    symbol,
    action,
    tone: toneForAction(action),
    summary,
    market_state: [
      { label: 'Trend', value: String(trend).toUpperCase(), tone: toneForAction(action) },
      { label: 'Risk', value: String(risk).toUpperCase(), tone: risk === 'HIGH' ? 'bearish' : risk === 'LOW' ? 'bullish' : 'warning' },
      { label: 'Stream', value: String(context.streamStatus || 'context').toUpperCase(), tone: context.streamStatus === 'connected' ? 'bullish' : 'neutral' },
    ],
    consensus: {
      bias: action,
      confidence: Math.round(confidence),
      reliability: confidence >= 72 ? 'High' : confidence >= 55 ? 'Medium' : 'Low',
      risk,
      alignment: 'Generated from the active workspace snapshot because the structured backend response was unavailable.',
    },
    meters: [
      { label: 'AI Consensus', value: confidence, tone: toneForAction(action) },
      { label: 'Risk Pressure', value: signal.riskScore ?? (risk === 'HIGH' ? 78 : risk === 'LOW' ? 24 : 52), tone: risk === 'HIGH' ? 'bearish' : 'warning' },
      { label: 'Volatility', value: signal.volatilityScore ?? 50, tone: 'neutral' },
    ],
    key_signals: (signal.reasons || []).slice(0, 4).map((reason) => ({
      label: reason,
      detail: 'Live signal reasoning',
      tone: String(reason).toLowerCase().includes('risk') ? 'warning' : toneForAction(action),
    })),
    ranked_opportunities: opportunities.slice(0, 5).map((item, index) => ({
      rank: index + 1,
      symbol: cleanSymbol(item.symbol || item.fullSymbol),
      signal: normalizeAction(item.signal || item.recommendation),
      score: Math.round(clampPercent(item.score)),
      risk: item.risk || 'MODERATE',
      momentum: item.momentum || 'MEDIUM',
      trend: item.trend || 'MIXED',
      category: item.category || 'Active',
      entry_quality: item.risk === 'HIGH' ? 'Weak until risk compresses' : item.score >= 70 ? 'Strong' : 'Selective',
      reason: item.aiAnalysis || `${item.signal || 'HOLD'} bias with ${item.risk || 'moderate'} risk`,
      tone: toneForAction(normalizeAction(item.signal || item.recommendation)),
    })),
    trade_intelligence: {
      suggested_action: action,
      entry_quality: risk === 'HIGH' ? 'Weak until risk compresses' : confidence >= 70 ? 'Strong' : 'Selective',
      risk_window: risk === 'HIGH' ? 'Elevated' : 'Controlled',
      timeframe_alignment: signal.timeframeAlignment?.label || signal.detectedTimeframe || context.activeTimeframe || 'Primary timeframe',
      entry_price: signal.entryPrice,
      stop_loss: signal.stopLoss,
      take_profit: signal.takeProfit,
    },
    forecast: [
      { label: 'Continuation', value: signal.probabilities?.continuation ?? Math.max(35, confidence - 5), suffix: '%', tone: toneForAction(action) },
      { label: 'Reversal', value: signal.probabilities?.reversal ?? signal.reversalProbability ?? Math.max(8, 100 - confidence - 18), suffix: '%', tone: 'warning' },
      { label: 'Volatility Expansion', value: signal.probabilities?.volatility_expansion ?? signal.volatilityScore ?? 50, suffix: '%', tone: 'neutral' },
    ],
    reasoning: [
      {
        title: 'Workspace reasoning',
        text: (signal.reasons || []).slice(0, 3).join(' ') || 'The assistant used live workspace state, scanner output, and current signal fields to avoid a generic answer.',
      },
    ],
    data_sources: ['workspace_context', 'websocket_signal_stream', 'active_opportunity_store'],
  }
}

function extractIntelligence(response, query, context) {
  const structured = response?.intelligence || response?.structured_response || response?.analysis
  if (structured && typeof structured === 'object') return structured
  return fallbackIntelligence(query, context, response?.response || response?.message || response?.reply || '')
}

function formatMaybeNumber(value, suffix = '') {
  if (value === null || value === undefined || value === '') return '-'
  const number = Number(value)
  if (!Number.isFinite(number)) return String(value)
  if (Math.abs(number) >= 1000) return `${number.toLocaleString(undefined, { maximumFractionDigits: 2 })}${suffix}`
  return `${number.toFixed(number < 10 && number % 1 !== 0 ? 2 : 0)}${suffix}`
}

function Badge({ children, tone = 'neutral', className = '' }) {
  return <span className={`ai-badge tone-${tone} ${className}`}>{children}</span>
}

function ConfidenceGauge({ value = 0, label = 'AI Consensus', tone = 'neutral' }) {
  const percent = clampPercent(value)
  return (
    <div className={`ai-confidence-gauge tone-${tone}`} style={{ '--gauge-value': `${percent * 3.6}deg` }}>
      <div className="ai-confidence-ring">
        <strong>{Math.round(percent)}%</strong>
        <span>{label}</span>
      </div>
    </div>
  )
}

function Meter({ item }) {
  const value = clampPercent(item.value)
  return (
    <div className={`ai-meter tone-${item.tone || 'neutral'}`}>
      <div className="ai-meter-top">
        <span>{item.label}</span>
        <strong>{Math.round(value)}{item.suffix || '%'}</strong>
      </div>
      <div className="ai-meter-track">
        <motion.span
          initial={{ width: 0 }}
          animate={{ width: `${value}%` }}
          transition={{ type: 'spring', stiffness: 120, damping: 22 }}
        />
      </div>
    </div>
  )
}

function StateTile({ item }) {
  const Icon = toneIcon(item.tone)
  return (
    <div className={`ai-state-tile tone-${item.tone || 'neutral'}`}>
      <Icon size={14} />
      <span>{item.label}</span>
      <strong>{item.value}</strong>
    </div>
  )
}

function KeySignals({ signals = [] }) {
  if (!signals.length) return null
  return (
    <div className="ai-response-section">
      <div className="ai-section-title"><Zap size={13} /> Key Signals</div>
      <div className="ai-signal-grid">
        {signals.slice(0, 6).map((signal, index) => {
          const Icon = toneIcon(signal.tone)
          return (
            <div key={`${signal.label}-${index}`} className={`ai-signal-card tone-${signal.tone || 'neutral'}`}>
              <Icon size={13} />
              <div>
                <strong>{signal.label}</strong>
                {signal.detail && <span>{signal.detail}</span>}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

function OpportunityRanking({ items = [] }) {
  if (!items.length) return null
  return (
    <div className="ai-response-section">
      <div className="ai-section-title"><BarChart3 size={13} /> Ranked Opportunities</div>
      <div className="ai-opportunity-rank-list">
        {items.slice(0, 6).map((item) => (
          <div key={`${item.rank}-${item.symbol}`} className={`ai-rank-row tone-${item.tone || toneForAction(item.signal)}`}>
            <span className="ai-rank-index mono">#{item.rank}</span>
            <div className="ai-rank-main">
              <strong>{item.symbol}</strong>
              <span>{item.reason}</span>
            </div>
            <div className="ai-rank-meta">
              <Badge tone={toneForAction(item.signal)}>{item.signal}</Badge>
              <span>{item.score}%</span>
              <small>{item.risk} RISK</small>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

function TradeIntelligence({ trade }) {
  if (!trade) return null
  const rows = [
    ['Suggested Action', trade.suggested_action],
    ['Entry Quality', trade.entry_quality],
    ['Risk Window', trade.risk_window],
    ['Timeframe Alignment', trade.timeframe_alignment],
    ['Entry', trade.entry_price],
    ['Stop', trade.stop_loss],
    ['Target', trade.take_profit],
  ].filter(([, value]) => value !== null && value !== undefined && value !== '')

  return (
    <div className="ai-response-section">
      <div className="ai-section-title"><Target size={13} /> Trade Intelligence</div>
      <div className="ai-trade-grid">
        {rows.map(([label, value]) => (
          <div key={label} className="ai-trade-cell">
            <span>{label}</span>
            <strong>{typeof value === 'number' ? formatMaybeNumber(value) : value}</strong>
          </div>
        ))}
      </div>
    </div>
  )
}

function Forecast({ forecast = [] }) {
  if (!forecast.length) return null
  return (
    <div className="ai-response-section">
      <div className="ai-section-title"><LineChart size={13} /> AI Forecast</div>
      <div className="ai-forecast-grid">
        {forecast.slice(0, 4).map((item) => (
          <div key={item.label} className={`ai-forecast-chip tone-${item.tone || 'neutral'}`}>
            <span>{item.label}</span>
            <strong>{formatMaybeNumber(item.value, item.suffix || '%')}</strong>
          </div>
        ))}
      </div>
    </div>
  )
}

function Reasoning({ panels = [] }) {
  if (!panels.length) return null
  return (
    <div className="ai-response-section">
      <div className="ai-section-title"><BrainCircuit size={13} /> AI Reasoning</div>
      <div className="ai-reasoning-list">
        {panels.slice(0, 5).map((panel, index) => (
          <details key={`${panel.title}-${index}`} className="ai-reasoning-item" open={index === 0}>
            <summary>
              <span>{panel.title}</span>
              <ChevronDown size={13} />
            </summary>
            <p>{panel.text}</p>
          </details>
        ))}
      </div>
    </div>
  )
}

function DataSources({ sources = [], latency }) {
  if (!sources.length && !latency) return null
  return (
    <div className="ai-source-row">
      {sources.slice(0, 5).map((source) => (
        <span key={source}>{String(source).replace(/_/g, ' ')}</span>
      ))}
      {latency ? <span>{latency} ms</span> : null}
    </div>
  )
}

function CopilotIntelligenceCard({ data }) {
  const action = normalizeAction(data.action || data.consensus?.bias)
  const tone = data.tone || toneForAction(action)
  const confidence = clampPercent(data.consensus?.confidence ?? data.meters?.[0]?.value)
  const state = data.market_state || []
  const meters = data.meters || []

  return (
    <article className={`ai-response-card tone-${tone}`}>
      <header className="ai-response-head">
        <div>
          <span className="ai-response-kicker mono">
            <Layers size={12} />
            {String(data.type || 'market_intelligence').replace(/_/g, ' ')}
          </span>
          <h4>{data.title || 'MARKET INTELLIGENCE'}{data.symbol ? <em>{data.symbol}</em> : null}</h4>
        </div>
        <div className="ai-response-badges">
          <Badge tone={tone} className="action">{action}</Badge>
          <Badge tone={confidence >= 70 ? 'bullish' : confidence >= 45 ? 'warning' : 'neutral'}>{Math.round(confidence)}% CONF</Badge>
        </div>
      </header>

      {data.summary && <p className="ai-response-summary">{data.summary}</p>}

      <div className="ai-response-core">
        <ConfidenceGauge value={confidence} label="Consensus" tone={tone} />
        <div className="ai-consensus-panel">
          <span className="ai-section-title"><Gauge size={13} /> AI Consensus</span>
          <div className="ai-consensus-grid">
            <div><span>Bias</span><strong>{data.consensus?.bias || action}</strong></div>
            <div><span>Reliability</span><strong>{data.consensus?.reliability || '-'}</strong></div>
            <div><span>Risk</span><strong>{data.consensus?.risk || '-'}</strong></div>
          </div>
          {data.consensus?.alignment && <p>{data.consensus.alignment}</p>}
        </div>
      </div>

      {state.length > 0 && (
        <div className="ai-state-grid">
          {state.map((item) => <StateTile key={`${item.label}-${item.value}`} item={item} />)}
        </div>
      )}

      {meters.length > 0 && (
        <div className="ai-meter-grid">
          {meters.slice(0, 4).map((item) => <Meter key={item.label} item={item} />)}
        </div>
      )}

      <KeySignals signals={data.key_signals} />
      <OpportunityRanking items={data.ranked_opportunities} />
      <TradeIntelligence trade={data.trade_intelligence} />
      <Forecast forecast={data.forecast} />
      <Reasoning panels={data.reasoning} />
      <DataSources sources={data.data_sources} latency={data.latency_ms} />
    </article>
  )
}

function ChatBubble({ msg, index }) {
  const structured = msg.role === 'assistant' && msg.intelligence
  return (
    <motion.div
      className={`chat-bubble ${msg.role} ${structured ? 'structured' : ''}`}
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ type: 'spring', stiffness: 300, damping: 25, delay: Math.min(index * 0.02, 0.12) }}
    >
      <div className="chat-bubble-header">
        {msg.role === 'assistant' ? <Cpu size={12} /> : <User size={12} />}
        <span className="mono">{msg.role === 'assistant' ? 'COPILOT' : 'YOU'}</span>
      </div>
      {structured ? <CopilotIntelligenceCard data={msg.intelligence} /> : <p>{msg.content}</p>}
    </motion.div>
  )
}

export default function AIMarketCopilot() {
  const [messages, setMessages] = useState([WELCOME_MSG])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const scrollRef = useRef(null)
  const inputRef = useRef(null)

  const backendConnected = useUIStore((state) => state.backendConnected)
  const activeSymbol = useMarketStore((state) => state.activeSymbol)
  const activeTimeframe = useMarketStore((state) => state.activeTimeframe)
  const livePrice = useMarketStore((state) => state.livePrice)
  const priceChangePercent = useMarketStore((state) => state.priceChangePercent)
  const volume = useMarketStore((state) => state.volume)
  const currentSignal = useSignalStore((state) => state.currentSignal)
  const indicators = useSignalStore((state) => state.indicators)
  const signalHistory = useSignalStore((state) => state.signalHistory)
  const streamStatus = useSignalStore((state) => state.streamStatus)
  const overallSentiment = useSentimentStore((state) => state.overallSentiment)
  const sentimentScore = useSentimentStore((state) => state.sentimentScore)
  const fearGreedIndex = useSentimentStore((state) => state.fearGreedIndex)
  const trendingStocks = useSentimentStore((state) => state.trendingStocks)
  const news = useSentimentStore((state) => state.news)

  const context = useMemo(() => buildCopilotContext({
    activeSymbol,
    activeTimeframe,
    livePrice,
    priceChangePercent,
    volume,
    currentSignal,
    indicators,
    signalHistory,
    streamStatus,
    overallSentiment,
    sentimentScore,
    fearGreedIndex,
    trendingStocks,
    news,
  }), [
    activeSymbol,
    activeTimeframe,
    livePrice,
    priceChangePercent,
    volume,
    currentSignal,
    indicators,
    signalHistory,
    streamStatus,
    overallSentiment,
    sentimentScore,
    fearGreedIndex,
    trendingStocks,
    news,
  ])

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [messages, loading])

  const handleSubmit = async (e) => {
    e.preventDefault()
    const text = input.trim()
    if (!text || loading) return

    const userMsg = { role: 'user', content: text }
    setMessages(prev => [...prev, userMsg])
    setInput('')
    setLoading(true)

    try {
      if (!backendConnected && !context.currentSignal?.signal && context.opportunities.length === 0) {
        const local = fallbackIntelligence(text, context, 'The copilot is waiting for the backend signal stream before issuing live market intelligence.')
        setMessages(prev => [...prev, { role: 'assistant', content: local.summary, intelligence: local }])
        return
      }

      const response = await sendAIChat(text, context)
      const intelligence = extractIntelligence(response, text, context)
      setMessages(prev => [...prev, {
        role: 'assistant',
        content: response?.response || intelligence.summary,
        intelligence,
      }])
    } catch {
      const local = fallbackIntelligence(text, context, 'Backend AI route is unavailable, so this response is synthesized from the live workspace state.')
      setMessages(prev => [...prev, { role: 'assistant', content: local.summary, intelligence: local }])
    } finally {
      setLoading(false)
    }
  }

  return (
    <section className="copilot-os-window institutional-copilot">
      <div className="copilot-header">
        <div className="copilot-header-left">
          <div className="copilot-avatar">
            <Sparkles size={16} />
          </div>
          <div>
            <h3>AI MARKET STRATEGIST</h3>
            <span className="copilot-status mono">
              <span className={`copilot-status-dot ${backendConnected ? 'online' : 'syncing'}`} />
              {backendConnected ? 'BACKEND INTELLIGENCE ONLINE' : 'WORKSPACE CONTEXT MODE'}
            </span>
          </div>
        </div>
        <div className="copilot-header-metrics">
          <span><Activity size={11} /> {streamStatus}</span>
          <span><Bot size={11} /> structured</span>
        </div>
      </div>

      {messages.length <= 1 && (
        <div className="copilot-quick-prompts">
          {quickPrompts.map(prompt => (
            <button key={prompt} className="quick-prompt-btn" onClick={() => { setInput(prompt); inputRef.current?.focus() }}>
              {prompt}
            </button>
          ))}
        </div>
      )}

      <div className="copilot-transcript" ref={scrollRef}>
        <AnimatePresence initial={false}>
          {messages.map((msg, i) => (
            <ChatBubble key={`${msg.role}-${i}-${msg.content.slice(0, 16)}`} msg={msg} index={i} />
          ))}
        </AnimatePresence>
        {loading && (
          <div className="chat-bubble assistant loading">
            <Loader2 size={14} className="spin" />
            <span className="mono">Aggregating signal, risk, volatility, ranking, and forecast engines...</span>
          </div>
        )}
      </div>

      <form className="copilot-form" onSubmit={handleSubmit}>
        <input
          ref={inputRef}
          value={input}
          onChange={e => setInput(e.target.value)}
          placeholder="Ask for symbol analysis, low-risk setups, market outlook..."
          disabled={loading}
        />
        <button type="submit" title="Send" disabled={loading || !input.trim()}>
          <Send size={14} />
        </button>
      </form>
    </section>
  )
}
