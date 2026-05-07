function isLocalHost() {
  return ['localhost', '127.0.0.1', '0.0.0.0'].includes(window.location.hostname)
}

export function getApiBase() {
  return import.meta.env.VITE_API_URL?.replace(/\/$/, '') || ''
}

export function getWsUrl(channel = 'signals') {
  if (import.meta.env.VITE_WS_URL) {
    return `${import.meta.env.VITE_WS_URL.replace(/\/$/, '')}/ws/${channel}`
  }

  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:'
  return `${protocol}//${window.location.host}/ws/${channel}`
}

export function hasBackendApi() {
  return Boolean(import.meta.env.VITE_API_URL) || isLocalHost()
}

export function shouldUseDemoStreamFallback() {
  if (import.meta.env.VITE_ENABLE_DEMO_FALLBACK === 'false') return false
  if (import.meta.env.VITE_WS_URL) return false
  return !isLocalHost() || import.meta.env.VITE_ENABLE_DEMO_FALLBACK === 'true'
}

export async function apiRequest(path, options = {}) {
  if (!hasBackendApi()) {
    throw new Error('Backend API is not configured for this deployment')
  }

  const response = await fetch(`${getApiBase()}${path}`, {
    headers: {
      'Content-Type': 'application/json',
      ...(options.headers || {}),
    },
    ...options,
  })

  if (!response.ok) {
    const message = await response.text()
    throw new Error(message || `Request failed: ${response.status}`)
  }

  return response.json()
}
