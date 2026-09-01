import { create } from 'zustand'
import { persist } from 'zustand/middleware'
import {
  fetchWatchlist,
  fetchLiveSignal,
  fetchMarketNews,
  fetchOpportunities,
  checkHealth,
} from '../services/api'
import { normalizeSignalPayload } from '../services/normalizers'
import { THEME_IDS } from '../theme/themes'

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
  reliability: null,
  volatilityScore: null,
  riskScore: null,
  reversalProbability: null,
  breakoutProbability: null,
  analysisQuality: null,
  marketRegime: null,
  strategyMode: null,
  strategyName: null,
  timeframeAlignment: null,
  multiTimeframe: null,
  marketSession: null,
  signalPersistence: null,
  contextMemory: null,
  learning: null,
  calibration: null,
  probabilities: null,
  scenarioSimulation: null,
  consensus: null,
  riskAdjusted: null,
  qualityTier: null,
  portfolioIntelligence: null,
  confidenceDistribution: null,
  marketNarrative: null,
  opportunityRanking: null,
  globalRisk: null,
  tradeLifecycle: null,
  entryTiming: null,
  exitIntelligence: null,
  tradeMonitoring: null,
  stopIntelligence: null,
  positionSizing: null,
  alertPriority: null,
  executionQuality: null,
  tradeAdaptation: null,
  holdManagement: null,
  adaptiveTradeMemory: null,
  crossMarketIntelligence: null,
  strategicMarketNarrative: null,
  autonomousResearch: null,
  longHorizonIntelligence: null,
  strategicEnvironment: null,
  strategyEnvironmentMatch: null,
  institutionalMarketState: null,
  autonomousMarketMemory: null,
  strategicPlan: null,
  globalRiskAwareness: null,
  narrativeConfidence: null,
  autonomousSummaries: null,
  longTermSelfEvaluation: null,
  specializedAgents: null,
  agentOrchestration: null,
  internalConsensus: null,
  hierarchicalCognition: null,
  cognitiveConflicts: null,
  autonomousDebate: null,
  uncertaintyIntelligence: null,
  cognitiveMemory: null,
  selfReflection: null,
  agentAdaptation: null,
  strategicConsensus: null,
  cognitiveDiagnostics: null,
  cognitiveDecision: null,
  futureStateSimulation: null,
  probabilisticWorldModel: null,
  scenarioBranches: null,
  counterfactuals: null,
  chainReactionIntelligence: null,
  strategicForecast: null,
  simulationCouncil: null,
  strategicResilience: null,
  futureConfidenceMap: null,
  predictiveMemory: null,
  macroEventAnticipation: null,
  strategicInstability: null,
  strategicForesight: null,
  futureAdaptation: null,
  metaCognitiveReasoning: null,
  selfEvolvingAgents: null,
  architectureAdaptation: null,
  emergentBehavior: null,
  recursiveOptimization: null,
  selfReflectionV2: null,
  reasoningExperiments: null,
  cognitiveTopology: null,
  intelligenceEvolutionTracking: null,
  cognitiveResilience: null,
  emergentSynthesis: null,
  longHorizonCognitiveAdaptation: null,
  intelligenceGovernance: null,
  selfEvolutionDiagnostics: null,
  distributedIntelligence: null,
  collectiveStrategicMemory: null,
  federatedLearning: null,
  ecosystemAdaptation: null,
  distributedAgentCollaboration: null,
  collectiveUncertainty: null,
  collaborativeSimulation: null,
  intelligenceReputation: null,
  distributedGovernance: null,
  ecosystemAnalytics: null,
  discoveryPropagation: null,
  federatedTopology: null,
  collectiveMarketIntelligence: null,
  distributedResilience: null,
  collectiveDiagnostics: null,
  strategicCivilizations: null,
  doctrineEvolution: null,
  ideologicalIntelligence: null,
  civilizationMemory: null,
  civilizationCompetition: null,
  civilizationGovernance: null,
  longHorizonCivilization: null,
  metaStrategicEcosystem: null,
  civilizationForecasts: null,
  strategicIdentities: null,
  civilizationNarratives: null,
  civilizationBalance: null,
  doctrineExperiments: null,
  civilizationResilience: null,
  civilizationDiagnostics: null,
  syntheticEconomicWorld: null,
  syntheticMarkets: null,
  civilizationEconomies: null,
  economicDoctrineSimulation: null,
  syntheticMacroEvents: null,
  marketEcology: null,
  civilizationEconomicMemory: null,
  syntheticRealityForecast: null,
  economicGovernance: null,
  emergentFinancialSocieties: null,
  civilizationScaleSimulation: null,
  syntheticEconomicNarratives: null,
  syntheticStressTests: null,
  syntheticAdaptiveEvolution: null,
  syntheticRealityDiagnostics: null,
  economicMultiverse: null,
  alternateFinancialRealities: null,
  universeMarketPhysics: null,
  comparativeCivilizationEvolution: null,
  universalStrategicLaws: null,
  metaEconomicSimulation: null,
  universeLifecycle: null,
  multiverseMemory: null,
  universeExperiments: null,
  multiverseGovernance: null,
  crossUniverseForecast: null,
  multiverseNarratives: null,
  strategicTranscendence: null,
  realityAdaptation: null,
  multiverseDiagnostics: null,
  ontologicalRealities: null,
  conceptualUniverseEvolution: null,
  foundationalLaws: null,
  postEconomicCognition: null,
  ontologicalCivilizations: null,
  metaCognitiveUniverseAnalysis: null,
  conceptualMutations: null,
  abstractStrategicEntities: null,
  ontologyConflicts: null,
  transcendentLaws: null,
  metaRealitySimulation: null,
  conceptualAdaptation: null,
  ontologicalMemory: null,
  postParadigmGovernance: null,
  ontologicalDiagnostics: null,
  validation: null,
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
  buyScore: null,
  sellScore: null,
  symbol: null,
  detectedSymbol: null,
  detectedAmount: null,
  detectedTimeframe: null,
  chartDetected: false,
  chartArea: null,
  chartAreaConfidence: null,
  candleCount: null,
  activeWindowTitle: null,
  capturedWindowTitle: null,
  monitorSource: null,
  sourceKind: null,
  captureFps: null,
  processingLatencyMs: null,
  websocketLatencyMs: null,
  streamFrameAgeMs: null,
  inferenceLatencyMs: null,
  captureLatencyMs: null,
  ocrLatencyMs: null,
  ocrConfidence: null,
  processedFrameCount: null,
  yoloSkipped: false,
  yoloDevice: null,
  roiReused: false,
  adaptiveIntervalMs: null,
  droppedFrameCount: null,
  skippedFrameCount: null,
  inactiveFrameCount: null,
  frameQueueDepth: null,
  frameActivityScore: null,
  idleMode: false,
  frameSkipReason: null,
  performanceMode: null,
  wsQueueDepth: null,
  wsDroppedMessages: null,
  symbolConfidence: null,
  timeframeConfidence: null,
  priceExtractionConfidence: null,
  validationDebug: null,
  liquidityZones: [],
  trendIntelligence: null,
  backendHealth: null,
  lastFrameTimestamp: null,
  lastProcessedFrameTimestamp: null,
  sourceDebug: {},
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

