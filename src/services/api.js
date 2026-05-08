/**
 * NeuroTrade AI API Service
 * Centralized API client for connecting to the FastAPI backend.
 * Handles market data, signals, news, opportunities, and AI chat.
 */

function isLocalHost() {
  return ['localhost', '127.0.0.1', '0.0.0.0'].includes(window.location.hostname)
}

function getConfiguredBackendOrigin() {
  const apiUrl = import.meta.env.VITE_API_URL?.replace(/\/$/, '')
  if (apiUrl) return apiUrl.replace(/\/api\/v\d+$/, '')
  if (isLocalHost()) return 'http://localhost:8000'
  return window.location.origin
}

export function getApiBase() {
  if (import.meta.env.VITE_API_URL) return import.meta.env.VITE_API_URL.replace(/\/$/, '')
  if (isLocalHost()) return 'http://localhost:8000/api/v1'
  return '/api/v1'
}

export function getWsUrl(channel = 'signals') {
  if (import.meta.env.VITE_WS_URL) {
    return `${import.meta.env.VITE_WS_URL.replace(/\/$/, '').replace(/^https:/, 'wss:')}/ws/${channel}`
  }
  if (isLocalHost()) return `ws://localhost:8000/ws/${channel}`
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${protocol}//${window.location.host}/ws/${channel}`
}

export function getBackendDiagnostics() {
  return {
    apiBase: getApiBase(),
    backendOrigin: getConfiguredBackendOrigin(),
    wsBase: import.meta.env.VITE_WS_URL?.replace(/\/$/, '') || (isLocalHost() ? 'ws://localhost:8000' : window.location.origin.replace(/^http/, 'ws')),
    hasExplicitApiUrl: Boolean(import.meta.env.VITE_API_URL),
    hasExplicitWsUrl: Boolean(import.meta.env.VITE_WS_URL),
  }
}

export function hasBackendApi() {
  return Boolean(import.meta.env.VITE_API_URL) || isLocalHost()
}

export function shouldUseDemoStreamFallback() {
  return false
}

export function supportsWebSocketStream() {
  return Boolean(import.meta.env.VITE_WS_URL) || isLocalHost()
}

/** Generic fetch wrapper with error handling */
async function fetchApi(path, options = {}) {
  const base = getApiBase()
  const url = `${base}${path}`

  try {
    const response = await fetch(url, {
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
      ...options,
    })

    if (!response.ok) {
      const text = await response.text()
      console.error(`API Error [${response.status}]: ${text}`)
      return null
    }

    const contentType = response.headers.get('content-type') || ''
    if (!contentType.includes('application/json')) {
      console.warn(`API request returned non-JSON content: ${path}`)
      return null
    }

    return await response.json()
  } catch (error) {
    console.warn(`API request failed: ${path}`, error.message)
    return null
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
