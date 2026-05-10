import { useState, useEffect } from 'react'
import { getBackendDiagnostics } from '../../services/api'
import { useOSStore, useSignalStore, useUIStore } from '../../store'
import MarketPulseProvider from './MarketPulseProvider'
import WindowManager from './WindowManager'
import OSSidebar from './OSSidebar'
import OSTopStrip from './OSTopStrip'
import GhostVisionAssistant from './GhostVisionAssistant'
import CentralSignalStream from './CentralSignalStream' // We'll create this next
import CommandPalette from './CommandPalette'

export default function OSLayout() {
  const [collapsed, setCollapsed] = useState(false)
  const { backendConnected, checkBackendAndFetch } = useUIStore()
  const { mode } = useOSStore()

  useEffect(() => {
    checkBackendAndFetch()
    const interval = setInterval(checkBackendAndFetch, 30000)
    return () => clearInterval(interval)
  }, [checkBackendAndFetch])

  return (
    <div className="os-root">
      <MarketPulseProvider />
      
      {/* Background cinematic effects */}
      <div className="os-cinematic-bg" aria-hidden="true">
        <div className="bg-glow blue-glow" />
        <div className="bg-glow cyan-glow" />
        <div className="os-grid" />
      </div>

      <OSTopStrip />

      <div className="os-main-layout">
        <OSSidebar collapsed={collapsed} setCollapsed={setCollapsed} />
        
        <main className={`os-workspace ${collapsed ? 'expanded' : ''} mode-${mode}`}>
          <CentralSignalStream />
          <WindowManager />
        </main>
      </div>

      <GhostVisionAssistant />
      <CommandPalette />
    </div>
  )
}
