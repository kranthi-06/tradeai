import { Suspense, lazy } from 'react'
import { BrowserRouter } from 'react-router-dom'
import { ErrorBoundary } from '../shared/ui/ErrorBoundary'

const App = lazy(() => import('../App'))
const OverlayApp = lazy(() => import('../OverlayApp'))

function AppLoader() {
  return <div className="app-loader mono">Loading NeuroTrade...</div>
}

export default function AppShell() {
  const isOverlay = window.location.search.includes('overlay=1') || window.location.pathname.includes('overlay')
  const Root = isOverlay ? OverlayApp : App

  return (
    <ErrorBoundary>
      <Suspense fallback={<AppLoader />}>
        {isOverlay ? (
          <Root />
        ) : (
          <BrowserRouter>
            <Root />
          </BrowserRouter>
        )}
      </Suspense>
    </ErrorBoundary>
  )
}
