import { useEffect, useMemo, useState } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Bell, ChevronDown, Search, User, Wifi, WifiOff, X, Zap } from 'lucide-react'
import { useMarketStore, useSentimentStore, useUIStore } from '../store'
import { cleanSymbol, formatPercent, formatPrice, isNumber, movementTone } from './LiveDataStates'

export default function TopBar() {
  const { activeSymbol, watchlist, setActiveSymbol } = useMarketStore()
  const { activePanel, backendConnected } = useUIStore()
  const { news } = useSentimentStore()
  const [time, setTime] = useState(new Date())
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')

  useEffect(() => {
    const interval = setInterval(() => setTime(new Date()), 1000)
    return () => clearInterval(interval)
  }, [])

  const panelTitles = {
    dashboard: 'AI Market Intelligence Hub',
    opportunities: 'AI Stock Opportunities',
    intelligence: 'Live Market Intelligence',
    sentiment: 'Market Sentiment',
    alerts: 'Smart Alerts',
    watchlist: 'Personal Watchlist',
    assistant: 'AI Market Copilot',
    settings: 'Settings',
  }

  const searchResults = useMemo(() => {
    const query = searchQuery.trim().toLowerCase()
    if (!query) return []
    return watchlist
      .filter((stock) => `${stock.symbol} ${stock.name}`.toLowerCase().includes(query))
      .slice(0, 6)
  }, [searchQuery, watchlist])

  function selectSearchResult(symbol) {
    setActiveSymbol(symbol)
    setSearchOpen(false)
    setSearchQuery('')
  }

  return (
    <header className="topbar glass-strong">
      <div className="min-w-0">
        <h2 className="truncate text-lg font-semibold text-text-primary">{panelTitles[activePanel] || 'NeuroTrade AI'}</h2>
        <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px] text-text-muted">
          <span className={`inline-flex items-center gap-1.5 mono ${backendConnected ? 'text-neon-green' : 'text-text-muted'}`}>
            {backendConnected ? <Wifi size={11} /> : <WifiOff size={11} />}
            {backendConnected ? 'LIVE MARKET ENGINE' : 'CONNECTING'}
          </span>
          <span className="topbar-divider" />
          <span className="mono">NSE</span>
          <span className="topbar-divider" />
          <span className="mono">
            {time.toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false })}
          </span>
          <span className="topbar-divider" />
          <span className="mono">Active: {cleanSymbol(activeSymbol)}</span>
        </div>
      </div>

      <div className="topbar-ticker">
        {watchlist.length === 0 ? (
          <span className="mono text-[11px] text-text-muted">
            {backendConnected ? 'Loading live tickers...' : 'Waiting for live tickers...'}
          </span>
        ) : (
          watchlist.slice(0, 4).map((stock) => {
            const tone = movementTone(stock.change)
            return (
              <button
                key={stock.symbol}
                type="button"
                className="ticker-pill"
                onClick={() => setActiveSymbol(stock.symbol)}
              >
                <span className="font-medium text-text-secondary">{cleanSymbol(stock.symbol)}</span>
                <span className="mono font-semibold text-text-primary">{formatPrice(stock.price) || 'Pending'}</span>
                {isNumber(stock.change) && (
                  <span className={`mono font-semibold ${tone.text}`}>{formatPercent(stock.change)}</span>
                )}
              </button>
            )
          })
        )}
      </div>

      <div className="topbar-actions">
        <motion.button
          onClick={() => setSearchOpen((open) => !open)}
          className="icon-button"
          whileTap={{ scale: 0.95 }}
          type="button"
          title="Search"
        >
          {searchOpen ? <X size={16} /> : <Search size={16} />}
        </motion.button>

        <AnimatePresence>
          {searchOpen && (
            <motion.div
              className="search-popover glass"
              initial={{ opacity: 0, y: -8, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.98 }}
            >
              <input
                type="text"
                value={searchQuery}
                onChange={(event) => setSearchQuery(event.target.value)}
                placeholder="Search live symbols..."
                autoFocus
              />
              {searchResults.length > 0 && (
                <div className="mt-2 space-y-1">
                  {searchResults.map((stock) => (
                    <button
                      key={stock.symbol}
                      type="button"
                      className="search-result"
                      onClick={() => selectSearchResult(stock.symbol)}
                    >
                      <span>{cleanSymbol(stock.symbol)}</span>
                      <span>{formatPrice(stock.price) || 'Pending'}</span>
                    </button>
                  ))}
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>

        <div className="core-pill">
          <Zap size={12} />
          <span>Neuro Core</span>
        </div>

        <motion.button className="icon-button relative" whileTap={{ scale: 0.95 }} type="button" title="Notifications">
          <Bell size={16} />
          {news.length > 0 && (
            <span className="notification-count">{Math.min(news.length, 9)}</span>
          )}
        </motion.button>

        <motion.button className="profile-button" whileHover={{ scale: 1.02 }} type="button" title="Profile">
          <div className="profile-avatar">
            <User size={14} />
          </div>
          <ChevronDown size={12} className="text-text-muted" />
        </motion.button>
      </div>
    </header>
  )
}
