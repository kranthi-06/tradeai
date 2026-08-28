import { useState, useCallback, useEffect } from 'react'
import { Outlet } from 'react-router-dom'
import Sidebar from './Sidebar'
import Header from './Header'
import { useUIStore } from '../store'

export default function AppLayout() {
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)
  const checkBackendAndFetch = useUIStore((s) => s.checkBackendAndFetch)

  // Check backend connection on mount
  useEffect(() => {
    checkBackendAndFetch()
    const interval = setInterval(checkBackendAndFetch, 60000)
    return () => clearInterval(interval)
  }, [checkBackendAndFetch])

  // Keyboard shortcut: Ctrl+B to toggle sidebar
  useEffect(() => {
    const handler = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'b') {
        e.preventDefault()
        setSidebarCollapsed((prev) => !prev)
      }
    }
    window.addEventListener('keydown', handler)
    return () => window.removeEventListener('keydown', handler)
  }, [])

  const toggleSidebar = useCallback(() => {
    setSidebarCollapsed((prev) => !prev)
  }, [])

  const toggleMobile = useCallback(() => {
    setMobileOpen((prev) => !prev)
  }, [])

  const closeMobile = useCallback(() => {
    setMobileOpen(false)
  }, [])

  return (
    <div className="nt-app-shell">
      {/* Mobile overlay */}
      <div
        className={`nt-sidebar-overlay ${mobileOpen ? 'visible' : ''}`}
        onClick={closeMobile}
        aria-hidden="true"
      />

      <Sidebar
        collapsed={sidebarCollapsed}
        mobileOpen={mobileOpen}
        onCloseMobile={closeMobile}
      />

      <div className="nt-app-main">
        <Header
          onToggleSidebar={toggleSidebar}
          onToggleMobile={toggleMobile}
          sidebarCollapsed={sidebarCollapsed}
        />
        <div className="nt-app-content">
          <Outlet />
        </div>
      </div>
    </div>
  )
}
