import { createFrameBatcher } from '../shared/lib/scheduler'

const DEFAULT_OPTIONS = {
  maxAttempts: 8,
  heartbeatMs: 15000,
  staleMs: 45000,
  batchMs: 50,
  minMessageIntervalMs: 16,
}

export class RealtimeClient {
  constructor({ channel, urlFactory, onBatch, onStatus, onConnectedChange, options = {} }) {
    this.channel = channel
    this.urlFactory = urlFactory
    this.onStatus = onStatus
    this.onConnectedChange = onConnectedChange
    this.options = { ...DEFAULT_OPTIONS, ...options }
    this.ws = null
    this.disposed = false
    this.attempts = 0
    this.retryTimer = null
    this.heartbeatTimer = null
    this.lastMessageAt = 0
    this.lastPayloadAt = 0
    this.batcher = createFrameBatcher(onBatch, this.options.batchMs)
  }

  connect() {
    if (this.disposed || this.ws?.readyState === WebSocket.OPEN || this.ws?.readyState === WebSocket.CONNECTING) {
      return
    }
    if (this.attempts >= this.options.maxAttempts) {
      this.onStatus?.('offline')
      this.onConnectedChange?.(false)
      return
    }

    this.attempts += 1
    this.onStatus?.('connecting')
    const ws = new WebSocket(this.urlFactory(this.channel))
    this.ws = ws

    ws.onopen = () => {
      if (this.disposed) return
      this.attempts = 0
      this.onStatus?.('connected')
      this.onConnectedChange?.(true)
      this.send({ type: 'subscribe', channel: this.channel })
      this.lastPayloadAt = performance.now()
      this.startHeartbeat()
    }

    ws.onmessage = (event) => {
      if (this.disposed) return
      const now = performance.now()
      if (now - this.lastMessageAt < this.options.minMessageIntervalMs) return
      this.lastMessageAt = now

      try {
        const payload = JSON.parse(event.data)
        if (payload.type === 'pong' || payload.type === 'heartbeat' || payload.type === 'subscribed') return
        this.lastPayloadAt = now
        const sentAt = Date.parse(payload.timestamp || payload.sent_at || '')
        payload._client_received_at = new Date().toISOString()
        payload._ws_latency_ms = Number.isFinite(sentAt) ? Math.max(0, Date.now() - sentAt) : null
        this.batcher.push(payload)
      } catch (error) {
        console.warn('Invalid stream payload', error)
      }
    }

    ws.onclose = () => {
      if (this.disposed) return
      this.stopHeartbeat()
      this.onConnectedChange?.(false)
      this.onStatus?.(this.attempts >= this.options.maxAttempts ? 'offline' : 'reconnecting')
      const backoff = Math.min(30000, 500 * 2 ** Math.max(0, this.attempts - 1))
      this.retryTimer = window.setTimeout(() => this.connect(), backoff)
    }

    ws.onerror = () => {
      this.onStatus?.('error')
      this.onConnectedChange?.(false)
      ws.close()
    }
  }

  send(payload) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(payload))
    }
  }

  startHeartbeat() {
    this.stopHeartbeat()
    this.heartbeatTimer = window.setInterval(() => {
      this.send({ type: 'ping' })
      if (this.ws?.readyState === WebSocket.OPEN && performance.now() - this.lastPayloadAt > this.options.staleMs) {
        this.onStatus?.('stalled')
        this.ws.close()
      }
    }, this.options.heartbeatMs)
  }

  stopHeartbeat() {
    if (this.heartbeatTimer) window.clearInterval(this.heartbeatTimer)
    this.heartbeatTimer = null
  }

  dispose() {
    this.disposed = true
    if (this.retryTimer) window.clearTimeout(this.retryTimer)
    this.stopHeartbeat()
    this.batcher.dispose()
    this.ws?.close()
    this.ws = null
  }
}
