/**
 * NeuroTrade AI API Service
 * Centralized API client for connecting to the FastAPI backend.
 * Supports free local/self-hosted execution with optional API URL overrides.
 */

const CUSTOM_API_KEY = 'neurotrade-api-url'
const CUSTOM_WS_KEY = 'neurotrade-ws-url'

function getStoredOverride(key) {
  try {
    return (localStorage.getItem(key) || '').trim().replace(/\/$/, '')
  } catch {
    return ''
  }
}

export function setEndpointOverrides({ apiUrl = '', wsUrl = '' } = {}) {
  try {
    if (apiUrl.trim()) localStorage.setItem(CUSTOM_API_KEY, apiUrl.trim().replace(/\/$/, ''))
    else localStorage.removeItem(CUSTOM_API_KEY)
    if (wsUrl.trim()) localStorage.setItem(CUSTOM_WS_KEY, wsUrl.trim().replace(/\/$/, ''))
    else localStorage.removeItem(CUSTOM_WS_KEY)
  } catch {
    // ignore storage errors
  }
  responseCache.clear()
}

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
  [/^\/status$|^\/live$|^\/ready$/, 5000],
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
  return `${method}:${url}:${typeof body === 'string' ? body : ''}`
}

function getConfiguredBackendOrigin() {
  const custom = getStoredOverride(CUSTOM_API_KEY)
  if (custom) return custom.replace(/\/api\/v\d+$/, '')
  const apiUrl = import.meta.env.VITE_API_URL?.replace(/\/$/, '')
  if (apiUrl && !(isVercelHost() && isKnownBrokenBackend(apiUrl))) return apiUrl.replace(/\/api\/v\d+$/, '')
  if (isLocalHost()) return 'http://localhost:8000'
  return window.location.origin
}

export function getApiBase() {
  const custom = getStoredOverride(CUSTOM_API_KEY)
  if (custom) return custom.endsWith('/api/v1') ? custom : `${custom}/api/v1`
  if (isDesktopRuntime()) return 'http://127.0.0.1:8000/api/v1'
  const apiUrl = import.meta.env.VITE_API_URL?.replace(/\/$/, '')
  if (apiUrl && !(isVercelHost() && isKnownBrokenBackend(apiUrl))) return apiUrl
  if (isLocalHost()) return 'http://localhost:8000/api/v1'
  return '/api/v1'
}

export function getWsUrl(channel = 'signals') {
  const custom = getStoredOverride(CUSTOM_WS_KEY)
  if (custom) return `${custom.replace(/^https:/, 'wss:').replace(/^http:/, 'ws:')}/ws/${channel}`
  if (isDesktopRuntime()) return `ws://127.0.0.1:8000/ws/${channel}`
  const wsUrl = import.meta.env.VITE_WS_URL?.replace(/\/$/, '')
  if (wsUrl && !isKnownBrokenBackend(wsUrl)) {
    return `${wsUrl.replace(/^https:/, 'wss:').replace(/^http:/, 'ws:')}/ws/${channel}`
  }
  if (isLocalHost()) return `ws://localhost:8000/ws/${channel}`
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${protocol}//${window.location.host}/ws/${channel}`
}

export function getBackendDiagnostics() {
  const customApi = getStoredOverride(CUSTOM_API_KEY)
  const customWs = getStoredOverride(CUSTOM_WS_KEY)
  return {
    apiBase: getApiBase(),
    backendOrigin: getConfiguredBackendOrigin(),
    wsBase: customWs || (!isKnownBrokenBackend(import.meta.env.VITE_WS_URL || '')
      ? import.meta.env.VITE_WS_URL?.replace(/\/$/, '') || (isLocalHost() ? 'ws://localhost:8000' : window.location.origin.replace(/^http/, 'ws'))
      : null),
    hasCustomOverride: Boolean(customApi || customWs),
    hasExplicitApiUrl: Boolean(customApi || (import.meta.env.VITE_API_URL && !(isVercelHost() && isKnownBrokenBackend(import.meta.env.VITE_API_URL)))),
    hasExplicitWsUrl: Boolean(customWs || (import.meta.env.VITE_WS_URL && !isKnownBrokenBackend(import.meta.env.VITE_WS_URL))),
  }
}

export function hasBackendApi() {
  return Boolean(getApiBase()) || isLocalHost()
}

export function shouldUseDemoStreamFallback() {
  return !supportsWebSocketStream()
}