function safeParse(json, fallback) {
  try {
    return JSON.parse(json)
  } catch (_error) {
    return fallback
  }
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
    if (!activeSymbol) {
      set({ isLoading: false })
      return
    }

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
      useSignalStore.getState().setCurrentSignal({
        ...normalizeSignalPayload({ ...data, signal_payload: data.signal, vision: data.vision || {} }),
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

// ─── Shallow compare key trading fields to skip no-op updates ───
function signalChanged(prev, next) {
  return prev.signal !== next.signal
    || prev.confidence !== next.confidence
    || prev.detectedSymbol !== next.detectedSymbol
    || prev.trend !== next.trend
    || prev.riskLevel !== next.riskLevel
    || prev.entryPrice !== next.entryPrice
    || prev.reliability !== next.reliability
    || prev.processedFrameCount !== next.processedFrameCount
    || prev.captureFps !== next.captureFps
    || prev.processingLatencyMs !== next.processingLatencyMs
    || prev.websocketLatencyMs !== next.websocketLatencyMs
    || prev.skippedFrameCount !== next.skippedFrameCount
    || prev.idleMode !== next.idleMode
}

let _signalTickTimer = null
let _pendingTick = null
const SIGNAL_DEBOUNCE_MS = 150

export const useSignalStore = create((set, get) => ({
  currentSignal: signalSeed,
  indicators: indicatorSeed,
  signalHistory: [],
  streamStatus: 'idle',
  lastStreamMessage: null,
  _lastHistorySignal: null,

  setCurrentSignal: (incoming) =>
    set((state) => {
      const nextSignal = { ...state.currentSignal, ...incoming }
      if (!signalChanged(state.currentSignal, nextSignal)) return state
      const dirChanged = state._lastHistorySignal !== nextSignal.signal
      const shouldRecord = dirChanged && Boolean(nextSignal.signal)
      return {
        currentSignal: nextSignal,
        _lastHistorySignal: shouldRecord ? nextSignal.signal : state._lastHistorySignal,
        signalHistory: shouldRecord
          ? [...state.signalHistory.slice(-14), { time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false }), signal: nextSignal.signal, confidence: nextSignal.confidence, price: nextSignal.entryPrice, symbol: nextSignal.detectedSymbol || nextSignal.symbol, source: nextSignal.source, updatedAt: nextSignal.updatedAt }]
          : state.signalHistory,
      }
    }),
  setIndicators: (indicators) => set({ indicators: { ...indicatorSeed, ...indicators } }),
  setStreamStatus: (streamStatus) => {
    if (get().streamStatus === streamStatus) return
    set({ streamStatus })
  },
  resetSignal: () => set({ currentSignal: { ...signalSeed }, indicators: { ...indicatorSeed }, signalHistory: [], lastStreamMessage: null, _lastHistorySignal: null }),
  addSignalTick: (signalTick) => {
    _pendingTick = signalTick
    if (_signalTickTimer) return
    _signalTickTimer = setTimeout(() => {
      _signalTickTimer = null
      const tick = _pendingTick
      _pendingTick = null
      if (!tick) return
      set((state) => {
        const nextSignal = { ...state.currentSignal, ...tick }
        if (!signalChanged(state.currentSignal, nextSignal)) return { lastStreamMessage: tick }
        const dirChanged = state._lastHistorySignal !== nextSignal.signal
        const shouldRecord = dirChanged && Boolean(nextSignal.signal)
        return {
          currentSignal: nextSignal,
          _lastHistorySignal: shouldRecord ? nextSignal.signal : state._lastHistorySignal,
          signalHistory: shouldRecord
            ? [...state.signalHistory.slice(-14), { time: new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: false }), signal: nextSignal.signal, confidence: nextSignal.confidence, price: nextSignal.entryPrice, symbol: nextSignal.detectedSymbol || nextSignal.symbol, source: nextSignal.source, updatedAt: nextSignal.updatedAt }]
            : state.signalHistory,
          lastStreamMessage: tick,
        }
      })
    }, SIGNAL_DEBOUNCE_MS)
  },
}))

