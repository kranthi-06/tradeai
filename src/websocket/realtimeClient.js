import { createFrameBatcher } from '../shared/lib/scheduler'

const DEFAULT_OPTIONS = {
  maxAttempts: 8,
  heartbeatMs: 15000,
  staleMs: 45000,
  batchMs: 50,
  minMessageIntervalMs: 16,
  maxQueue: 24,
  parseInWorker: true,
}

export class RealtimeClient {
  constructor({ channel, urlFactory, onBatch, onStatus, onConnectedChange, onStats, options = {} }) {
    this.channel = channel
    this.urlFactory = urlFactory
    this.onStatus = onStatus
    this.onConnectedChange = onConnectedChange
    this.onStats = onStats
    this.options = { ...DEFAULT_OPTIONS, ...options }
    this.ws = null
    this.disposed = false
    this.attempts = 0
    this.retryTimer = null
    this.heartbeatTimer = null
    this.lastMessageAt = 0
    this.lastPayloadAt = 0
    this.messagesReceived = 0
    this.messagesDropped = 0
    this.parserSeq = 0
    this.parserPending = new Map()
    this.parserWorker = this.createParserWorker()
    this.batcher = createFrameBatcher(onBatch, this.options.batchMs, {
      maxQueue: this.options.maxQueue,
      onDrop: ({ dropped, queueDepth }) => {
        this.messagesDropped += dropped
        this.emitStats({ queueDepth })
      },
      onFlush: ({ batchSize, queueDepth }) => this.emitStats({ batchSize, queueDepth }),
    })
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
      this.messagesReceived += 1
      if (now - this.lastMessageAt < this.options.minMessageIntervalMs) {
        this.messagesDropped += 1
        this.emitStats({ queueDepth: this.parserPending.size })
        return
      }
      this.lastMessageAt = now

      if (this.parserWorker) {
        const id = ++this.parserSeq
        this.parserPending.set(id, now)
        this.parserWorker.postMessage({ id, raw: event.data, receivedAt: now })
        this.emitStats({ queueDepth: this.parserPending.size })
        return
      }

      try {
        const payload = JSON.parse(event.data)
        this.acceptPayload(payload, now)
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

  updateOptions(options = {}) {
    this.options = { ...this.options, ...options }
    this.batcher?.setOptions?.({
      frameBudgetMs: this.options.batchMs,
      maxQueue: this.options.maxQueue,
    })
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
    this.parserPending.clear()
    this.parserWorker?.terminate()
    this.ws?.close()
    this.ws = null
    this.parserWorker = null
  }

  createParserWorker() {
    if (!this.options.parseInWorker || typeof Worker === 'undefined') return null
    try {
      const worker = new Worker(new URL('../workers/realtimeParser.worker.js', import.meta.url), { type: 'module' })
      worker.onmessage = (event) => {
        if (this.disposed) return
        const { id, payload, receivedAt, error } = event.data || {}
        this.parserPending.delete(id)
        if (error) {
          console.warn('Invalid stream payload', error)
          this.messagesDropped += 1
          this.emitStats({ queueDepth: this.parserPending.size })
          return
        }
        this.acceptPayload(payload, receivedAt || performance.now())
      }
      worker.onerror = () => {
        worker.terminate()
        this.parserWorker = null
      }
      return worker
    } catch {
      return null
    }
  }

  acceptPayload(payload, receivedAt) {
    if (payload.type === 'pong' || payload.type === 'heartbeat' || payload.type === 'subscribed') return
    this.lastPayloadAt = receivedAt
    const sentAt = Date.parse(payload.sent_at || payload.server_sent_at || payload.timestamp || '')
    payload._client_received_at = new Date().toISOString()
    payload._ws_latency_ms = Number.isFinite(sentAt) ? Math.max(0, Date.now() - sentAt) : null
    payload._ws_queue_depth = this.parserPending.size
    payload._ws_dropped_messages = this.messagesDropped
    this.batcher.push(payload)
    this.emitStats({ queueDepth: this.parserPending.size, latencyMs: payload._ws_latency_ms })
  }

  emitStats(extra = {}) {
    this.onStats?.({
      channel: this.channel,
      received: this.messagesReceived,
      dropped: this.messagesDropped,
      queueDepth: this.parserPending.size,
      connected: this.ws?.readyState === WebSocket.OPEN,
      ...extra,
    })
  }
}
