import { create } from 'zustand'
import {
  fetchWatchlist,
  fetchLiveSignal,
  fetchMarketNews,
  fetchOpportunities,
  checkHealth,
} from '../services/api'

const watchlistUniverse = [
  'RELIANCE.NS',
  'TCS.NS',
  'INFY.NS',
  'HDFCBANK.NS',
  'ICICIBANK.NS',
  'WIPRO.NS',
  'SBIN.NS',
  'BHARTIARTL.NS',
]

const signalSeed = {
  signal: null,
  confidence: null,
  trend: null,
  trendStrength: null,
  reasons: [],
  riskLevel: null,
  stopLoss: null,
  takeProfit: null,
  entryPrice: null,
  support: [],
  resistance: [],
  breakoutAlert: null,
  candlePatterns: [],
  momentumStrength: null,
  aiExplanation: '',
  source: 'initializing',
  updatedAt: null,
}

const indicatorSeed = {
  rsi: null,
  macd: null,
  ema20: null,
  ema50: null,
  sma200: null,
  atr: null,
  vwap: null,
  obv: null,
  bollingerBands: null,
  stochasticRsi: null,
  momentum: null,
  trendDirection: null,
  volatility: null,
  overallScore: null,
}

function isNumber(value) {
  return typeof value === 'number' && Number.isFinite(value)
}

