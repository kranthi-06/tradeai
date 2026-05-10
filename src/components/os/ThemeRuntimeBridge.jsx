import { useEffect } from 'react'
import { useOSStore } from '../../store'

export default function ThemeRuntimeBridge() {
  const { themeId, themePreviewId, cycleTheme } = useOSStore()
  const activeTheme = themePreviewId || themeId

  useEffect(() => {
    const root = document.documentElement
    root.dataset.theme = activeTheme
  }, [activeTheme])

  useEffect(() => {
    const onKeyDown = (event) => {
      if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.key.toLowerCase() === 't') {
        event.preventDefault()
        cycleTheme()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [cycleTheme])

  return null
}
