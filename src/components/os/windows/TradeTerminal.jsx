import { useEffect, useState } from 'react'
import { motion } from 'framer-motion'
import {
  ArrowUpRight, ArrowDownRight, DollarSign, ShieldCheck,
  Target, AlertTriangle, Zap, TrendingUp
} from 'lucide-react'
import { useMarketStore, useSignalStore } from '../../../store'

const ORDER_TYPES = ['Market', 'Limit', 'Stop-Loss']

export default function TradeTerminal() {
  const currentSignal = useSignalStore((state) => state.currentSignal)
  const activeSymbol = useMarketStore((state) => state.activeSymbol)
  const detectedSymbol = currentSignal.symbol || activeSymbol || 'LIVE SYMBOL'
  const [side, setSide] = useState('buy')
  const [orderType, setOrderType] = useState('Market')
  const [quantity, setQuantity] = useState(10)
  const [price, setPrice] = useState('')
  const [stopLoss, setStopLoss] = useState('')
  const [takeProfit, setTakeProfit] = useState('')
  const [orders, setOrders] = useState([])

  useEffect(() => {
    if (currentSignal.entryPrice) setPrice(String(currentSignal.entryPrice))
    if (currentSignal.stopLoss) setStopLoss(String(currentSignal.stopLoss))
    if (currentSignal.takeProfit) setTakeProfit(String(currentSignal.takeProfit))
  }, [currentSignal.entryPrice, currentSignal.stopLoss, currentSignal.takeProfit])

  const riskReward = stopLoss && takeProfit && price
    ? ((parseFloat(takeProfit) - parseFloat(price)) / (parseFloat(price) - parseFloat(stopLoss))).toFixed(2)
    : '--'

  const estimatedCost = Number.isFinite(parseFloat(price)) ? (parseFloat(price) * quantity).toLocaleString() : '--'

  const handleSubmit = (e) => {
    e.preventDefault()
    const newOrder = {
      id: Date.now(),
      side,
      symbol: detectedSymbol,
      qty: quantity,
      price: price || 'market',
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
            <p className="mono">PAPER TRADING / AI-ASSISTED</p>
          </div>
        </div>
        <span className="trade-paper-badge mono">{detectedSymbol}</span>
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
            <label>Price</label>
            <input type="text" value={price} onChange={e => setPrice(e.target.value)} placeholder="Live entry pending" />
          </div>
          <div className="trade-field">
            <label><ShieldCheck size={11} /> Stop Loss</label>
            <input type="text" value={stopLoss} onChange={e => setStopLoss(e.target.value)} placeholder="Pending" />
          </div>
          <div className="trade-field">
            <label><Target size={11} /> Take Profit</label>
            <input type="text" value={takeProfit} onChange={e => setTakeProfit(e.target.value)} placeholder="Pending" />
          </div>
          <div className="trade-field">
            <label>R:R Ratio</label>
            <div className="trade-rr-display mono">{riskReward}</div>
          </div>
        </div>

        <div className="trade-risk-strip">
          <AlertTriangle size={12} />
          <span>Paper trade only. Estimated cost: {estimatedCost}</span>
        </div>

        <button type="submit" className={`trade-execute-btn ${side}`}>
          <Zap size={14} />
          EXECUTE {side.toUpperCase()} ORDER
        </button>
      </form>

      <div className="trade-orders">
        <h3><TrendingUp size={14} /> ORDER HISTORY</h3>
        <div className="trade-order-list">
          {orders.length === 0 && (
            <div className="trade-order-row">
              <span className="trade-order-symbol">No paper orders yet</span>
              <span className="mono">Waiting for live market signal</span>
            </div>
          )}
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
              <span className="mono">{order.qty} x {order.price}</span>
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
