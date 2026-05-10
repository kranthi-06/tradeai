import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { Command, Search } from 'lucide-react'
import { useOSStore } from '../../store'
import { THEMES } from '../../theme/themes'

export default function CommandPalette() {
  const {
    commandPaletteOpen,
    setCommandPaletteOpen,
    cycleTheme,
    setTheme,
    togglePanel,
    setMode,
    resetWorkspace,
  } = useOSStore()
  const [query, setQuery] = useState('')

  useEffect(() => {
    const onKeyDown = (event) => {
      const openCommand = (event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k'
      if (openCommand) {
        event.preventDefault()
        setCommandPaletteOpen(!commandPaletteOpen)
      }
      if (event.key === 'Escape') {
        setCommandPaletteOpen(false)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [commandPaletteOpen, setCommandPaletteOpen])

  const commands = useMemo(
    () => [
      { id: 'cycle-theme', label: 'Cycle Theme', run: () => cycleTheme() },
      { id: 'open-news-panel', label: 'Toggle Live News Panel', run: () => togglePanel('news') },
      { id: 'open-ai-chat-panel', label: 'Toggle AI Chat Panel', run: () => togglePanel('chat') },
      { id: 'mode-focus', label: 'Switch to Focus Mode', run: () => setMode('focus') },
      { id: 'mode-multi', label: 'Switch to Multi-Monitor Mode', run: () => setMode('multi-monitor') },
      { id: 'mode-compact', label: 'Switch to Compact Mode', run: () => setMode('compact') },
      { id: 'mode-presentation', label: 'Switch to Presentation Mode', run: () => setMode('presentation') },
      { id: 'reset-workspace', label: 'Reset Workspace Layout', run: () => resetWorkspace() },
      ...THEMES.map((theme) => ({
        id: `theme-${theme.id}`,
        label: `Theme: ${theme.name}`,
        run: () => setTheme(theme.id),
      })),
    ],
    [cycleTheme, resetWorkspace, setMode, setTheme, togglePanel]
  )

  const filtered = commands.filter((cmd) => cmd.label.toLowerCase().includes(query.toLowerCase()))

  const runCommand = (fn) => {
    fn()
    setCommandPaletteOpen(false)
    setQuery('')
  }

  return (
    <AnimatePresence>
      {commandPaletteOpen && (
        <motion.div className="command-overlay" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <motion.div
            className="command-palette"
            initial={{ opacity: 0, y: 18, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
          >
            <div className="command-header">
              <Command size={14} />
              <span>Command Center</span>
            </div>
            <label className="command-search">
              <Search size={14} />
              <input
                autoFocus
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Type a command"
              />
            </label>
            <div className="command-results">
              {filtered.map((cmd) => (
                <button key={cmd.id} onClick={() => runCommand(cmd.run)}>
                  {cmd.label}
                </button>
              ))}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
