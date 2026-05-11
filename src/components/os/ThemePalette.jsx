import { useMemo } from 'react'
import { Check, Palette } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { useOSStore } from '../../store'
import { THEMES } from '../../theme/themes'

export default function ThemePalette({ open, onClose }) {
  const { themeId, setTheme, previewTheme } = useOSStore()
  const activeTheme = useMemo(() => THEMES.find((item) => item.id === themeId), [themeId])

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="theme-palette"
          initial={{ opacity: 0, y: 12, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 8, scale: 0.98 }}
          transition={{ duration: 0.22, ease: 'easeOut' }}
        >
          <div className="theme-palette-header">
            <div>
              <p className="mono text-[10px]">THEME ENGINE</p>
              <strong>Visual Theme Palette</strong>
            </div>
            <button type="button" className="btn-ghost" onClick={onClose}>
              <Palette size={14} />
              Close
            </button>
          </div>
          <div className="theme-grid">
            {THEMES.map((theme) => {
              const selected = theme.id === themeId
              return (
                <button
                  key={theme.id}
                  className={`theme-card ${selected ? 'active' : ''}`}
                  style={{ '--preview': theme.preview, '--accent': theme.accent }}
                  onMouseEnter={() => previewTheme(theme.id)}
                  onMouseLeave={() => previewTheme(null)}
                  onClick={() => setTheme(theme.id)}
                >
                  <span className="theme-swatch" />
                  <span className="theme-name">
                    {theme.name}
                    {selected && <Check size={14} />}
                  </span>
                  <span className="theme-description">{theme.description}</span>
                </button>
              )
            })}
          </div>
          <p className="theme-active-note mono text-[10px]">
            ACTIVE: {activeTheme?.name || 'Neural Blue'}
          </p>
        </motion.div>
      )}
    </AnimatePresence>
  )
}
