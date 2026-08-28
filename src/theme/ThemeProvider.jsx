import { createContext, useContext, useEffect, useState, useCallback, useMemo } from 'react'

const STORAGE_KEY = 'neurotrade-theme'
const THEMES = ['research-dark', 'research-light']

const ThemeContext = createContext({
  theme: 'research-dark',
  setTheme: () => {},
  toggleTheme: () => {},
  isDark: true,
})

function getSystemPreference() {
  if (typeof window === 'undefined') return 'research-dark'
  return window.matchMedia?.('(prefers-color-scheme: light)').matches
    ? 'research-light'
    : 'research-dark'
}

function getInitialTheme() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY)
    if (stored && THEMES.includes(stored)) return stored
  } catch {}
  return getSystemPreference()
}

export function ThemeProvider({ children }) {
  const [theme, setThemeState] = useState(getInitialTheme)

  const setTheme = useCallback((newTheme) => {
    const validTheme = THEMES.includes(newTheme) ? newTheme : 'research-dark'
    setThemeState(validTheme)
    try { localStorage.setItem(STORAGE_KEY, validTheme) } catch {}
  }, [])

  const toggleTheme = useCallback(() => {
    setTheme(theme === 'research-dark' ? 'research-light' : 'research-dark')
  }, [theme, setTheme])

  const isDark = theme === 'research-dark'

  // Apply theme to DOM
  useEffect(() => {
    document.documentElement.setAttribute('data-theme', theme)
    document.documentElement.style.colorScheme = isDark ? 'dark' : 'light'
  }, [theme, isDark])

  // Listen for system preference changes
  useEffect(() => {
    const media = window.matchMedia('(prefers-color-scheme: light)')
    const handler = () => {
      try {
        const stored = localStorage.getItem(STORAGE_KEY)
        if (!stored) setTheme(getSystemPreference())
      } catch {}
    }
    media.addEventListener('change', handler)
    return () => media.removeEventListener('change', handler)
  }, [setTheme])

  const value = useMemo(() => ({ theme, setTheme, toggleTheme, isDark }), [theme, setTheme, toggleTheme, isDark])

  return (
    <ThemeContext.Provider value={value}>
      {children}
    </ThemeContext.Provider>
  )
}

export function useTheme() {
  return useContext(ThemeContext)
}

export { THEMES }
