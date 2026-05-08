import { create } from 'zustand'
import {
  fetchWatchlist, fetchLiveSignal, fetchIndicators,
  fetchMarketNews, fetchOpportunities, fetchSentiment,
  checkHealth,
} from '../services/api'

// ===== FALLBACK SEED DATA (used when backend is offline) =====

const watchlistSeed = [
  { symbol: 'RELIANCE.NS', name: 'Reliance Industries', price: 0, change: 0, change_percent: 0, signal: '—', score: 0 },
  { symbol: 'TCS.NS', name: 'Tata Consultancy', price: 0, change: 0, change_percent: 0, signal: '—', score: 0 },
  { symbol: 'INFY.NS', name: 'Infosys', price: 0, change: 0, change_percent: 0, signal: '—', score: 0 },
  { symbol: 'HDFCBANK.NS', name: 'HDFC Bank', price: 0, change: 0, change_percent: 0, signal: '—', score: 0 },
  { symbol: 'ICICIBANK.NS', name: 'ICICI Bank', price: 0, change: 0, change_percent: 0, signal: '—', score: 0 },
  { symbol: 'WIPRO.NS', name: 'Wipro Ltd', price: 0, change: 0, change_percent: 0, signal: '—', score: 0 },
  { symbol: 'SBIN.NS', name: 'State Bank of India', price: 0, change: 0, change_percent: 0, signal: '—', score: 0 },
  { symbol: 'BHARTIARTL.NS', name: 'Bharti Airtel', price: 0, change: 0, change_percent: 0, signal: '—', score: 0 },
]

const signalSeed = {
  signal: 'HOLD',
  confidence: 0,
  trend: 'NEUTRAL',
  trendStrength: 0,
  reasons: ['Connecting to AI engine...'],
  riskLevel: 'MODERATE',
  stopLoss: 0,
  takeProfit: 0,
  entryPrice: 0,
  support: [],
  resistance: [],
  breakoutAlert: '',
  candlePatterns: [],
  momentumStrength: 0,
  source: 'initializing',
  updatedAt: new Date().toISOString(),
}

const indicatorSeed = {
  rsi: 50,
  macd: { value: 0, signal: 0, histogram: 0 },
  ema20: 0,
  ema50: 0,
  sma200: 0,
  atr: 0,
  vwap: 0,
  obv: 0,
  bollingerBands: { upper: 0, middle: 0, lower: 0 },
  stochasticRsi: 50,
  momentum: 0,
  trendDirection: 'SIDEWAYS',
  volatility: 'MEDIUM',
  overallScore: 50,
}

function buildEquityCurve() {
  return Array.from({ length: 60 }, (_, i) => {
    const drift = i * 620
    const wave = Math.sin(i / 4) * 3200
    const benchmarkWave = Math.sin(i / 5) * 1800
    return {
      day: i + 1,
      equity: Math.round(100000 + drift + wave),
      benchmark: Math.round(100000 + i * 250 + benchmarkWave),
    }
  })
}

// ===== MARKET STORE (with live data fetching) =====

