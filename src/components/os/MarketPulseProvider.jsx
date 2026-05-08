import { useEffect } from 'react'
import { useLiveSignalStream } from '../../hooks/useLiveSignalStream'
import { useUIStore } from '../../store'

export default function MarketPulseProvider() {
  const { checkBackendAndFetch } = useUIStore()
  useLiveSignalStream('signals', true)

  useEffect(() => {
    checkBackendAndFetch()
    const interval = window.setInterval(checkBackendAndFetch, 30000)
    return () => window.clearInterval(interval)
  }, [checkBackendAndFetch])

  return null
}
