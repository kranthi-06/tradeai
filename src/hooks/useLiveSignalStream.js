import { useEffect, useRef } from 'react'
import { getWsUrl, shouldUseDemoStreamFallback } from '../services/api'
import { normalizeIndicators, normalizeSignalPayload } from '../services/normalizers'
import { useSignalStore, useUIStore } from '../store'

export function useLiveSignalStream(channel = 'signals', enabled = true) {
  const retryRef = useRef(null)
  const wsRef = useRef(null)
  const attemptsRef = useRef(0)
  const addSignalTick = useSignalStore((state) => state.addSignalTick)
  const setIndicators = useSignalStore((state) => state.setIndicators)
  const setStreamStatus = useSignalStore((state) => state.setStreamStatus)
  const setBackendConnected = useUIStore((state) => state.setBackendConnected)

  useEffect(() => {
    if (!enabled) return undefined
    let disposed = false

    const publishFrame = (payload) => {
      if (payload.indicators) {
        setIndicators(normalizeIndicators(payload.indicators))
      }

      if (payload.signal || payload.analysis || payload.signal_payload) {
        addSignalTick(normalizeSignalPayload(payload))
      }
    }

    const connect = () => {
      if (shouldUseDemoStreamFallback()) {
        setStreamStatus('error')
        setBackendConnected(false)
        return
      }

      if (attemptsRef.current >= 5) {
        setStreamStatus('offline')
        setBackendConnected(false)
        return
      }

      attemptsRef.current += 1
      setStreamStatus('connecting')
      const ws = new WebSocket(getWsUrl(channel))
      wsRef.current = ws

      ws.onopen = () => {
        if (disposed) return
        attemptsRef.current = 0
        setStreamStatus('connected')
        setBackendConnected(true)
        ws.send(JSON.stringify({ type: 'subscribe', channel }))
      }

      ws.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data)
          if (payload.type === 'pong' || payload.type === 'subscribed') return
          publishFrame(payload)
        } catch (error) {
          console.warn('Invalid stream payload', error)
        }
      }

      ws.onclose = () => {
        if (disposed) return
        const nextDelay = Math.min(30000, 2500 * attemptsRef.current)
        setStreamStatus(attemptsRef.current >= 5 ? 'offline' : 'reconnecting')
        setBackendConnected(false)
        if (attemptsRef.current < 5) {
          retryRef.current = window.setTimeout(connect, nextDelay)
        }
      }

      ws.onerror = () => {
        setStreamStatus('error')
        setBackendConnected(false)
        ws.close()
      }
    }

    connect()

    return () => {
      disposed = true
      window.clearTimeout(retryRef.current)
      wsRef.current?.close()
    }
  }, [addSignalTick, channel, enabled, setBackendConnected, setIndicators, setStreamStatus])
}
