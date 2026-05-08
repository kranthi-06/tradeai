import { Bot, Send } from 'lucide-react'

export default function AIMarketCopilot() {
  return (
    <section className="copilot-os-window">
      <div className="os-panel-heading">
        <div>
          <p className="panel-eyebrow">Execution Copilot</p>
          <h2>Ask the desk brain</h2>
        </div>
        <Bot size={18} className="text-neon-cyan" />
      </div>
      <div className="copilot-transcript">
        <div className="chat-bubble assistant">
          I am connected to the Market OS context. Open a symbol window, then ask for risk, confluence, or liquidity reasoning.
        </div>
      </div>
      <form className="copilot-form" onSubmit={(event) => event.preventDefault()}>
        <input placeholder="Ask about RELIANCE.NS liquidity, BTC trend breaks, or current AI confluence..." />
        <button type="submit" title="Send">
          <Send size={15} />
        </button>
      </form>
    </section>
  )
}