export const useMarketStore = create((set, get) => ({
  activeSymbol: 'RELIANCE.NS',
  activeTimeframe: '1d',
  marketData: {},
  livePrice: null,
  priceChange: 0,
  priceChangePercent: 0,
  volume: 0,
  watchlist: watchlistSeed,
  isLoading: false,

  setActiveSymbol: (symbol) => {
    set({ activeSymbol: symbol })
    // Auto-fetch signal when symbol changes
    get().fetchSignal()
  },
  setActiveTimeframe: (activeTimeframe) => {
    set({ activeTimeframe })
    get().fetchSignal()
  },
  setMarketData: (marketData) => set({ marketData }),
  setLivePrice: (livePrice) => set({ livePrice }),
  setWatchlist: (watchlist) => set({ watchlist }),

  /** Fetch live watchlist data from backend */
  fetchWatchlistData: async () => {
    const symbols = get().watchlist.map((s) => s.symbol)
    const data = await fetchWatchlist(symbols)
    if (data?.stocks) {
      set({
        watchlist: data.stocks.map((s) => ({
          symbol: s.symbol,
          name: s.symbol.replace('.NS', '').replace('.BO', ''),
          price: s.price || 0,
          change: s.change_percent || 0,
          change_percent: s.change_percent || 0,
          signal: '—',
          score: 0,
        })),
      })
    }
  },

  /** Fetch live signal for active symbol */
  fetchSignal: async () => {
    const { activeSymbol, activeTimeframe } = get()
    set({ isLoading: true })
    const data = await fetchLiveSignal(activeSymbol, activeTimeframe)
    if (data) {
      set({
        livePrice: data.price,
        priceChange: data.change,
        priceChangePercent: data.change_percent,
        marketData: data,
        isLoading: false,
      })

      // Update signal store
      if (data.signal) {
        const sig = data.signal
        useSignalStore.getState().setCurrentSignal({
          signal: sig.signal || 'HOLD',
          confidence: sig.confidence || 0,
          trend: sig.trend || 'NEUTRAL',
          trendStrength: sig.trend_strength || 0,
          reasons: sig.reasons || sig.reason || [],
          riskLevel: sig.risk_level || 'MODERATE',
          stopLoss: sig.stop_loss || 0,
          takeProfit: sig.take_profit || 0,
          entryPrice: sig.entry_price || data.price || 0,
          support: sig.support_levels || [],
          resistance: sig.resistance_levels || [],
          breakoutAlert: sig.breakout_alert || '',
          candlePatterns: sig.candle_patterns || [],
          momentumStrength: sig.momentum_strength || 0,
          aiExplanation: sig.ai_explanation || '',
          source: 'live-api',
          updatedAt: new Date().toISOString(),
        })
      }

      // Update indicators
      if (data.indicators) {
        const ind = data.indicators
        useSignalStore.getState().setIndicators({
          rsi: ind.rsi || 50,
          macd: ind.macd || { value: 0, signal: 0, histogram: 0 },
          ema20: ind.ema20 || ind.ema_20 || 0,
          ema50: ind.ema50 || ind.ema_50 || 0,
          sma200: ind.sma200 || ind.sma_200 || 0,
          atr: ind.atr || 0,
          vwap: ind.vwap || 0,
          obv: ind.obv || 0,
          bollingerBands: ind.bollinger_bands || ind.bollingerBands || { upper: 0, middle: 0, lower: 0 },
          stochasticRsi: ind.stochastic_rsi || ind.stochasticRsi || 50,
          momentum: ind.momentum || 0,
          trendDirection: ind.trend_direction || ind.trendDirection || 'SIDEWAYS',
          volatility: ind.volatility || 'MEDIUM',
          overallScore: ind.overall_score || ind.overallScore || 50,
        })
      }
    } else {
      set({ isLoading: false })
    }
  },
}))

// ===== SIGNAL STORE =====

export const useSignalStore = create((set) => ({
  currentSignal: signalSeed,
  indicators: indicatorSeed,
  signalHistory: [],
  streamStatus: 'idle',
  lastStreamMessage: null,

  setCurrentSignal: (currentSignal) =>
    set((state) => ({
      currentSignal: { ...state.currentSignal, ...currentSignal },
      signalHistory: [
        ...state.signalHistory.slice(-24),
        {
          time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false }),
          signal: currentSignal.signal || state.currentSignal.signal,
          confidence: currentSignal.confidence ?? state.currentSignal.confidence,
          price: currentSignal.entryPrice ?? state.currentSignal.entryPrice,
        },
      ],
    })),
  setIndicators: (indicators) => set({ indicators }),
  setStreamStatus: (streamStatus) => set({ streamStatus }),
  addSignalTick: (signalTick) =>
    set((state) => ({
      currentSignal: { ...state.currentSignal, ...signalTick },
      signalHistory: [
        ...state.signalHistory.slice(-24),
        {
          time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false }),
          signal: signalTick.signal || state.currentSignal.signal,
          confidence: signalTick.confidence ?? state.currentSignal.confidence,
          price: signalTick.entryPrice ?? state.currentSignal.entryPrice,
        },
      ],
      lastStreamMessage: signalTick,
    })),
}))

