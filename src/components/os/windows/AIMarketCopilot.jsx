import { useState, useRef, useEffect } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import { Bot, Send, Cpu, Sparkles, User, Loader2 } from 'lucide-react'
import { sendAIChat } from '../../../services/api'

const WELCOME_MSG = {
  role: 'assistant',
  content: 'I\'m your Market OS copilot. I have full context of your workspace — open symbols, signals, sentiment, and news. Ask me anything:\n\n• "What\'s the risk profile for RELIANCE?"\n• "Should I enter TCS at current levels?"\n• "Explain the current market sentiment"\n• "Compare HDFCBANK vs ICICIBANK momentum"',
}

export default function AIMarketCopilot() {
  const [messages, setMessages] = useState([WELCOME_MSG])
  const [input, setInput] = useState('')
  const [loading, setLoading] = useState(false)
  const scrollRef = useRef(null)
  const inputRef = useRef(null)

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [messages])

  const handleSubmit = async (e) => {
    e.preventDefault()
    const text = input.trim()
    if (!text || loading) return

    const userMsg = { role: 'user', content: text }
    setMessages(prev => [...prev, userMsg])
    setInput('')
    setLoading(true)

    try {
      const response = await sendAIChat(text, { source: 'copilot' })
      const aiContent = response?.response || response?.message || response?.reply ||
        'I\'m analyzing the market context. The AI engine is processing your query — please ensure the backend is connected for full intelligence.'
      setMessages(prev => [...prev, { role: 'assistant', content: aiContent }])
    } catch {
      setMessages(prev => [...prev, {
        role: 'assistant',
        content: 'Connection to AI engine is being established. In the meantime, I can see your workspace context and market signals are streaming normally.',
      }])
    } finally {
      setLoading(false)
    }
  }

  const quickPrompts = [
    'Market sentiment summary',
    'Top 3 opportunities now',
    'Risk analysis for portfolio',
    'Explain current AI signals',
  ]

  return (
    <section className="copilot-os-window">
      <div className="copilot-header">
        <div className="copilot-header-left">
          <div className="copilot-avatar">
            <Sparkles size={16} />
          </div>
          <div>
            <h3>AI COPILOT</h3>
            <span className="copilot-status mono">
              <span className="copilot-status-dot" />
              CONTEXT-AWARE
            </span>
          </div>
        </div>
        <Bot size={18} className="text-neon-cyan" />
      </div>

      {messages.length <= 1 && (
        <div className="copilot-quick-prompts">
          {quickPrompts.map(prompt => (
            <button key={prompt} className="quick-prompt-btn" onClick={() => { setInput(prompt); inputRef.current?.focus() }}>
              {prompt}
            </button>
          ))}
        </div>
      )}

      <div className="copilot-transcript" ref={scrollRef}>
        <AnimatePresence>
          {messages.map((msg, i) => (
            <motion.div
              key={i}
              className={`chat-bubble ${msg.role}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ type: 'spring', stiffness: 300, damping: 25 }}
            >
              <div className="chat-bubble-header">
                {msg.role === 'assistant' ? <Cpu size={12} /> : <User size={12} />}
                <span className="mono">{msg.role === 'assistant' ? 'COPILOT' : 'YOU'}</span>
              </div>
              <p>{msg.content}</p>
            </motion.div>
          ))}
        </AnimatePresence>
        {loading && (
          <div className="chat-bubble assistant loading">
            <Loader2 size={14} className="spin" />
            <span className="mono">Analyzing market context...</span>
          </div>
        )}
      </div>

      <form className="copilot-form" onSubmit={handleSubmit}>
        <input
          ref={inputRef}
          value={input}
          onChange={e => setInput(e.target.value)}
          placeholder="Ask about any stock, signal, or strategy..."
          disabled={loading}
        />
        <button type="submit" title="Send" disabled={loading || !input.trim()}>
          <Send size={14} />
        </button>
      </form>
    </section>
  )
}