function numberOrNull(value) {
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

function cleanSymbol(symbol = '') {
  return String(symbol).replace('.NS', '').replace('.BO', '')
}

function normalizeReasons(value) {
  if (Array.isArray(value)) return value.filter(Boolean)
  if (typeof value === 'string' && value.trim()) return [value.trim()]
  return []
}

function mergeUniqueStocks(groups) {
  const seen = new Set()
  return groups
    .flat()
    .filter(Boolean)
    .map((stock) => {
      const symbol = stock.symbol || stock.full_symbol || stock.name
      return {
        symbol: cleanSymbol(symbol),
        fullSymbol: stock.full_symbol || stock.symbol || symbol,
        name: stock.name || cleanSymbol(symbol),
        price: numberOrNull(stock.price),
        change: numberOrNull(stock.change),
        change_percent: numberOrNull(stock.change_percent ?? stock.change),
        score: numberOrNull(stock.score),
        recommendation: stock.recommendation ?? null,
        momentum: stock.momentum ?? null,
        momentumScore: numberOrNull(stock.momentum_score),
        category: stock.category ?? null,
        signal: stock.signal ?? null,
        sentiment: stock.sentiment ?? null,
        risk: stock.risk ?? null,
        trend: stock.trend ?? null,
        rsi: numberOrNull(stock.rsi),
        breakoutPotential: Boolean(stock.breakout_potential),
        indicators: stock.indicators || null,
        aiAnalysis: stock.ai_analysis || stock.aiAnalysis || '',
      }
    })
    .filter((stock) => {
      const key = stock.symbol || stock.fullSymbol
      if (!key || seen.has(key)) return false
      seen.add(key)
      return true
    })
}

export const useMarketStore = create((set, get) => ({
  activeSymbol: 'RELIANCE.NS',
  activeTimeframe: '1d',
  marketData: null,
  livePrice: null,
  priceChange: null,
  priceChangePercent: null,
  volume: null,
  watchlist: [],
  isLoading: false,

  setActiveSymbol: (symbol) => {
    set({ activeSymbol: symbol })
    get().fetchSignal()
  },
  setActiveTimeframe: (activeTimeframe) => {
    set({ activeTimeframe })
    get().fetchSignal()
  },
  setMarketData: (marketData) => set({ marketData }),
  setLivePrice: (livePrice) => set({ livePrice }),
  setWatchlist: (watchlist) => set({ watchlist }),

  fetchWatchlistData: async () => {
    const data = await fetchWatchlist(watchlistUniverse)
    if (!data?.stocks) return

    set({
      watchlist: data.stocks.map((stock) => ({
        symbol: stock.symbol,
        name: stock.name || cleanSymbol(stock.symbol),
        price: numberOrNull(stock.price),
        change: numberOrNull(stock.change_percent ?? stock.change),
        change_percent: numberOrNull(stock.change_percent ?? stock.change),
        sentiment: stock.sentiment ?? null,
        signal: stock.signal ?? null,
        updatedAt: stock.updated_at || stock.timestamp || null,
      })),
    })
  },

  fetchSignal: async () => {
    const { activeSymbol, activeTimeframe } = get()
    set({ isLoading: true })

    const data = await fetchLiveSignal(activeSymbol, activeTimeframe)
    if (!data) {
      set({ isLoading: false })
      return
    }

    set({
      livePrice: numberOrNull(data.price),
      priceChange: numberOrNull(data.change),
      priceChangePercent: numberOrNull(data.change_percent),
      volume: numberOrNull(data.volume),
      marketData: data,
      isLoading: false,
    })

    if (data.signal) {
      const signal = data.signal
      useSignalStore.getState().setCurrentSignal({
        signal: signal.signal || null,
        confidence: numberOrNull(signal.confidence),
        trend: signal.trend || null,
        trendStrength: numberOrNull(signal.trend_strength ?? signal.trendStrength),
        reasons: normalizeReasons(signal.reasons ?? signal.reason),
        riskLevel: signal.risk_level || signal.riskLevel || null,
        stopLoss: numberOrNull(signal.stop_loss ?? signal.stopLoss),
        takeProfit: numberOrNull(signal.take_profit ?? signal.takeProfit),
        entryPrice: numberOrNull(signal.entry_price ?? signal.entryPrice ?? data.price),
        support: Array.isArray(signal.support_levels) ? signal.support_levels : [],
        resistance: Array.isArray(signal.resistance_levels) ? signal.resistance_levels : [],
        breakoutAlert: signal.breakout_alert || null,
        candlePatterns: Array.isArray(signal.candle_patterns) ? signal.candle_patterns : [],
        momentumStrength: numberOrNull(signal.momentum_strength ?? signal.momentumStrength),
        aiExplanation: signal.ai_explanation || '',
        source: 'live-api',
        updatedAt: new Date().toISOString(),
      })
    }

    if (data.indicators) {
      const indicators = data.indicators
      useSignalStore.getState().setIndicators({
        rsi: numberOrNull(indicators.rsi),
        macd: indicators.macd || null,
        ema20: numberOrNull(indicators.ema20 ?? indicators.ema_20),
        ema50: numberOrNull(indicators.ema50 ?? indicators.ema_50),
        sma200: numberOrNull(indicators.sma200 ?? indicators.sma_200),
        atr: numberOrNull(indicators.atr),
        vwap: numberOrNull(indicators.vwap),
        obv: numberOrNull(indicators.obv),
        bollingerBands: indicators.bollinger_bands || indicators.bollingerBands || null,
        stochasticRsi: numberOrNull(indicators.stochastic_rsi ?? indicators.stochasticRsi),
        momentum: numberOrNull(indicators.momentum),
        trendDirection: indicators.trend_direction || indicators.trendDirection || null,
        volatility: indicators.volatility || null,
        overallScore: numberOrNull(indicators.overall_score ?? indicators.overallScore),
      })
    }
  },
}))

export const useSignalStore = create((set) => ({
  currentSignal: signalSeed,
  indicators: indicatorSeed,
  signalHistory: [],
  streamStatus: 'idle',
  lastStreamMessage: null,

  setCurrentSignal: (currentSignal) =>
    set((state) => {
      const nextSignal = { ...state.currentSignal, ...currentSignal }
      const shouldRecord = Boolean(nextSignal.signal || isNumber(nextSignal.confidence) || isNumber(nextSignal.entryPrice))

      return {
        currentSignal: nextSignal,
        signalHistory: shouldRecord
          ? [
              ...state.signalHistory.slice(-24),
              {
                time: new Date().toLocaleTimeString('en-IN', {
                  hour: '2-digit',
                  minute: '2-digit',
                  hour12: false,
                }),
                signal: nextSignal.signal,
                confidence: nextSignal.confidence,
                price: nextSignal.entryPrice,
                source: nextSignal.source,
              },
            ]
          : state.signalHistory,
      }
    }),
  setIndicators: (indicators) => set({ indicators: { ...indicatorSeed, ...indicators } }),
  setStreamStatus: (streamStatus) => set({ streamStatus }),
  addSignalTick: (signalTick) =>
    set((state) => {
      const nextSignal = { ...state.currentSignal, ...signalTick }
      const shouldRecord = Boolean(nextSignal.signal || isNumber(nextSignal.confidence) || isNumber(nextSignal.entryPrice))

      return {
        currentSignal: nextSignal,
        signalHistory: shouldRecord
          ? [
              ...state.signalHistory.slice(-24),
              {
                time: new Date().toLocaleTimeString('en-IN', {
                  hour: '2-digit',
                  minute: '2-digit',
                  hour12: false,
                }),
                signal: nextSignal.signal,
                confidence: nextSignal.confidence,
                price: nextSignal.entryPrice,
                source: nextSignal.source,
              },
            ]
          : state.signalHistory,
        lastStreamMessage: signalTick,
      }
    }),
}))

export const useSentimentStore = create((set) => ({
  overallSentiment: null,
  sentimentScore: null,
  fearGreedIndex: null,
  news: [],
  aiSummary: null,
  trendingStocks: [],
  opportunitySummary: null,
  newsLoading: false,
  opportunitiesLoading: false,
  isLoading: false,

  setOverallSentiment: (overallSentiment) => set({ overallSentiment }),
  setNews: (news) => set({ news }),
  setTrendingStocks: (trendingStocks) => set({ trendingStocks }),

  fetchNews: async () => {
    set({ newsLoading: true, isLoading: true })
    const data = await fetchMarketNews()

    if (!data) {
      set({ newsLoading: false, isLoading: false })
      return
    }

    const articles = (data.articles || []).map((article, index) => ({
      id: article.url || `${article.title}-${index}`,
      title: article.title || '',
      description: article.description || '',
      source: article.source || 'Unknown',
      sentiment: article.sentiment || null,
      sentimentScore: numberOrNull(article.sentiment_score),
      time: article.time_ago || article.published_at || '',
      publishedAt: article.published_at || '',
      impact: article.impact || null,
      url: article.url || '',
    }))

    set({
      news: articles.filter((article) => article.title),
      overallSentiment: data.sentiment?.overall ?? null,
      sentimentScore: numberOrNull(data.sentiment?.score),
      fearGreedIndex: numberOrNull(data.sentiment?.fear_greed),
      aiSummary: data.ai_summary || null,
      newsLoading: false,
      isLoading: false,
    })
  },

  fetchOpportunities: async () => {
    set({ opportunitiesLoading: true, isLoading: true })
    const data = await fetchOpportunities()

    if (!data) {
      set({ opportunitiesLoading: false, isLoading: false })
      return
    }

    const merged = mergeUniqueStocks([
      data.trending || [],
      data.breakout || [],
      data.safest || [],
      data.momentum || [],
      data.all_scanned || [],
    ])

    set({
      trendingStocks: merged,
      opportunitySummary: {
        totalScanned: numberOrNull(data.total_scanned),
        updatedAt: new Date().toISOString(),
      },
      opportunitiesLoading: false,
      isLoading: false,
    })
  },
}))

export const useBacktestStore = create((set) => ({
  results: null,
  equityCurve: [],
  monthlyReturns: [],
  setResults: (results) => set({ results }),
}))

export const useUIStore = create((set) => ({
  sidebarCollapsed: false,
  activePanel: 'dashboard',
  theme: 'dark',
  notifications: [],
  backendConnected: false,

  toggleSidebar: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
  setActivePanel: (activePanel) => set({ activePanel }),
  setBackendConnected: (backendConnected) => set({ backendConnected }),
  addNotification: (notification) =>
    set((state) => ({
      notifications: [...state.notifications, { ...notification, id: Date.now() }],
    })),
  removeNotification: (id) =>
    set((state) => ({
      notifications: state.notifications.filter((notification) => notification.id !== id),
    })),

  checkBackendAndFetch: async () => {
    const health = await checkHealth()
    if (health?.status === 'healthy') {
      set({ backendConnected: true })
      useMarketStore.getState().fetchWatchlistData()
      useMarketStore.getState().fetchSignal()
      useSentimentStore.getState().fetchNews()
      useSentimentStore.getState().fetchOpportunities()
    } else {
      set({ backendConnected: false })
    }
  },
}))
