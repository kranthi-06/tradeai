import { Settings, Sparkles } from 'lucide-react'
import AISignalPanel from './AISignalPanel'
import {
  AIMarketCopilot,
  LiveMarketInsights,
  NewsIntelligence,
  ReasoningFeed,
  SmartAlerts,
} from './IntelligencePanels'
import MarketOpportunities from './MarketOpportunities'
import SentimentPanel from './SentimentPanel'
import Watchlist from './Watchlist'

export default function WorkspacePanel({ panel }) {
  if (panel === 'opportunities') return <OpportunityWorkspace />
  if (panel === 'intelligence') return <IntelligenceWorkspace />
  if (panel === 'sentiment') return <SentimentWorkspace />
  if (panel === 'alerts') return <AlertsWorkspace />
  if (panel === 'watchlist') return <WatchlistWorkspace />
  if (panel === 'assistant') return <AssistantWorkspace />
  if (panel === 'settings') return <SettingsWorkspace />
  return <IntelligenceWorkspace />
}

function OpportunityWorkspace() {
  return (
    <div className="workspace-grid">
      <div className="xl:col-span-8"><MarketOpportunities /></div>
      <div className="xl:col-span-4"><AISignalPanel /></div>
      <div className="xl:col-span-12"><ReasoningFeed /></div>
    </div>
  )
}

function SentimentWorkspace() {
  return (
    <div className="workspace-grid">
      <div className="xl:col-span-5"><SentimentPanel /></div>
      <div className="xl:col-span-7"><NewsIntelligence /></div>
      <div className="xl:col-span-12"><ReasoningFeed /></div>
    </div>
  )
}

function IntelligenceWorkspace() {
  return (
    <div className="workspace-grid">
      <div className="xl:col-span-5"><LiveMarketInsights /></div>
      <div className="xl:col-span-7"><NewsIntelligence /></div>
      <div className="xl:col-span-6"><ReasoningFeed /></div>
      <div className="xl:col-span-6"><SentimentPanel /></div>
    </div>
  )
}

function WatchlistWorkspace() {
  return (
    <div className="workspace-grid">
      <div className="xl:col-span-4"><Watchlist /></div>
      <div className="xl:col-span-4"><AISignalPanel /></div>
      <div className="xl:col-span-4"><LiveMarketInsights /></div>
    </div>
  )
}

function AlertsWorkspace() {
  return (
    <div className="workspace-grid">
      <div className="xl:col-span-5"><SmartAlerts /></div>
      <div className="xl:col-span-7"><ReasoningFeed /></div>
    </div>
  )
}

function AssistantWorkspace() {
  return (
    <div className="workspace-grid">
      <div className="xl:col-span-7"><AIMarketCopilot /></div>
      <div className="xl:col-span-5"><AISignalPanel /></div>
      <div className="xl:col-span-12"><ReasoningFeed /></div>
    </div>
  )
}

function SettingsWorkspace() {
  return (
    <div className="workspace-grid">
      <div className="xl:col-span-4">
        <ControlCard label="Platform" value="NeuroTrade AI Market OS" icon={Settings} color="#00f0ff" />
      </div>
      <div className="xl:col-span-4">
        <ControlCard label="Data Policy" value="Live-only market rendering" icon={Sparkles} color="#10b981" />
      </div>
      <div className="xl:col-span-4">
        <ControlCard label="Interface" value="Opportunities, sentiment, news, and AI reasoning" icon={Sparkles} color="#8b5cf6" />
      </div>
    </div>
  )
}

function ControlCard({ icon: Icon, label, value, color }) {
  return (
    <div className="card panel-card">
      <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-lg border" style={{ color, background: `${color}12`, borderColor: `${color}35` }}>
        <Icon size={17} />
      </div>
      <p className="text-[11px] uppercase tracking-[0.14em] text-text-muted">{label}</p>
      <p className="mt-2 text-sm font-semibold text-text-primary">{value}</p>
    </div>
  )
}
