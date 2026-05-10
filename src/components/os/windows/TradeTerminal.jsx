import { useState } from 'react'
import { motion } from 'framer-motion'
import {
  ArrowUpRight, ArrowDownRight, DollarSign, ShieldCheck,
  Target, AlertTriangle, Zap, TrendingUp
} from 'lucide-react'

const ORDER_TYPES = ['Market', 'Limit', 'Stop-Loss']

export default function TradeTerminal() {
  const [side, setSide] = useState('buy')
  const [orderType, setOrderType] = useState('Market')
  const [quantity, setQuantity] = useState(10)
  const [price, setPrice] = useState('2945.20')
  const [stopLoss, setStopLoss] = useState('2890.00')
  const [takeProfit, setTakeProfit] = useState('3050.00')
  const [orders, setOrders] = useState([
    { id: 1, side: 'buy', symbol: 'RELIANCE', qty: 10, price: '2920.00', status: 'filled', time: '14:32:15', pnl: '+2,520' },
    { id: 2, side: 'sell', symbol: 'TCS', qty: 5, price: '3955.00', status: 'filled', time: '14:28:40', pnl: '-1,250' },
    { id: 3, side: 'buy', symbol: 'HDFCBANK', qty: 15, price: '1635.00', status: 'pending', time: '14:35:22', pnl: '--' },
  ])

  const riskReward = stopLoss && takeProfit && price
    ? ((parseFloat(takeProfit) - parseFloat(price)) / (parseFloat(price) - parseFloat(stopLoss))).toFixed(2)
    : '--'

  const handleSubmit = (e) => {
    e.preventDefault()
    const newOrder = {
      id: Date.now(),
      side,
      symbol: 'RELIANCE',
      qty: quantity,
      price,
      status: 'pending',
      time: new Date().toLocaleTimeString('en-IN', { hour12: false }),
      pnl: '--',
    }
    setOrders(prev => [newOrder, ...prev])
  }

  return (
    <section className="trade-terminal">
      <div className="trade-terminal-header">
        <div className="trade-title-group">
          <DollarSign size={18} className="text-neon-cyan" />
          <div>
            <h2>TRADE TERMINAL</h2>
            <p className="mono">PAPER TRADING • AI-ASSISTED</p>
          </div>
        </div>
        <span className="trade-paper-badge mono">SIMULATION MODE</span>
      </div>

      <form className="trade-form" onSubmit={handleSubmit}>
        <div className="trade-side-toggle">
          <button type="button" className={`trade-side-btn buy ${side === 'buy' ? 'active' : ''}`} onClick={() => setSide('buy')}>
            <ArrowUpRight size={14} /> BUY / LONG
          </button>
          <button type="button" className={`trade-side-btn sell ${side === 'sell' ? 'active' : ''}`} onClick={() => setSide('sell')}>
            <ArrowDownRight size={14} /> SELL / SHORT
          </button>
        </div>

        <div className="trade-form-grid">
          <div className="trade-field">
            <label>Order Type</label>
            <select value={orderType} onChange={e => setOrderType(e.target.value)}>
              {ORDER_TYPES.map(t => <option key={t}>{t}</option>)}
            </select>
          </div>
          <div className="trade-field">
            <label>Quantity</label>
            <input type="number" value={quantity} onChange={e => setQuantity(parseInt(e.target.value) || 0)} min="1" />
          </div>
          <div className="trade-field">
            <label>Price (₹)</label>
            <input type="text" value={price} onChange={e => setPrice(e.target.value)} />
          </div>
          <div className="trade-field">
            <label><ShieldCheck size={11} /> Stop Loss</label>
            <input type="text" value={stopLoss} onChange={e => setStopLoss(e.target.value)} />
          </div>
          <div className="trade-field">
            <label><Target size={11} /> Take Profit</label>
            <input type="text" value={takeProfit} onChange={e => setTakeProfit(e.target.value)} />
          </div>
          <div className="trade-field">
            <label>R:R Ratio</label>
            <div className="trade-rr-display mono">{riskReward}</div>
          </div>
        </div>

        <div className="trade-risk-strip">
          <AlertTriangle size={12} />
          <span>Paper trade — no real money at risk. Estimated cost: ₹{(parseFloat(price || 0) * quantity).toLocaleString()}</span>
        </div>

        <button type="submit" className={`trade-execute-btn ${side}`}>
          <Zap size={14} />
          EXECUTE {side.toUpperCase()} ORDER
        </button>
      </form>

      <div className="trade-orders">
        <h3><TrendingUp size={14} /> ORDER HISTORY</h3>
        <div className="trade-order-list">
          {orders.map(order => (
            <motion.div
              key={order.id}
              className={`trade-order-row ${order.side}`}
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
            >
              <div className={`trade-order-side ${order.side}`}>
                {order.side === 'buy' ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
                {order.side.toUpperCase()}
              </div>
              <span className="trade-order-symbol">{order.symbol}</span>
              <span className="mono">{order.qty} × ₹{order.price}</span>
              <span className={`trade-order-status ${order.status}`}>{order.status}</span>
              <span className={`trade-order-pnl mono ${order.pnl.startsWith('+') ? 'up' : order.pnl.startsWith('-') ? 'down' : ''}`}>
                {order.pnl}
              </span>
              <span className="trade-order-time mono">{order.time}</span>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  )
}
