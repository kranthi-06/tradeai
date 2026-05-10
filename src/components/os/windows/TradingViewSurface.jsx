import { ExternalLink } from 'lucide-react'
import { useOSStore } from '../../../store'
import { THEME_MAP } from '../../../theme/themes'

const symbolMap = {
  'RELIANCE.NS': 'NSE:RELIANCE',
  'TCS.NS': 'NSE:TCS',
  'INFY.NS': 'NSE:INFY',
  'HDFCBANK.NS': 'NSE:HDFCBANK',
  'ICICIBANK.NS': 'NSE:ICICIBANK',
  'BTCUSDT': 'BINANCE:BTCUSDT',
  TSLA: 'NASDAQ:TSLA',
}

function tradingViewUrl(symbol, themeId) {
  const tvSymbol = encodeURIComponent(symbolMap[symbol] || symbol)
  const tvTheme = THEME_MAP[themeId]?.tradingViewTheme || 'dark'
  return `https://s.tradingview.com/widgetembed/?symbol=${tvSymbol}&interval=15&hidesidetoolbar=1&symboledit=1&saveimage=0&toolbarbg=020617&studies=[]&theme=${tvTheme}&style=1&timezone=Asia%2FKolkata&withdateranges=1&hideideas=1&studies_overrides={}&overrides={}&enabled_features=[]&disabled_features=[]`
}

export default function TradingViewSurface({ symbol }) {
  const { themeId } = useOSStore()
  return (
    <div className="tradingview-surface">
      <div className="tradingview-header">
        <div>
          <p className="panel-eyebrow">Real Market Chart</p>
          <h2 className="text-sm font-semibold text-text-primary">{symbol}</h2>
        </div>
        <a href={`https://www.tradingview.com/chart/?symbol=${encodeURIComponent(symbolMap[symbol] || symbol)}`} target="_blank" rel="noreferrer" title="Open TradingView">
          <ExternalLink size={14} />
        </a>
      </div>
      <iframe
        title={`${symbol} TradingView chart`}
        src={tradingViewUrl(symbol, themeId)}
        className="tradingview-frame"
        allowFullScreen
      />
    </div>
  )
}
