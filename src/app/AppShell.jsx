import { lazy, Suspense } from 'react'
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom'
import { ThemeProvider } from '../theme/ThemeProvider'
import { ErrorBoundary } from '../shared/ui/ErrorBoundary'
import AppLayout from './AppLayout'

// Route-level code splitting
const LandingPage = lazy(() => import('../pages/LandingPage'))
const Overview = lazy(() => import('../pages/Overview'))
const ResearchLab = lazy(() => import('../pages/ResearchLab'))
const MarketExplorer = lazy(() => import('../pages/MarketExplorer'))
const AIAnalysis = lazy(() => import('../pages/AIAnalysis'))
const ChartIntelligence = lazy(() => import('../pages/ChartIntelligence'))
const NewsIntelligence = lazy(() => import('../pages/NewsIntelligence'))
const SignalLab = lazy(() => import('../pages/SignalLab'))
const ResearchWorkspace = lazy(() => import('../pages/ResearchWorkspace'))
const Watchlists = lazy(() => import('../pages/Watchlists'))
const Experiments = lazy(() => import('../pages/Experiments'))
const Datasets = lazy(() => import('../pages/Datasets'))
const Findings = lazy(() => import('../pages/Findings'))
const AIReasoning = lazy(() => import('../pages/AIReasoning'))
const ModelInsights = lazy(() => import('../pages/ModelInsights'))
const SystemStatus = lazy(() => import('../pages/SystemStatus'))
const Settings = lazy(() => import('../pages/Settings'))

// Legacy overlay (Tauri desktop)
const OverlayApp = lazy(() => import('../OverlayApp'))

function PageLoader() {
  return (
    <div className="nt-page" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '60vh' }}>
      <div style={{ textAlign: 'center' }}>
        <div className="nt-loading-spinner" style={{ width: 24, height: 24, margin: '0 auto 12px' }} />
        <span className="mono text-xs text-tertiary">Loading module...</span>
      </div>
    </div>
  )
}

function AppLoader() {
  return <div className="app-loader mono">Loading NeuroTrade AI...</div>
}

export default function AppShell() {
  const isOverlay = typeof window !== 'undefined' && (
    window.location.search.includes('overlay=1') ||
    window.location.pathname.includes('overlay')
  )

  if (isOverlay) {
    return (
      <ErrorBoundary>
        <Suspense fallback={<AppLoader />}>
          <OverlayApp />
        </Suspense>
      </ErrorBoundary>
    )
  }

  return (
    <ErrorBoundary>
      <ThemeProvider>
        <BrowserRouter>
          <Routes>
            {/* Public story-driven landing page */}
            <Route path="/" element={
              <Suspense fallback={<AppLoader />}>
                <LandingPage />
              </Suspense>
            } />

            {/* Application routes inside Laboratory shell */}
            <Route element={<AppLayout />}>
              <Route path="/overview" element={<Suspense fallback={<PageLoader />}><Overview /></Suspense>} />
              <Route path="/lab" element={<Suspense fallback={<PageLoader />}><ResearchLab /></Suspense>} />
              <Route path="/market" element={<Suspense fallback={<PageLoader />}><MarketExplorer /></Suspense>} />
              <Route path="/analysis" element={<Suspense fallback={<PageLoader />}><AIAnalysis /></Suspense>} />
              <Route path="/chart-intelligence" element={<Suspense fallback={<PageLoader />}><ChartIntelligence /></Suspense>} />
              <Route path="/news" element={<Suspense fallback={<PageLoader />}><NewsIntelligence /></Suspense>} />
              <Route path="/signals" element={<Suspense fallback={<PageLoader />}><SignalLab /></Suspense>} />
              <Route path="/workspace" element={<Suspense fallback={<PageLoader />}><ResearchWorkspace /></Suspense>} />
              <Route path="/watchlists" element={<Suspense fallback={<PageLoader />}><Watchlists /></Suspense>} />
              <Route path="/experiments" element={<Suspense fallback={<PageLoader />}><Experiments /></Suspense>} />
              <Route path="/datasets" element={<Suspense fallback={<PageLoader />}><Datasets /></Suspense>} />
              <Route path="/findings" element={<Suspense fallback={<PageLoader />}><Findings /></Suspense>} />
              <Route path="/reasoning" element={<Suspense fallback={<PageLoader />}><AIReasoning /></Suspense>} />
              <Route path="/models" element={<Suspense fallback={<PageLoader />}><ModelInsights /></Suspense>} />
              <Route path="/status" element={<Suspense fallback={<PageLoader />}><SystemStatus /></Suspense>} />
              <Route path="/settings" element={<Suspense fallback={<PageLoader />}><Settings /></Suspense>} />

              <Route path="*" element={<Navigate to="/overview" replace />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </ThemeProvider>
    </ErrorBoundary>
  )
}
