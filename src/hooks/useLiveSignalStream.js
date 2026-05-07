import { useEffect, useRef } from 'react'
import { getWsUrl, shouldUseDemoStreamFallback } from '../services/api'
import { createDemoTelemetryFrame } from '../services/demoTelemetry'
import { normalizeIndicators, normalizeSignalPayload } from '../services/normalizers'
import { useSignalStore, useUIStore } from '../store'

export function useLiveSignalStream(channel = 'signals', enabled = true) {
  const retryRef = useRef(null)
  const wsRef = useRef(null)
  const demoRef = useRef(null)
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

    const startDemoStream = () => {
      if (disposed || demoRef.current) return
      setStreamStatus('demo')
      setBackendConnected(false)
      publishFrame(createDemoTelemetryFrame(channel))
      demoRef.current = window.setInterval(() => {
        publishFrame(createDemoTelemetryFrame(channel))
      }, 2500)
    }

    const connect = () => {
      if (shouldUseDemoStreamFallback()) {
        startDemoStream()
        return
      }

      setStreamStatus('connecting')
      const ws = new WebSocket(getWsUrl(channel))
      wsRef.current = ws

      ws.onopen = () => {
        if (disposed) return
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
        setStreamStatus('reconnecting')
        setBackendConnected(false)
        if (shouldUseDemoStreamFallback()) {
          startDemoStream()
        } else {
          retryRef.current = window.setTimeout(connect, 2500)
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
      window.clearInterval(demoRef.current)
      demoRef.current = null
      wsRef.current?.close()
    }
  }, [addSignalTick, channel, enabled, setBackendConnected, setIndicators, setStreamStatus])
}
