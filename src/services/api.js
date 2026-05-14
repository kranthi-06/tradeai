/**
 * NeuroTrade AI API Service
 * Centralized API client for connecting to the FastAPI backend.
 * Handles market data, signals, news, opportunities, and AI chat.
 */

function isLocalHost() {
  return ['localhost', '127.0.0.1', '0.0.0.0'].includes(window.location.hostname)
}

function isDesktopRuntime() {
  return Boolean(window.neuroTrade)
}

function isVercelHost() {
  return window.location.hostname.endsWith('.vercel.app')
}

function isKnownBrokenBackend(url = '') {
  return /tradeai-backend\.onrender\.com/i.test(url)
}

function normalizeApiPath(path = '') {
  if (!path.startsWith('/')) return `/${path}`
  return path.replace(/^\/api\/v\d+(?=\/|$)/, '') || '/'
}

const inflightRequests = new Map()
const responseCache = new Map()

const CACHE_TTL_BY_PATH = [
  [/^\/status$|^\/live$/, 5000],
  [/^\/market\/watchlist/, 10000],
  [/^\/news\//, 30000],
  [/^\/opportunities\//, 20000],
  [/^\/vision\/status$/, 1000],
]

function cacheTtlFor(path, method) {
  if (method !== 'GET') return 0
  const match = CACHE_TTL_BY_PATH.find(([pattern]) => pattern.test(path))
  return match ? match[1] : 0
}

function requestKey(method, url, body) {
  return `${method}:${url}:${body || ''}`
}

function getConfiguredBackendOrigin() {
  const apiUrl = import.meta.env.VITE_API_URL?.replace(/\/$/, '')
  if (apiUrl && !(isVercelHost() && isKnownBrokenBackend(apiUrl))) return apiUrl.replace(/\/api\/v\d+$/, '')
  if (isLocalHost()) return 'http://localhost:8000'
  return window.location.origin
}

export function getApiBase() {
  if (isDesktopRuntime()) return 'http://127.0.0.1:8000/api/v1'
  const apiUrl = import.meta.env.VITE_API_URL?.replace(/\/$/, '')
  if (apiUrl && !(isVercelHost() && isKnownBrokenBackend(apiUrl))) return apiUrl
  if (isLocalHost()) return 'http://localhost:8000/api/v1'
  return '/api/v1'
}

export function getWsUrl(channel = 'signals') {
  if (isDesktopRuntime()) return `ws://127.0.0.1:8000/ws/${channel}`
  const wsUrl = import.meta.env.VITE_WS_URL?.replace(/\/$/, '')
  if (wsUrl && !isKnownBrokenBackend(wsUrl)) {
    return `${wsUrl.replace(/^https:/, 'wss:')}/ws/${channel}`
  }
  if (isLocalHost()) return `ws://localhost:8000/ws/${channel}`
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${protocol}//${window.location.host}/ws/${channel}`
}

export function getBackendDiagnostics() {
  return {
    apiBase: getApiBase(),
    backendOrigin: getConfiguredBackendOrigin(),
    wsBase: !isKnownBrokenBackend(import.meta.env.VITE_WS_URL || '')
      ? import.meta.env.VITE_WS_URL?.replace(/\/$/, '') || (isLocalHost() ? 'ws://localhost:8000' : window.location.origin.replace(/^http/, 'ws'))
      : null,
    hasExplicitApiUrl: Boolean(import.meta.env.VITE_API_URL && !(isVercelHost() && isKnownBrokenBackend(import.meta.env.VITE_API_URL))),
    hasExplicitWsUrl: Boolean(import.meta.env.VITE_WS_URL && !isKnownBrokenBackend(import.meta.env.VITE_WS_URL)),
  }
}

export function hasBackendApi() {
  return Boolean(getApiBase()) || isLocalHost()
}

export function shouldUseDemoStreamFallback() {
  return !supportsWebSocketStream()
}

export function supportsWebSocketStream() {
  if (isDesktopRuntime()) return true
  const wsUrl = import.meta.env.VITE_WS_URL || ''
  if (isKnownBrokenBackend(wsUrl)) return false
  return Boolean(wsUrl) || isLocalHost()
}

/** Generic fetch wrapper with error handling */
async function fetchApi(path, options = {}) {
  const { __forceSameOrigin, timeoutMs = 12000, ...fetchOptions } = options
  const base = __forceSameOrigin ? '/api/v1' : getApiBase()
  const normalizedPath = normalizeApiPath(path)
  const url = `${base}${normalizedPath}`
  const method = (fetchOptions.method || 'GET').toUpperCase()
  const key = requestKey(method, url, fetchOptions.body)
  const ttl = cacheTtlFor(normalizedPath, method)
  const cached = responseCache.get(key)

  if (cached && Date.now() - cached.timestamp < ttl) {
    return cached.data
  }

  if (inflightRequests.has(key)) {
    return inflightRequests.get(key)
  }

  const request = (async () => {
    const controller = new AbortController()
    const timeout = window.setTimeout(() => controller.abort(), timeoutMs)
    let response
    try {
      response = await fetch(url, {
        headers: { 'Content-Type': 'application/json', ...(fetchOptions.headers || {}) },
        signal: fetchOptions.signal || controller.signal,
        ...fetchOptions,
      })
    } finally {
      window.clearTimeout(timeout)
    }

    if (!response.ok) {
      if (response.status === 404 && base !== '/api/v1') {
        return fetchApi(normalizedPath, { ...fetchOptions, __forceSameOrigin: true })
      }
      const text = await response.text()
      console.error(`API Error [${response.status}]: ${text}`)
      return null
    }

    const contentType = response.headers.get('content-type') || ''
    if (!contentType.includes('application/json')) {
      console.warn(`API request returned non-JSON content: ${path}`)
      return null
    }

    const data = await response.json()
    if (ttl > 0) {
      responseCache.set(key, { data, timestamp: Date.now() })
    }
    return data
  })()

  inflightRequests.set(key, request)

  try {
    return await request
  } catch (error) {
    if (!__forceSameOrigin && base !== '/api/v1') {
      return fetchApi(normalizedPath, { ...fetchOptions, __forceSameOrigin: true })
    }
    console.warn(`API request failed: ${path}`, error.message)
    return null
  } finally {
    inflightRequests.delete(key)
  }
}

// ===== MARKET DATA =====

/** Fetch stock info and fundamentals */
export async function fetchStockInfo(symbol) {
  return fetchApi(`/market/info/${encodeURIComponent(symbol)}`)
}

/** Fetch watchlist stock prices */
export async function fetchWatchlist(symbols) {
  const query = symbols.join(',')
  return fetchApi(`/market/watchlist?symbols=${encodeURIComponent(query)}`)
}

/** Fetch complete AI signal for a stock */
export async function fetchLiveSignal(symbol, timeframe = '1d') {
  return fetchApi(`/market/signal/${encodeURIComponent(symbol)}?timeframe=${timeframe}`)
}

// ===== AI SIGNALS =====

/** Generate AI trading signal with Groq explanation */
export async function generateSignal(symbol, timeframe = '1d') {
  return fetchApi(`/signals/generate/${encodeURIComponent(symbol)}?timeframe=${timeframe}`)
}

// ===== NEWS & SENTIMENT =====

/** Fetch live market news with sentiment */
export async function fetchMarketNews() {
  return fetchApi('/news/market')
}

/** Fetch headlines with sentiment */
export async function fetchHeadlines(pageSize = 15) {
  return fetchApi(`/news/headlines?page_size=${pageSize}`)
}

/** Fetch news for a specific stock */
export async function fetchStockNews(symbol) {
  return fetchApi(`/news/stock/${encodeURIComponent(symbol)}`)
}

/** Fetch overall market sentiment */
export async function fetchSentiment() {
  return fetchApi('/news/sentiment')
}

// ===== OPPORTUNITIES =====

/** Scan all stocks for opportunities */
export async function fetchOpportunities() {
  return fetchApi('/opportunities/scan')
}

/** Get trending stocks */
export async function fetchTrending() {
  return fetchApi('/opportunities/trending')
}

/** Get safest stocks */
export async function fetchSafest() {
  return fetchApi('/opportunities/safest')
}

/** Get breakout stocks */
export async function fetchBreakout() {
  return fetchApi('/opportunities/breakout')
}

/** Get detailed AI analysis for a stock */
export async function fetchStockAnalysis(symbol) {
  return fetchApi(`/opportunities/analyze/${encodeURIComponent(symbol)}`)
}

// ===== AI CHAT =====

/** Send message to AI trading assistant */
export async function sendAIChat(message, context = null) {
  return fetchApi('/ai/chat', {
    method: 'POST',
    timeoutMs: 9000,
    body: JSON.stringify({ message, context }),
  })
}

/** Get AI explanation for a signal */
export async function explainSignal(signalData) {
  return fetchApi('/ai/explain', {
    method: 'POST',
    body: JSON.stringify(signalData),
  })
}

// ===== BACKTEST =====

/** Run backtest for symbol/timeframe */
export async function runBacktest(symbol, timeframe = '1d', initialCapital = 100000, fee = 0.001) {
  return fetchApi('/backtest/run', {
    method: 'POST',
    body: JSON.stringify({
      symbol,
      timeframe,
      initial_capital: initialCapital,
      fee,
    }),
  })
}

/** Fetch recent backtest runs */
export async function fetchBacktestHistory(symbol = '', limit = 20) {
  const query = `symbol=${encodeURIComponent(symbol)}&limit=${limit}`
  return fetchApi(`/backtest/history?${query}`)
}

// ===== SYSTEM =====

/** Check backend API health */
export async function checkHealth() {
  return (await fetchApi('/status')) || (await fetchApi('/live'))
}

// ===== VISION HUD =====

export async function fetchVisionStatus() {
  return fetchApi('/vision/status')
}

export async function startVisionReading(payload = {}) {
  return fetchApi('/vision/start', {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function stopVisionReading() {
  return fetchApi('/vision/stop', { method: 'POST' })
}

export async function analyzeVisionSnapshot() {
  return fetchApi('/vision/snapshot')
}

// Legacy export for backward compatibility
export async function apiRequest(path, options = {}) {
  return fetchApi(path, options)
}
