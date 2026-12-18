import { useState } from 'react'
import LiveChart from '../../LiveChart'

const LAB_TIMEFRAMES = ['1d', '1w', '1m', '3m', '1y']

export default function TradingViewSurface({ symbol }) {
  const [timeframe, setTimeframe] = useState('1d')

  return (
    <div className="tradingview-surface" style={{ display: 'flex', flexDirection: 'column', height: '100%' }}>
      <div className="tradingview-header" style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
        <div>
          <p className="panel-eyebrow">Live Market Chart</p>
          <h2 className="text-sm font-semibold text-text-primary">{symbol}</h2>
        </div>
        <div style={{ display: 'flex', gap: '4px' }}>
          {LAB_TIMEFRAMES.map((tf) => (
            <button
              key={tf}
              type="button"
              onClick={() => setTimeframe(tf)}
              className={`nt-tab-pill ${timeframe === tf ? 'active' : ''}`}
              style={{ padding: '2px 7px', fontSize: '10px', textTransform: 'uppercase' }}
            >
              {tf}
            </button>
          ))}
        </div>
      </div>
      <div style={{ flex: 1, minHeight: 0, width: '100%' }}>
        <LiveChart
          symbol={symbol}
          timeframe={timeframe}
          activeIndicators={['volume', 'ema20']}
          height="100%"
          compact
        />
      </div>
    </div>
  )
}
