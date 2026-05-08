import { useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Bot, Brain, Radio, Sparkles } from 'lucide-react'
import Sidebar from './components/Sidebar'
import TopBar from './components/TopBar'
import AISignalPanel from './components/AISignalPanel'
import MarketOpportunities from './components/MarketOpportunities'
import SentimentPanel from './components/SentimentPanel'
import Watchlist from './components/Watchlist'
import WorkspacePanel from './components/WorkspacePanel'
import {
  AIMarketCopilot,
  HeroMarketLine,
  LiveMarketInsights,
  NewsIntelligence,
  OpportunitySnapshot,
  ReasoningFeed,
  SmartAlerts,
} from './components/IntelligencePanels'
import { useLiveSignalStream } from './hooks/useLiveSignalStream'
import { useSignalStore, useUIStore } from './store'

export default function App() {
  const { sidebarCollapsed, activePanel, checkBackendAndFetch, backendConnected } = useUIStore()
  const { streamStatus } = useSignalStore()
  useLiveSignalStream('signals', true)

  useEffect(() => {
    checkBackendAndFetch()
    const interval = setInterval(checkBackendAndFetch, 60000)
    return () => clearInterval(interval)
  }, [checkBackendAndFetch])

  return (
    <div className="app-root min-h-screen bg-dark-950">
      <div className="ambient-field" aria-hidden="true">
        <div className="ambient-grid" />
        <div className="ambient-scan" />
      </div>

      <Sidebar />

      <motion.main
        className="app-main"
        style={{ '--sidebar-width': sidebarCollapsed ? '76px' : '244px' }}
        initial={false}
      >
        <TopBar />

        <AnimatePresence mode="wait">
          {activePanel === 'dashboard' ? (
            <motion.div
              key="dashboard"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="dashboard-layout"
            >
              <HeroSection backendConnected={backendConnected} streamStatus={streamStatus} />

              <section className="dashboard-grid">
                <div className="xl:col-span-8">
                  <MarketOpportunities />
                </div>
                <div className="xl:col-span-4">
                  <LiveMarketInsights />
                </div>
              </section>

              <section className="dashboard-grid">
                <div className="xl:col-span-4">
                  <AISignalPanel />
                </div>
                <div className="xl:col-span-4">
                  <SentimentPanel />
                </div>
                <div className="xl:col-span-4">
                  <ReasoningFeed />
                </div>
              </section>

              <section className="dashboard-grid">
                <div className="xl:col-span-7">
                  <NewsIntelligence />
                </div>
                <div className="xl:col-span-5">
                  <div className="stacked-panels">
                    <SmartAlerts />
                    <Watchlist />
                  </div>
                </div>
              </section>

              <section className="dashboard-grid">
                <div className="xl:col-span-12">
                  <AIMarketCopilot />
                </div>
              </section>
            </motion.div>
          ) : (
            <motion.div
              key={activePanel}
              initial={{ opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="dashboard-layout"
            >
              <WorkspacePanel panel={activePanel} />
            </motion.div>
          )}
        </AnimatePresence>
      </motion.main>
    </div>
  )
}

function HeroSection({ backendConnected, streamStatus }) {
  return (
    <section className="hero-panel">
      <div className="hero-neural-field" aria-hidden="true">
        <span style={{ '--i': 0 }} />
        <span style={{ '--i': 1 }} />
        <span style={{ '--i': 2 }} />
        <span style={{ '--i': 3 }} />
        <span style={{ '--i': 4 }} />
      </div>

      <div className="relative z-10 grid gap-8 xl:grid-cols-[1fr_360px] xl:items-end">
        <div>
          <div className="hero-kicker">
            <span className={backendConnected ? 'status-dot bg-neon-green' : 'status-dot bg-neon-orange'} />
            NeuroTrade AI Market OS
          </div>
          <h1 className="hero-title">
            Institutional market intelligence,
            <span> interpreted by AI.</span>
          </h1>
          <p className="hero-copy">
            A calm operating surface for live stock opportunities, sentiment shifts, news intelligence, and explainable AI reasoning.
          </p>

          <div className="mt-6 flex flex-wrap items-center gap-2">
            <HeroPill icon={Radio} label={backendConnected ? 'Live market pulse connected' : 'Waiting for live market pulse'} tone={backendConnected ? 'green' : 'orange'} />
            <HeroPill icon={Brain} label={`Signal stream: ${streamStatus}`} tone={streamStatus === 'connected' ? 'cyan' : 'purple'} />
            <HeroPill icon={Bot} label={backendConnected ? 'Copilot context ready' : 'Copilot connecting'} tone="purple" />
          </div>

          <HeroMarketLine />
        </div>

        <div className="hero-sidecar">
          <div className="mb-4 flex items-center gap-2">
            <Sparkles size={15} className="text-neon-cyan" />
            <span className="text-xs font-semibold uppercase tracking-[0.16em] text-text-muted">Live Opportunities</span>
          </div>
          <OpportunitySnapshot />
        </div>
      </div>
    </section>
  )
}

function HeroPill({ icon: Icon, label, tone }) {
  const tones = {
    green: 'border-neon-green/25 bg-neon-green/10 text-neon-green',
    orange: 'border-neon-orange/25 bg-neon-orange/10 text-neon-orange',
    cyan: 'border-neon-cyan/25 bg-neon-cyan/10 text-neon-cyan',
    purple: 'border-neon-purple/25 bg-neon-purple/10 text-neon-purple',
  }

  return (
    <span className={`hero-pill ${tones[tone]}`}>
      <Icon size={13} />
      {label}
    </span>
  )
}
