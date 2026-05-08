import { motion } from 'framer-motion'
import {
  AlertTriangle,
  Bell,
  Brain,
  Gauge,
  Lock,
  RadioTower,
  Shield,
  SlidersHorizontal,
  Target,
  TrendingUp,
  Zap,
} from 'lucide-react'
import AISignalPanel from './AISignalPanel'
import BacktestPanel from './BacktestPanel'
import LiveVisionPanel from './LiveVisionPanel'
import MarketOpportunities from './MarketOpportunities'
import SentimentPanel from './SentimentPanel'
import TechnicalPanel from './TechnicalPanel'
import TradingChart from './TradingChart'
import Watchlist from './Watchlist'
import SystemDiagnosticsPanel from './SystemDiagnosticsPanel'
import { useSentimentStore, useSignalStore } from '../store'

export default function WorkspacePanel({ panel }) {
  if (panel === 'signals') return <SignalsWorkspace />
  if (panel === 'charts') return <ChartsWorkspace />
  if (panel === 'analysis') return <AnalysisWorkspace />
  if (panel === 'vision') return <LiveVisionPanel />
  if (panel === 'sentiment') return <SentimentWorkspace />
  if (panel === 'opportunities') return <OpportunityWorkspace />
  if (panel === 'backtest') return <BacktestPanel />
  if (panel === 'risk') return <RiskWorkspace />
  if (panel === 'alerts') return <AlertsWorkspace />
  if (panel === 'settings') return <SettingsWorkspace />
  if (panel === 'diagnostics') return <SystemDiagnosticsPanel />
  return <HelpWorkspace />
}

function SignalsWorkspace() {
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
      <div className="xl:col-span-4"><AISignalPanel /></div>
      <div className="xl:col-span-4"><TechnicalPanel /></div>
      <div className="xl:col-span-4"><SignalWeights /></div>
      <div className="xl:col-span-12"><BacktestPanel /></div>
    </div>
  )
}

function ChartsWorkspace() {
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
      <div className="xl:col-span-9"><TradingChart /></div>
      <div className="xl:col-span-3"><Watchlist /></div>
      <div className="xl:col-span-12"><LiveVisionPanel /></div>
    </div>
  )
}

function AnalysisWorkspace() {
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
      <div className="xl:col-span-4"><TechnicalPanel /></div>
      <div className="xl:col-span-4"><AISignalPanel /></div>
      <div className="xl:col-span-4"><SignalWeights /></div>
      <div className="xl:col-span-12"><BacktestPanel /></div>
    </div>
  )
}

function SentimentWorkspace() {
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
      <div className="xl:col-span-5"><SentimentPanel /></div>
      <div className="xl:col-span-7"><SectorStrength /></div>
    </div>
  )
}

function OpportunityWorkspace() {
  const { trendingStocks } = useSentimentStore()
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
      <div className="xl:col-span-4"><MarketOpportunities /></div>
      <div className="card p-4 xl:col-span-8">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-sm font-semibold text-text-secondary">AI Stock Opportunity Scanner</h3>
          <span className="mono rounded-lg bg-neon-green/10 px-2 py-1 text-[10px] font-bold text-neon-green">FREE DATA SOURCES</span>
        </div>
        <div className="overflow-hidden rounded-lg border border-white/6">
          <div className="grid grid-cols-5 bg-white/[0.03] px-3 py-2 text-[10px] font-semibold text-text-muted">
            <span>Rank</span>
            <span>Symbol</span>
            <span>AI Score</span>
            <span>Mode</span>
            <span>Reason</span>
          </div>
          {trendingStocks.map((stock, index) => (
            <div key={stock.symbol} className="grid grid-cols-5 items-center border-t border-white/5 px-3 py-2 text-xs">
              <span className="mono text-text-muted">#{index + 1}</span>
              <span className="font-semibold text-text-primary">{stock.symbol}</span>
              <span className="mono font-bold text-neon-green">{stock.score}%</span>
              <span className="text-text-secondary">{stock.category}</span>
              <span className="text-text-muted">{stock.momentum.toLowerCase()} momentum / {stock.recommendation}</span>
            </div>
          ))}
        </div>
      </div>
      <div className="xl:col-span-12"><SectorStrength /></div>
    </div>
  )
}

function RiskWorkspace() {
  const currentSignal = useSignalStore((state) => state.currentSignal)
  const riskItems = [
    { label: 'Position Risk', value: '1.25%', icon: Shield, color: '#10b981' },
    { label: 'Max Drawdown Guard', value: '8.4%', icon: Lock, color: '#00f0ff' },
    { label: 'ATR Stop Distance', value: '2.0x', icon: SlidersHorizontal, color: '#f59e0b' },
    { label: 'Trade Quality', value: `${currentSignal.confidence}%`, icon: Gauge, color: '#8b5cf6' },
  ]

  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-12">
      <div className="card p-4 xl:col-span-8">
        <h3 className="mb-4 text-sm font-semibold text-text-secondary">Risk Manager</h3>
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {riskItems.map((item) => <ControlCard key={item.label} {...item} />)}
        </div>
      </div>
      <div className="xl:col-span-4"><AISignalPanel /></div>
    </div>
  )
}

