import { useEffect, useRef } from 'react'
import { getWsUrl, shouldUseDemoStreamFallback } from '../services/api'
import { normalizeIndicators, normalizeSignalPayload } from '../services/normalizers'
import { useSignalStore, useUIStore } from '../store'
import { usePerformanceStore } from '../store/performanceStore'
import { RealtimeClient } from '../websocket/realtimeClient'

export function useLiveSignalStream(channel = 'signals', enabled = true) {
  const clientRef = useRef(null)
  const perfConfigRef = useRef(null)
  const addSignalTick = useSignalStore((state) => state.addSignalTick)
  const setIndicators = useSignalStore((state) => state.setIndicators)
  const setStreamStatus = useSignalStore((state) => state.setStreamStatus)
  const setBackendConnected = useUIStore((state) => state.setBackendConnected)
  const perfConfig = usePerformanceStore((state) => state.config)
  const recordSignalMetrics = usePerformanceStore((state) => state.recordSignalMetrics)
  const recordWsStats = usePerformanceStore((state) => state.recordWsStats)

  useEffect(() => {
    const options = {
      batchMs: channel === 'vision' ? perfConfig.wsBatchMs : Math.max(80, Math.round(perfConfig.wsBatchMs / 2)),
      minMessageIntervalMs: channel === 'vision' ? perfConfig.wsMinIntervalMs : Math.max(40, Math.round(perfConfig.wsMinIntervalMs / 2)),
      maxQueue: perfConfig.wsMaxQueue,
      parseInWorker: true,
    }
    perfConfigRef.current = options
    clientRef.current?.updateOptions(options)
  }, [channel, perfConfig.wsBatchMs, perfConfig.wsMaxQueue, perfConfig.wsMinIntervalMs])

  useEffect(() => {
    if (!enabled) return undefined

    const publishFrame = (payload) => {
      if (payload.indicators) {
        setIndicators(normalizeIndicators(payload.indicators))
      }

      if (payload.signal || payload.analysis || payload.signal_payload) {
        const normalized = normalizeSignalPayload(payload)
        recordSignalMetrics(normalized)
        addSignalTick(normalized)
      }
    }

    if (shouldUseDemoStreamFallback()) {
      setStreamStatus('http-polling')
      return undefined
    }

    clientRef.current = new RealtimeClient({
      channel,
      urlFactory: getWsUrl,
      onStatus: setStreamStatus,
      onConnectedChange: setBackendConnected,
      onStats: recordWsStats,
      onBatch: (batch) => {
        const latest = batch[batch.length - 1]
        if (latest) publishFrame(latest)
      },
      options: perfConfigRef.current,
    })
    clientRef.current.connect()

    return () => {
      clientRef.current?.dispose()
      clientRef.current = null
    }
  }, [
    addSignalTick,
    channel,
    enabled,
    recordSignalMetrics,
    recordWsStats,
    setBackendConnected,
    setIndicators,
    setStreamStatus,
  ])
}
