import { useEffect, useRef } from 'react'
import { getWsUrl, shouldUseDemoStreamFallback } from '../services/api'
import { normalizeIndicators, normalizeSignalPayload } from '../services/normalizers'
import { useSignalStore, useUIStore } from '../store'
import { RealtimeClient } from '../websocket/realtimeClient'

export function useLiveSignalStream(channel = 'signals', enabled = true) {
  const clientRef = useRef(null)
  const addSignalTick = useSignalStore((state) => state.addSignalTick)
  const setIndicators = useSignalStore((state) => state.setIndicators)
  const setStreamStatus = useSignalStore((state) => state.setStreamStatus)
  const setBackendConnected = useUIStore((state) => state.setBackendConnected)

  useEffect(() => {
    if (!enabled) return undefined

    const publishFrame = (payload) => {
      if (payload.indicators) {
        setIndicators(normalizeIndicators(payload.indicators))
      }

      if (payload.signal || payload.analysis || payload.signal_payload) {
        addSignalTick(normalizeSignalPayload(payload))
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
      onBatch: (batch) => {
        const latest = batch[batch.length - 1]
        if (latest) publishFrame(latest)
      },
      options: {
        batchMs: channel === 'vision' ? 80 : 50,
        minMessageIntervalMs: channel === 'vision' ? 66 : 16,
      },
    })
    clientRef.current.connect()

    return () => {
      clientRef.current?.dispose()
      clientRef.current = null
    }
  }, [addSignalTick, channel, enabled, setBackendConnected, setIndicators, setStreamStatus])
}
