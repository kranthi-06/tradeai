import { useEffect } from 'react'
import { useLiveSignalStream } from '../../hooks/useLiveSignalStream'
import { supportsWebSocketStream } from '../../services/api'
import { useSignalStore, useUIStore } from '../../store'

export default function MarketPulseProvider() {
  const { checkBackendAndFetch } = useUIStore()
  const setStreamStatus = useSignalStore((state) => state.setStreamStatus)
  const useSocket = supportsWebSocketStream()
  useLiveSignalStream('signals', useSocket)

  useEffect(() => {
    if (!useSocket) setStreamStatus('http-polling')
    checkBackendAndFetch()
    const interval = window.setInterval(checkBackendAndFetch, useSocket ? 30000 : 12000)
    return () => window.clearInterval(interval)
  }, [checkBackendAndFetch, setStreamStatus, useSocket])

  return null
}