function AlertsWorkspace() {
  const alerts = [
    { label: 'Breakout Watch', detail: 'RELIANCE compressing below resistance', level: 'HIGH' },
    { label: 'Volume Spike', detail: 'ICICIBANK 2.1x above baseline', level: 'HIGH' },
    { label: 'Trend Rotation', detail: 'IT sector strength improving', level: 'MEDIUM' },
    { label: 'Risk Guard', detail: 'Avoid fresh longs below EMA50', level: 'MEDIUM' },
  ]

  return (
    <div className="card p-4">
      <div className="mb-4 flex items-center justify-between">
        <h3 className="text-sm font-semibold text-text-secondary">Smart Alerts</h3>
        <span className="mono rounded-lg bg-neon-cyan/10 px-2 py-1 text-[10px] text-neon-cyan">LIVE RULES</span>
      </div>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        {alerts.map((alert) => (
          <div key={alert.label} className="rounded-lg border border-white/6 bg-white/[0.03] p-3">
            <div className="mb-2 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Bell size={14} className="text-neon-cyan" />
                <span className="text-sm font-semibold text-text-primary">{alert.label}</span>
              </div>
              <span className={`mono text-[10px] ${alert.level === 'HIGH' ? 'text-neon-red' : 'text-neon-orange'}`}>{alert.level}</span>
            </div>
            <p className="text-xs text-text-secondary">{alert.detail}</p>
          </div>
        ))}
      </div>
    </div>
  )
}

function SettingsWorkspace() {
  return (
    <div className="grid grid-cols-1 gap-4 xl:grid-cols-3">
      <ControlCard label="Backend" value="FastAPI :8000" icon={RadioTower} color="#00f0ff" />
      <ControlCard label="Desktop Overlay" value="Electron always-on-top" icon={Brain} color="#8b5cf6" />
      <ControlCard label="Vision Runtime" value="OpenCV + YOLOv8" icon={Zap} color="#10b981" />
    </div>
  )
}

function HelpWorkspace() {
  return (
    <div className="card p-6">
      <h3 className="mb-3 text-sm font-semibold text-text-secondary">NeuroTrade AI System Map</h3>
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        <ControlCard label="Website" value="Market intelligence dashboard" icon={TrendingUp} color="#00f0ff" />
        <ControlCard label="Desktop" value="Floating live overlay" icon={Brain} color="#8b5cf6" />
        <ControlCard label="Vision" value="Universal chart reader" icon={Target} color="#10b981" />
      </div>
    </div>
  )
}

function SignalWeights() {
  const weights = [
    { label: 'RSI', value: 20, color: '#00f0ff' },
    { label: 'MACD', value: 20, color: '#8b5cf6' },
    { label: 'Candle Pattern', value: 25, color: '#10b981' },
    { label: 'Volume', value: 15, color: '#f59e0b' },
    { label: 'Trend Direction', value: 20, color: '#ec4899' },
  ]

  return (
    <div className="card p-4">
      <h3 className="mb-4 text-sm font-semibold text-text-secondary">Weighted Signal Engine</h3>
      <div className="space-y-3">
        {weights.map((item, index) => (
          <div key={item.label}>
            <div className="mb-1 flex items-center justify-between">
              <span className="text-xs text-text-secondary">{item.label}</span>
              <span className="mono text-xs font-bold" style={{ color: item.color }}>{item.value}%</span>
            </div>
            <div className="h-1.5 overflow-hidden rounded-full bg-white/5">
              <motion.div
                className="h-full rounded-full"
                style={{ background: item.color }}
                initial={{ width: 0 }}
                animate={{ width: `${item.value * 4}%` }}
                transition={{ duration: 0.8, delay: index * 0.05 }}
              />
            </div>
          </div>
        ))}
      </div>
      <p className="mt-4 rounded-lg border border-neon-cyan/10 bg-neon-cyan/5 px-3 py-2 text-xs text-text-secondary">
        Current model blends technical, visual, volume, trend, and sentiment evidence before emitting BUY, SELL, or HOLD.
      </p>
    </div>
  )
}

function SectorStrength() {
  const sectors = [
    { name: 'Banking', score: 88, trend: 'Strong', color: '#10b981' },
    { name: 'Energy', score: 82, trend: 'Strong', color: '#00f0ff' },
    { name: 'IT', score: 76, trend: 'Improving', color: '#8b5cf6' },
    { name: 'Auto', score: 69, trend: 'Neutral', color: '#f59e0b' },
    { name: 'FMCG', score: 61, trend: 'Defensive', color: '#ec4899' },
  ]

  return (
    <div className="card p-4">
      <h3 className="mb-4 text-sm font-semibold text-text-secondary">Sector Strength Analysis</h3>
      <div className="space-y-3">
        {sectors.map((sector) => (
          <div key={sector.name} className="grid grid-cols-[110px_1fr_80px] items-center gap-3">
            <span className="text-xs font-semibold text-text-primary">{sector.name}</span>
            <div className="h-2 overflow-hidden rounded-full bg-white/5">
              <motion.div className="h-full rounded-full" style={{ background: sector.color }} initial={{ width: 0 }} animate={{ width: `${sector.score}%` }} />
            </div>
            <span className="text-right text-[11px] text-text-muted">{sector.trend}</span>
          </div>
        ))}
      </div>
    </div>
  )
}

function ControlCard({ icon: Icon, label, value, color }) {
  return (
    <div className="rounded-lg border border-white/6 bg-white/[0.03] p-4">
      <div className="mb-3 flex h-9 w-9 items-center justify-center rounded-lg border" style={{ color, background: `${color}12`, borderColor: `${color}35` }}>
        <Icon size={16} />
      </div>
      <p className="text-[11px] text-text-muted">{label}</p>
      <p className="mt-1 text-sm font-semibold text-text-primary">{value}</p>
    </div>
  )
}