export const useSentimentStore = create((set) => ({
  overallSentiment: null, sentimentScore: null, fearGreedIndex: null, news: [], aiSummary: null,
  trendingStocks: [], opportunitySummary: null, newsLoading: false, opportunitiesLoading: false, isLoading: false, newsError: null,
  setOverallSentiment: (overallSentiment) => set({ overallSentiment }),
  setNews: (news) => set({ news }),
  setTrendingStocks: (trendingStocks) => set({ trendingStocks }),
  fetchNews: async () => {
    set({ newsLoading: true, isLoading: true, newsError: null })
    const data = await fetchMarketNews()
    if (!data) { set({ newsLoading: false, isLoading: false, newsError: 'Connection unavailable. Backend OFFLINE' }); return }
    const articles = (data.articles || []).map((article, index) => ({ id: article.url || `${article.title}-${index}`, title: article.title || '', description: article.description || '', source: article.source || 'Unknown', sentiment: article.sentiment || null, sentimentScore: numberOrNull(article.sentiment_score), time: article.time_ago || article.published_at || '', publishedAt: article.published_at || '', impact: article.impact || null, url: article.url || '' }))
    set({ news: articles.filter((a) => a.title), overallSentiment: data.sentiment?.overall ?? null, sentimentScore: numberOrNull(data.sentiment?.score), fearGreedIndex: numberOrNull(data.sentiment?.fear_greed), aiSummary: data.ai_summary || null, newsLoading: false, isLoading: false, newsError: null })
  },
  fetchOpportunities: async () => {
    set({ opportunitiesLoading: true, isLoading: true })
    const data = await fetchOpportunities()
    if (!data) { set({ opportunitiesLoading: false, isLoading: false }); return }
    const merged = mergeUniqueStocks([data.trending || [], data.breakout || [], data.safest || [], data.momentum || [], data.all_scanned || []])
    set({ trendingStocks: merged, opportunitySummary: { totalScanned: numberOrNull(data.total_scanned), updatedAt: new Date().toISOString() }, opportunitiesLoading: false, isLoading: false })
  },
}))

