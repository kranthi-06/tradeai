import { motion } from 'framer-motion'
import { LineChart, Line, AreaChart, Area, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts'
import { TrendingUp, Award, BarChart3, ArrowDown, Percent, Target } from 'lucide-react'
import { useBacktestStore } from '../store'

function StatCard({ icon: Icon, label, value, suffix = '', color = '#00f0ff', positive = true }) {
  return (
    <div className="card-compact p-3">
      <div className="flex items-center gap-1.5 mb-1.5">
        <Icon size={12} style={{ color }} />
        <span className="text-[10px] text-text-muted">{label}</span>
      </div>
      <p className={`text-lg font-bold mono ${positive === null ? 'text-text-primary' : positive ? 'text-neon-green' : 'text-neon-red'}`}>
        {value}{suffix}
      </p>
    </div>
  )
}

const CustomTooltip = ({ active, payload, label }) => {
  if (!active || !payload?.length) return null
  return (
    <div className="glass rounded-lg px-3 py-2 text-xs">
      <p className="text-text-muted mb-1">Day {label}</p>
      {payload.map((p, i) => (
        <p key={i} className="mono font-semibold" style={{ color: p.color }}>
          {p.name}: ₹{Number(p.value).toLocaleString()}
        </p>
      ))}
    </div>
  )
}

export default function BacktestPanel() {
  const { results, equityCurve, monthlyReturns } = useBacktestStore()

  return (
    <div className="card p-4 space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-text-secondary">AI Backtest Performance</h3>
        <div className="flex items-center gap-1 px-2 py-1 rounded-md" style={{ background: 'rgba(16,185,129,0.1)' }}>
          <TrendingUp size={10} className="text-neon-green" />
          <span className="text-[10px] text-neon-green mono font-bold">+{results.roi}% ROI</span>
        </div>
      </div>

      {/* Stats grid */}
      <div className="grid grid-cols-3 gap-2">
        <StatCard icon={Percent} label="Win Rate" value={results.winRate} suffix="%" color="#10b981" />
        <StatCard icon={Award} label="Sharpe Ratio" value={results.sharpeRatio} color="#00f0ff" positive={null} />
        <StatCard icon={ArrowDown} label="Max Drawdown" value={results.maxDrawdown} suffix="%" color="#ef4444" positive={false} />
        <StatCard icon={Target} label="Profit Factor" value={results.profitFactor} color="#8b5cf6" positive={null} />
        <StatCard icon={BarChart3} label="Total Trades" value={results.totalTrades} color="#f59e0b" positive={null} />
        <StatCard icon={TrendingUp} label="Best Trade" value={`+${results.bestTrade}`} suffix="%" color="#10b981" />
      </div>

      {/* Equity curve */}
      <div>
        <h4 className="text-xs font-semibold text-text-secondary mb-2">Equity Curve vs Benchmark</h4>
        <div className="h-[160px]">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={equityCurve}>
              <defs>
                <linearGradient id="eqGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#00f0ff" stopOpacity={0.2} />
                  <stop offset="100%" stopColor="#00f0ff" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,0.03)" />
              <XAxis dataKey="day" tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: '#64748b', fontSize: 10 }} axisLine={false} tickLine={false} tickFormatter={v => `${(v/1000).toFixed(0)}k`} />
              <Tooltip content={<CustomTooltip />} />
              <Area type="monotone" dataKey="equity" stroke="#00f0ff" fill="url(#eqGrad)" strokeWidth={2} name="AI Strategy" />
              <Line type="monotone" dataKey="benchmark" stroke="#64748b" strokeWidth={1} strokeDasharray="4 4" dot={false} name="Benchmark" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Monthly returns */}
      <div>
        <h4 className="text-xs font-semibold text-text-secondary mb-2">Monthly Returns</h4>
        <div className="h-[100px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={monthlyReturns}>
              <XAxis dataKey="month" tick={{ fill: '#64748b', fontSize: 9 }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fill: '#64748b', fontSize: 9 }} axisLine={false} tickLine={false} />
              <Bar dataKey="return" radius={[3, 3, 0, 0]} fill="#00f0ff">
                {monthlyReturns.map((entry, i) => (
                  <motion.rect key={i} fill={entry.return >= 0 ? '#10b981' : '#ef4444'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  )
}