export function supportsWebSocketStream() {
  if (getStoredOverride(CUSTOM_WS_KEY)) return true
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
  const isFormData = fetchOptions.body instanceof FormData
  const key = requestKey(method, url, isFormData ? '' : fetchOptions.body)
  const ttl = isFormData ? 0 : cacheTtlFor(normalizedPath, method)
  const cached = ttl > 0 ? responseCache.get(key) : null

  if (cached && Date.now() - cached.timestamp < ttl) {
    return cached.data
  }

  if (!isFormData && inflightRequests.has(key)) {
    return inflightRequests.get(key)
  }

  const headers = isFormData
    ? { ...(fetchOptions.headers || {}) }
    : { 'Content-Type': 'application/json', ...(fetchOptions.headers || {}) }

  const request = (async () => {
    const controller = new AbortController()
    const timeout = window.setTimeout(() => controller.abort(), timeoutMs)
    let response
    try {
      response = await fetch(url, {
        ...fetchOptions,
        headers,
        signal: fetchOptions.signal || controller.signal,
      })
    } finally {
      window.clearTimeout(timeout)
    }

    if (!response.ok) {
      if (response.status === 404 && base !== '/api/v1' && !isFormData) {
        return fetchApi(normalizedPath, { ...fetchOptions, __forceSameOrigin: true })
      }
      return null
    }

    const contentType = response.headers.get('content-type') || ''
    if (!contentType.includes('application/json')) {
      return null
    }

    const data = await response.json()
    if (ttl > 0) {
      responseCache.set(key, { data, timestamp: Date.now() })
    }
    return data
  })()

  if (!isFormData) inflightRequests.set(key, request)

  try {
    return await request
  } catch {
    if (!__forceSameOrigin && base !== '/api/v1' && !isFormData) {
      return fetchApi(normalizedPath, { ...fetchOptions, __forceSameOrigin: true })
    }
    return null
  } finally {
    if (!isFormData) inflightRequests.delete(key)
  }
}

// ===== MARKET DATA =====
export async function fetchStockInfo(symbol) {
  return fetchApi(`/market/info/${encodeURIComponent(symbol)}`)
}

export async function fetchWatchlist(symbols) {
  const query = symbols.join(',')
  return fetchApi(`/market/watchlist?symbols=${encodeURIComponent(query)}`)
}

export async function fetchLiveSignal(symbol, timeframe = '1d') {
  return fetchApi(`/market/signal/${encodeURIComponent(symbol)}?timeframe=${timeframe}`)
}

// ===== AI SIGNALS =====
export async function generateSignal(symbol, timeframe = '1d') {
  return fetchApi(`/signals/generate/${encodeURIComponent(symbol)}?timeframe=${timeframe}`)
}

// ===== NEWS & SENTIMENT =====
export async function fetchMarketNews() {
  return fetchApi('/news/market')
}

export async function fetchHeadlines(pageSize = 15) {
  return fetchApi(`/news/headlines?page_size=${pageSize}`)
}

export async function fetchStockNews(symbol) {
  return fetchApi(`/news/stock/${encodeURIComponent(symbol)}`)
}

export async function fetchSentiment() {
  return fetchApi('/news/sentiment')
}

// ===== OPPORTUNITIES =====
export async function fetchOpportunities() {
  return fetchApi('/opportunities/scan')
}

export async function fetchTrending() {
  return fetchApi('/opportunities/trending')
}

export async function fetchSafest() {
  return fetchApi('/opportunities/safest')
}

export async function fetchBreakout() {
  return fetchApi('/opportunities/breakout')
}

export async function fetchStockAnalysis(symbol) {
  return fetchApi(`/opportunities/analyze/${encodeURIComponent(symbol)}`)
}

// ===== AI CHAT =====
export async function sendAIChat(message, context = null) {
  return fetchApi('/ai/chat', {
    method: 'POST',
    timeoutMs: 9000,
    body: JSON.stringify({ message, context }),
  })
}

export async function explainSignal(signalData) {
  return fetchApi('/ai/explain', {
    method: 'POST',
    body: JSON.stringify(signalData),
  })
}

// ===== BACKTEST =====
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

export async function fetchBacktestHistory(symbol = '', limit = 20) {
  const query = `symbol=${encodeURIComponent(symbol)}&limit=${limit}`
  return fetchApi(`/backtest/history?${query}`)
}

// ===== SYSTEM =====
export async function checkHealth() {
  return (await fetchApi('/status')) || (await fetchApi('/live'))
}

export async function checkReadiness() {
  return fetchApi('/ready')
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

export async function uploadVisionImage(file) {
  const formData = new FormData()
  formData.append('file', file)
  return fetchApi('/vision/analyze-upload', {
    method: 'POST',
    body: formData,
    timeoutMs: 30000,
  })
}

export async function apiRequest(path, options = {}) {
  return fetchApi(path, options)
}