export const useBacktestStore = create((set) => ({
  results: null, equityCurve: [], monthlyReturns: [],
  setResults: (results) => set({ results }),
}))

export const useUIStore = create((set) => ({
  sidebarCollapsed: false, activePanel: 'dashboard', theme: 'dark', notifications: [], backendConnected: false,
  toggleSidebar: () => set((state) => ({ sidebarCollapsed: !state.sidebarCollapsed })),
  setActivePanel: (activePanel) => set({ activePanel }),
  setBackendConnected: (backendConnected) => set({ backendConnected }),
  addNotification: (notification) => set((state) => ({ notifications: [...state.notifications, { ...notification, id: Date.now() }] })),
  removeNotification: (id) => set((state) => ({ notifications: state.notifications.filter((n) => n.id !== id) })),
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

const defaultWindows = [
  {
    id: 'chart-RELIANCE.NS',
    type: 'chart',
    title: 'RELIANCE.NS / TradingView',
    symbol: 'RELIANCE.NS',
    x: 24,
    y: 72,
    width: 760,
    height: 520,
    z: 10,
    minimized: false,
  },
  {
    id: 'neural-feed',
    type: 'signals',
    title: 'Neural Signal Feed',
    x: 812,
    y: 72,
    width: 420,
    height: 520,
    z: 11,
    minimized: false,
    maximized: false,
  },
  {
    id: 'watchlist-matrix',
    type: 'watchlist',
    title: 'Liquidity Matrix',
    x: 24,
    y: 616,
    width: 520,
    height: 330,
    z: 9,
    minimized: false,
  },
  {
    id: 'opportunity-radar',
    type: 'opportunities',
    title: 'Opportunity Radar',
    x: 568,
    y: 616,
    width: 664,
    height: 330,
    z: 8,
    minimized: false,
    maximized: false,
  },
]

function clampWindowPosition(windowPatch) {
  const maxX = Math.max(0, window.innerWidth - 220)
  const maxY = Math.max(48, window.innerHeight - 120)
  return {
    ...windowPatch,
    x: Math.min(Math.max(0, windowPatch.x), maxX),
    y: Math.min(Math.max(48, windowPatch.y), maxY),
  }
}

const defaultPanels = [
  { id: 'watchlist-panel', type: 'watchlist', title: 'Watchlist Panel', x: 36, y: 96, width: 360, height: 360, z: 60, minimized: true, dock: 'left' },
  { id: 'live-news-panel', type: 'news', title: 'Live News Panel', x: 420, y: 96, width: 420, height: 360, z: 61, minimized: true, dock: null },
  { id: 'ai-assistant-panel', type: 'assistant', title: 'AI Assistant Panel', x: 860, y: 96, width: 380, height: 360, z: 62, minimized: true, dock: 'right' },
  { id: 'alert-center-panel', type: 'alerts', title: 'Alert Center', x: 36, y: 474, width: 360, height: 280, z: 63, minimized: true, dock: 'left' },
  { id: 'market-depth-panel', type: 'depth', title: 'Market Depth', x: 420, y: 474, width: 360, height: 280, z: 64, minimized: true, dock: null },
  { id: 'pattern-panel', type: 'patterns', title: 'Pattern Detection', x: 796, y: 474, width: 360, height: 280, z: 65, minimized: true, dock: null },
  { id: 'terminal-console-panel', type: 'console', title: 'Terminal Console', x: 1170, y: 474, width: 360, height: 280, z: 66, minimized: true, dock: 'bottom' },
  { id: 'ai-chat-panel', type: 'chat', title: 'AI Chat', x: 1244, y: 96, width: 360, height: 360, z: 67, minimized: true, dock: 'right' },
  { id: 'trade-exec-panel', type: 'execution', title: 'Trade Execution', x: 1244, y: 474, width: 360, height: 280, z: 68, minimized: true, dock: 'right' },
  { id: 'system-monitor-panel', type: 'monitor', title: 'System Monitor', x: 860, y: 860, width: 360, height: 220, z: 69, minimized: true, dock: 'bottom' },
]

function getBaseWorkspaceSnapshot(state) {
  return {
    windows: state.windows,
    panels: state.panels,
    nextZ: state.nextZ,
    activeWindowId: state.activeWindowId,
    activePanelId: state.activePanelId,
    themeId: state.themeId,
    mode: state.mode,
    sidebar: state.sidebar,
  }
}

const defaultWorkspacePresets = {
  scalping: {
    id: 'scalping',
    name: 'Scalping Workspace',
    layout: {
      windows: defaultWindows,
      panels: defaultPanels,
      nextZ: 20,
      activeWindowId: 'neural-feed',
      activePanelId: null,
      themeId: 'neural-blue',
      mode: 'default',
      sidebar: { collapsed: false, compact: false, pinned: true, autoHide: false, floating: false },
    },
  },
}

export const useOSStore = create(
  persist(
    (set, get) => ({
      windows: defaultWindows,
      panels: defaultPanels,
      nextZ: 20,
      activeWindowId: 'neural-feed',
      activePanelId: null,
      visionDocked: true,
      themeId: 'neural-blue',
      themePreviewId: null,
      mode: 'default',
      sidebar: { collapsed: false, compact: false, pinned: true, autoHide: false, floating: false },
      commandPaletteOpen: false,
      workspacePresets: defaultWorkspacePresets,
      activeWorkspaceId: 'scalping',

      focusWindow: (id) =>
        set((state) => {
          const nextZ = state.nextZ + 1
          return {
            nextZ,
            activeWindowId: id,
            windows: state.windows.map((item) =>
              item.id === id ? { ...item, z: nextZ, minimized: false } : item
            ),
          }
        }),

      saveWorkspace: (id, name) =>
        set((state) => {
          const currentLayout = getBaseWorkspaceSnapshot(state)
          return {
            workspacePresets: {
              ...state.workspacePresets,
              [id]: { id, name, layout: currentLayout }
            }
          }
        }),

      loadWorkspace: (id) =>
        set((state) => {
          const preset = state.workspacePresets[id]
          if (!preset) return state
          return {
            ...preset.layout,
            activeWorkspaceId: id,
            nextZ: preset.layout.nextZ || state.nextZ,
          }
        }),

      deleteWorkspace: (id) =>
        set((state) => {
          if (id === 'scalping') return state // Prevent deleting default
          const nextPresets = { ...state.workspacePresets }
          delete nextPresets[id]
          return { workspacePresets: nextPresets }
        }),

      resetWorkspace: () =>
        set((state) => {
          const preset = state.workspacePresets[state.activeWorkspaceId] || defaultWorkspacePresets.scalping
          return { ...preset.layout, nextZ: preset.layout.nextZ || state.nextZ }
        }),

      focusPanel: (id) =>
        set((state) => {
          const nextZ = state.nextZ + 1
          return {
            nextZ,
            activePanelId: id,
            panels: state.panels.map((item) =>
              item.id === id ? { ...item, z: nextZ, minimized: false } : item
            ),
          }
        }),

      spawnWindow: (type, payload = {}) =>
        set((state) => {
          const liveSymbol = useSignalStore.getState().currentSignal.detectedSymbol || useSignalStore.getState().currentSignal.symbol
          const marketSymbol = useMarketStore.getState().activeSymbol
          const symbol = payload.symbol || liveSymbol || marketSymbol || 'RELIANCE.NS'
          const id = payload.id || `${type}-${symbol}-${Date.now()}`
          const existing = state.windows.find((item) => item.id === id)
          if (existing) {
            const nextZ = state.nextZ + 1
            return {
              nextZ,
              activeWindowId: id,
              windows: state.windows.map((item) =>
                item.id === id ? { ...item, z: nextZ, minimized: false } : item
              ),
            }
          }

          const nextZ = state.nextZ + 1
          const offset = state.windows.length * 22
          const titleByType = {
            chart: `${symbol} / TradingView`,
            signals: 'Neural Signal Feed',
            watchlist: 'Liquidity Matrix',
            opportunities: 'Opportunity Radar',
            copilot: 'AI Execution Copilot',
            scanner: 'Alpha Hunter — AI Scanner',
            sentiment: 'Sentiment Engine',
            terminal: 'Trade Terminal',
            news: 'News Intelligence',
          }
          const nextWindow = clampWindowPosition({
            id,
            type,
            title: payload.title || titleByType[type] || 'Market Instance',
            symbol,
            x: payload.x ?? 72 + offset,
            y: payload.y ?? 96 + offset,
            width: payload.width ?? (type === 'chart' ? 780 : 430),
            height: payload.height ?? (type === 'chart' ? 520 : 460),
            z: nextZ,
            minimized: false,
            maximized: false,
            meta: payload.meta || null,
          })

          return {
            nextZ,
            activeWindowId: id,
            windows: [...state.windows, nextWindow],
          }
        }),

      updateWindow: (id, patch) =>
        set((state) => ({
          windows: state.windows.map((item) =>
            item.id === id ? { ...item, ...patch } : item
          ),
        })),

      updatePanel: (id, patch) =>
        set((state) => ({
          panels: state.panels.map((item) =>
            item.id === id ? { ...item, ...patch } : item
          ),
        })),

      minimizeWindow: (id) =>
        set((state) => ({
          windows: state.windows.map((item) =>
            item.id === id ? { ...item, minimized: true, maximized: false } : item
          ),
          activeWindowId: state.activeWindowId === id ? null : state.activeWindowId,
        })),

      maximizeWindow: (id) =>
        set((state) => {
          const nextZ = state.nextZ + 1;
          return {
            nextZ,
            activeWindowId: id,
            windows: state.windows.map((item) =>
              item.id === id ? { ...item, minimized: false, maximized: true, z: nextZ } : item
            ),
          }
        }),

      restoreWindow: (id) =>
        set((state) => {
          const nextZ = state.nextZ + 1;
          return {
            nextZ,
            activeWindowId: id,
            windows: state.windows.map((item) =>
              item.id === id ? { ...item, minimized: false, maximized: false, z: nextZ } : item
            ),
          }
        }),

      closeWindow: (id) =>
        set((state) => ({
          windows: state.windows.filter((item) => item.id !== id),
          activeWindowId: state.activeWindowId === id ? null : state.activeWindowId,
        })),

      togglePanel: (type) =>
        set((state) => {
          const existing = state.panels.find((item) => item.type === type)
          if (!existing) return state
          const nextZ = state.nextZ + 1
          return {
            nextZ,
            activePanelId: existing.id,
            panels: state.panels.map((item) =>
              item.id === existing.id
                ? { ...item, minimized: !item.minimized, z: nextZ }
                : item
            ),
          }
        }),

      closePanel: (id) =>
        set((state) => ({
          panels: state.panels.map((item) =>
            item.id === id ? { ...item, minimized: true } : item
          ),
          activePanelId: state.activePanelId === id ? null : state.activePanelId,
        })),

      snapWindow: (id, zone) => {
        const width = window.innerWidth
        const height = window.innerHeight
        const strip = 40
        const dock = 64
        const gap = 12
        const zones = {
          left: { x: gap, y: strip + gap, width: Math.floor(width * 0.5) - gap * 2, height: height - strip - dock - gap * 2 },
          right: { x: Math.floor(width * 0.5) + gap, y: strip + gap, width: Math.floor(width * 0.5) - gap * 2, height: height - strip - dock - gap * 2 },
          max: { x: gap, y: strip + gap, width: width - gap * 2, height: height - strip - dock - gap * 2 },
        }
        get().updateWindow(id, zones[zone] || zones.max)
        get().focusWindow(id)
      },

      restoreWindow: (id) => get().focusWindow(id),
      restorePanel: (id) => get().focusPanel(id),
      resetWorkspace: () =>
        set({
          windows: defaultWindows,
          panels: defaultPanels,
          nextZ: 20,
          activeWindowId: 'neural-feed',
          activePanelId: null,
        }),
      setVisionDocked: (visionDocked) => set({ visionDocked }),
      setTheme: (themeId) =>
        set(() => ({ themeId: THEME_IDS.includes(themeId) ? themeId : 'neural-blue', themePreviewId: null })),
      previewTheme: (themePreviewId) => set({ themePreviewId }),
      cycleTheme: () =>
        set((state) => {
          const current = state.themePreviewId || state.themeId
          const index = THEME_IDS.indexOf(current)
          const nextId = THEME_IDS[(index + 1) % THEME_IDS.length]
          return { themeId: nextId, themePreviewId: null }
        }),
      setCommandPaletteOpen: (open) => set({ commandPaletteOpen: open }),
      setMode: (mode) => set({ mode }),
      setSidebarState: (patch) =>
        set((state) => ({
          sidebar: { ...state.sidebar, ...patch },
        })),
      saveWorkspacePreset: (name) =>
        set((state) => {
          const id = name.toLowerCase().replace(/[^a-z0-9]+/g, '-')
          const snapshot = getBaseWorkspaceSnapshot(state)
          return {
            workspacePresets: {
              ...state.workspacePresets,
              [id]: { id, name, layout: snapshot },
            },
            activeWorkspaceId: id,
          }
        }),
      loadWorkspacePreset: (id) =>
        set((state) => {
          const preset = state.workspacePresets[id]
          if (!preset) return state
          return { ...preset.layout, activeWorkspaceId: id }
        }),
      deleteWorkspacePreset: (id) =>
        set((state) => {
          if (id === 'scalping') return state
          const next = { ...state.workspacePresets }
          delete next[id]
          return { workspacePresets: next, activeWorkspaceId: 'scalping' }
        }),
      exportWorkspaceBundle: () => {
        const state = get()
        return JSON.stringify(
          {
            version: 1,
            exportedAt: new Date().toISOString(),
            presets: state.workspacePresets,
            activeWorkspaceId: state.activeWorkspaceId,
            themeId: state.themeId,
          },
          null,
          2
        )
      },
      importWorkspaceBundle: (bundleText) =>
        set((state) => {
          const parsed = safeParse(bundleText, null)
          if (!parsed?.presets) return state
          return {
            workspacePresets: { ...state.workspacePresets, ...parsed.presets },
            activeWorkspaceId: parsed.activeWorkspaceId || state.activeWorkspaceId,
            themeId: parsed.themeId || state.themeId,
          }
        }),
    }),
    {
      name: 'neurotrade-market-os-v2',
      partialize: (state) => ({
        windows: state.windows,
        panels: state.panels,
        nextZ: state.nextZ,
        activeWindowId: state.activeWindowId,
        activePanelId: state.activePanelId,
        visionDocked: state.visionDocked,
        themeId: state.themeId,
        mode: state.mode,
        sidebar: state.sidebar,
        workspacePresets: state.workspacePresets,
        activeWorkspaceId: state.activeWorkspaceId,
      }),
    }
  )
)
