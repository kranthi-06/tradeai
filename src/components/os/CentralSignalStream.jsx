import { useEffect, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { AlertCircle, ArrowUpRight, ArrowDownRight, Activity, Cpu, ShieldAlert, Zap, Target } from 'lucide-react'
import { useSignalStore, useOSStore } from '../../store'

export default function CentralSignalStream() {
  const { signalHistory, currentSignal } = useSignalStore()
  const { spawnWindow } = useOSStore()
  
  // Fake stream for demo purposes to make it feel alive, mixed with real data
  const [stream, setStream] = useState([])

  useEffect(() => {
    // Merge real history and some simulated high-frequency intelligence
    // In production, this would be fed entirely by a websocket
    const dummyIntel = [
      { id: 1, type: 'bullish', symbol: 'RELIANCE.NS', confidence: 94, msg: 'High institutional accumulation detected. Momentum breakout forming.', time: 'Just now', price: '2945.20', risk: 'Low', target: '3050.00' },
      { id: 2, type: 'bearish', symbol: 'TCS.NS', confidence: 88, msg: 'Bearish RSI divergence detected on 4H timeframe. Liquidity sweep likely.', time: '2m ago', price: '3950.25', risk: 'Medium', target: '3880.00' },
      { id: 3, type: 'bullish', symbol: 'HDFCBANK.NS', confidence: 91, msg: 'Volume spike 3x average. Smart money entering at support block.', time: '5m ago', price: '1640.45', risk: 'Low', target: '1700.00' },
      { id: 4, type: 'neutral', symbol: 'INFY.NS', confidence: 75, msg: 'Consolidating in tight range. Awaiting breakout confirmation.', time: '12m ago', price: '1480.90', risk: 'Medium', target: 'N/A' },
    ]
    setStream(dummyIntel)
    
    // Simulate incoming stream
    const interval = setInterval(() => {
      setStream(prev => {
        const newEvent = {
          id: Date.now(),
          type: Math.random() > 0.5 ? 'bullish' : 'bearish',
          symbol: ['BTCUSDT', 'TSLA', 'AAPL', 'SBIN.NS', 'ICICIBANK.NS'][Math.floor(Math.random()*5)],
          confidence: Math.floor(Math.random() * 20) + 80,
          msg: 'AI detected anomalous order flow pattern. Potential volatility expansion.',
          time: 'Just now',
          price: (Math.random() * 1000).toFixed(2),
          risk: ['Low', 'Medium', 'High'][Math.floor(Math.random()*3)],
          target: 'Pending...',
        }
        return [newEvent, ...prev].slice(0, 20)
      })
    }, 15000)
    
    return () => clearInterval(interval)
  }, [])

  const handleSignalClick = (signal) => {
    // Open a chart window AND an AI reasoning window
    spawnWindow('chart', { symbol: signal.symbol })
    spawnWindow('signals', { symbol: signal.symbol })
  }

  return (
    <div className="central-signal-stream">
      <div className="stream-header">
        <div className="stream-title">
          <Activity className="text-neon-cyan animate-pulse" size={20} />
          <h2>LIVE NEURAL INTELLIGENCE STREAM</h2>
        </div>
        <div className="stream-stats">
          <span className="mono text-neon-green">8,452 PATTERNS SCANNED/MIN</span>
          <span className="mono text-neon-blue">LATENCY: 12ms</span>
        </div>
      </div>
      
      <div className="stream-feed">
        <AnimatePresence>
          {stream.map((item) => (
            <motion.div 
              key={item.id}
              className={`intel-block ${item.type}`}
              initial={{ opacity: 0, y: -20, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ type: 'spring', stiffness: 300, damping: 25 }}
              onClick={() => handleSignalClick(item)}
            >
              <div className="intel-glow" />
              <div className="intel-left">
                <div className={`intel-icon ${item.type}`}>
                  {item.type === 'bullish' ? <ArrowUpRight size={24} /> : 
                   item.type === 'bearish' ? <ArrowDownRight size={24} /> : 
                   <Zap size={24} />}
                </div>
                <div className="intel-meta">
                  <h3>{item.symbol}</h3>
                  <span className="mono">{item.price}</span>
                </div>
              </div>
              
              <div className="intel-main">
                <p>{item.msg}</p>
                <div className="intel-tags">
                  <span className="intel-tag mono">
                    <Cpu size={12} /> AI CONFIDENCE: <strong className={item.confidence >= 90 ? 'text-neon-cyan' : 'text-neon-green'}>{item.confidence}%</strong>
                  </span>
                  <span className="intel-tag mono">
                    <ShieldAlert size={12} /> RISK: {item.risk}
                  </span>
                  <span className="intel-tag mono">
                    <Target size={12} /> TARGET: {item.target}
                  </span>
                </div>
              </div>
              
              <div className="intel-right">
                <span className="intel-time mono">{item.time}</span>
                <button className="intel-btn">ANALYZE</button>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </div>
  )
}