// ===== SENTIMENT STORE (with live data fetching) =====

export const useSentimentStore = create((set, get) => ({
  overallSentiment: 'NEUTRAL',
  sentimentScore: 50,
  fearGreedIndex: 50,
  news: [],
  aiSummary: null,
  trendingStocks: [],
  isLoading: false,

  setOverallSentiment: (overallSentiment) => set({ overallSentiment }),
  setNews: (news) => set({ news }),
  setTrendingStocks: (trendingStocks) => set({ trendingStocks }),

  /** Fetch live news + sentiment from backend */
  fetchNews: async () => {
    set({ isLoading: true })
    const data = await fetchMarketNews()
    if (data) {
      const articles = (data.articles || []).map((a, i) => ({
        id: i + 1,
        title: a.title || '',
        description: a.description || '',
        source: a.source || 'Unknown',
        sentiment: a.sentiment || 'neutral',
        time: a.time_ago || a.published_at || 'recently',
        impact: a.impact || 'MEDIUM',
        url: a.url || '',
      }))

      set({
        news: articles,
        overallSentiment: data.sentiment?.overall || 'NEUTRAL',
        sentimentScore: data.sentiment?.score || 50,
        fearGreedIndex: data.sentiment?.fear_greed || 50,
        aiSummary: data.ai_summary || null,
        isLoading: false,
      })
    } else {
      set({ isLoading: false })
    }
  },

  /** Fetch trending/opportunity stocks from backend */
  fetchOpportunities: async () => {
    const data = await fetchOpportunities()
    if (data) {
      const trending = [...(data.trending || []), ...(data.momentum || [])].slice(0, 8)
      set({
        trendingStocks: trending.map((s) => ({
          symbol: s.symbol,
          score: s.score || 0,
          recommendation: s.recommendation || 'Hold',
          momentum: s.momentum || 'LOW',
          change: s.change_percent || 0,
          category: s.category || 'Active',
          price: s.price || 0,
          signal: s.signal || 'HOLD',
          rsi: s.rsi || 50,
          trend: s.trend || 'SIDEWAYS',
        })),
      })
    }
  },
}))

// ===== BACKTEST STORE =====

export const useBacktestStore = create((set) => ({
  results: {
    winRate: 72.4,
    totalTrades: 347,
    profitFactor: 2.31,
    sharpeRatio: 1.87,
    maxDrawdown: -8.4,
    roi: 34.7,
    avgWin: 2.8,
    avgLoss: -1.2,
    bestTrade: 12.4,
    worstTrade: -5.6,
    consecutiveWins: 8,
    consecutiveLosses: 3,
  },
  equityCurve: buildEquityCurve(),
  monthlyReturns: [
    { month: 'Jan', return: 4.2 },
    { month: 'Feb', return: -1.3 },
    { month: 'Mar', return: 6.8 },
    { month: 'Apr', return: 2.1 },
    { month: 'May', return: -0.7 },
    { month: 'Jun', return: 5.4 },
    { month: 'Jul', return: 3.2 },
    { month: 'Aug', return: -2.1 },
    { month: 'Sep', return: 7.6 },
    { month: 'Oct', return: 1.9 },
    { month: 'Nov', return: 4.5 },
    { month: 'Dec', return: 3.1 },
  ],

  setResults: (results) => set({ results }),
}))

// ===== UI STORE =====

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

  /** Check backend health and auto-fetch data if connected */
  checkBackendAndFetch: async () => {
    const health = await checkHealth()
    if (health?.status === 'healthy') {
      set({ backendConnected: true })
      // Kick off live data fetching
      useMarketStore.getState().fetchWatchlistData()
      useMarketStore.getState().fetchSignal()
      useSentimentStore.getState().fetchNews()
      useSentimentStore.getState().fetchOpportunities()
    } else {
      set({ backendConnected: false })
    }
  },
}))
