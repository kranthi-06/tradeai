import { create } from 'zustand'

const watchlistSeed = [
  { symbol: 'RELIANCE.NS', name: 'Reliance Industries', price: 2847.5, change: 2.34, signal: 'BUY', score: 91 },
  { symbol: 'TCS.NS', name: 'Tata Consultancy', price: 3654.2, change: -0.87, signal: 'HOLD', score: 78 },
  { symbol: 'INFY.NS', name: 'Infosys', price: 1543.75, change: 1.56, signal: 'BUY', score: 84 },
  { symbol: 'HDFCBANK.NS', name: 'HDFC Bank', price: 1678.9, change: -0.23, signal: 'SELL', score: 61 },
  { symbol: 'ICICIBANK.NS', name: 'ICICI Bank', price: 1234.6, change: 3.12, signal: 'BUY', score: 88 },
  { symbol: 'WIPRO.NS', name: 'Wipro Ltd', price: 456.3, change: -1.45, signal: 'HOLD', score: 70 },
  { symbol: 'SBIN.NS', name: 'State Bank of India', price: 834.15, change: 1.89, signal: 'BUY', score: 85 },
  { symbol: 'BHARTIARTL.NS', name: 'Bharti Airtel', price: 1567.8, change: 0.67, signal: 'HOLD', score: 74 },
]

const signalSeed = {
  signal: 'BUY',
  confidence: 84,
  trend: 'BULLISH',
  trendStrength: 78,
  reasons: [
    'Bullish engulfing pattern detected on the active chart',
    'MACD crossover confirms upward momentum',
    'RSI at 62 leaves room for upside movement',
    'Volume is 2.3x above the 20-period average',
    'Positive news sentiment is reinforcing the setup',
  ],
  riskLevel: 'MODERATE',
  stopLoss: 2780,
  takeProfit: 2950,
  entryPrice: 2847.5,
  support: [2784, 2742],
  resistance: [2910, 2968],
  breakoutAlert: 'Resistance compression near 2910',
  candlePatterns: ['Bullish Engulfing', 'Higher Low'],
  momentumStrength: 82,
  source: 'dashboard',
  updatedAt: new Date().toISOString(),
}

const indicatorSeed = {
  rsi: 62.4,
  macd: { value: 12.34, signal: 8.76, histogram: 3.58 },
  ema20: 2823.45,
  ema50: 2789.12,
  sma200: 2654.3,
  atr: 45.67,
  vwap: 2841.23,
  obv: 15234567,
  bollingerBands: { upper: 2920, middle: 2845, lower: 2770 },
  stochasticRsi: 67.8,
  momentum: 34.5,
  trendDirection: 'UP',
  volatility: 'MEDIUM',
  overallScore: 74,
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

export const useMarketStore = create((set) => ({
  activeSymbol: 'RELIANCE.NS',
  activeTimeframe: '1d',
  marketData: {},
  livePrice: null,
  priceChange: 0,
  priceChangePercent: 0,
  volume: 0,
  watchlist: watchlistSeed,

  setActiveSymbol: (symbol) => set({ activeSymbol: symbol }),
  setActiveTimeframe: (activeTimeframe) => set({ activeTimeframe }),
  setMarketData: (marketData) => set({ marketData }),
  setLivePrice: (livePrice) => set({ livePrice }),
  setWatchlist: (watchlist) => set({ watchlist }),
}))

export const useSignalStore = create((set) => ({
  currentSignal: signalSeed,
  indicators: indicatorSeed,
  signalHistory: [
    { time: '09:15', signal: 'BUY', confidence: 84, price: 2847.5 },
    { time: '09:30', signal: 'BUY', confidence: 81, price: 2852.3 },
    { time: '09:45', signal: 'HOLD', confidence: 72, price: 2849.8 },
    { time: '10:00', signal: 'BUY', confidence: 86, price: 2855.1 },
    { time: '10:15', signal: 'BUY', confidence: 88, price: 2861.4 },
  ],
  streamStatus: 'idle',
  lastStreamMessage: null,

  setCurrentSignal: (currentSignal) => set({ currentSignal }),
  setIndicators: (indicators) => set({ indicators }),
  setStreamStatus: (streamStatus) => set({ streamStatus }),
  addSignalTick: (signalTick) => set((state) => ({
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

export const useSentimentStore = create((set) => ({
  overallSentiment: 'BULLISH',
  sentimentScore: 72,
  fearGreedIndex: 68,
  news: [
    { id: 1, title: 'Reliance Jio reports record Q4 subscriber additions', source: 'Economic Times', sentiment: 'positive', time: '2m ago', impact: 'HIGH' },
    { id: 2, title: 'FII inflows surge to Rs. 5,200Cr in tech sector this week', source: 'MoneyControl', sentiment: 'positive', time: '15m ago', impact: 'MEDIUM' },
    { id: 3, title: 'RBI maintains repo rate at 6.5% and signals data-driven policy', source: 'LiveMint', sentiment: 'positive', time: '32m ago', impact: 'HIGH' },
    { id: 4, title: 'Global chip shortage concerns weigh on IT sector outlook', source: 'Reuters', sentiment: 'negative', time: '1h ago', impact: 'MEDIUM' },
    { id: 5, title: 'India GDP growth forecast raised to 7.2% by World Bank', source: 'Bloomberg', sentiment: 'positive', time: '2h ago', impact: 'HIGH' },
    { id: 6, title: 'Crude oil prices drop 3%, easing inflation concerns', source: 'CNBC', sentiment: 'positive', time: '3h ago', impact: 'MEDIUM' },
  ],
  trendingStocks: [
    { symbol: 'RELIANCE', score: 92, recommendation: 'Strong Buy', momentum: 'HIGH', change: 2.34, category: 'Trending' },
    { symbol: 'ICICIBANK', score: 88, recommendation: 'Strong Buy', momentum: 'HIGH', change: 3.12, category: 'Breakout' },
    { symbol: 'SBIN', score: 85, recommendation: 'Buy', momentum: 'MEDIUM', change: 1.89, category: 'Trending' },
    { symbol: 'INFY', score: 79, recommendation: 'Buy', momentum: 'MEDIUM', change: 1.56, category: 'Safest' },
    { symbol: 'BHARTIARTL', score: 74, recommendation: 'Hold', momentum: 'LOW', change: 0.67, category: 'Safest' },
    { symbol: 'TCS', score: 62, recommendation: 'Hold', momentum: 'LOW', change: -0.87, category: 'Safest' },
  ],

  setOverallSentiment: (overallSentiment) => set({ overallSentiment }),
  setNews: (news) => set({ news }),
  setTrendingStocks: (trendingStocks) => set({ trendingStocks }),
}))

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

export const useUIStore = create((set) => ({
  sidebarCollapsed: false,
  activePanel: 'dashboard',
  theme: 'dark',
  notifications: [],
  backendConnected: false,

  toggleSidebar: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
  setActivePanel: (activePanel) => set({ activePanel }),
  setBackendConnected: (backendConnected) => set({ backendConnected }),
  addNotification: (notification) => set((state) => ({
    notifications: [...state.notifications, { ...notification, id: Date.now() }],
  })),
  removeNotification: (id) => set((state) => ({
    notifications: state.notifications.filter((notification) => notification.id !== id),
  })),
}))
