export const THEME_IDS = [
  'neural-dark',
  'quantum-glass',
  'terminal-pro',
  'midnight-gold',
  'synthwave',
  'light-professional',
]

export const THEMES = [
  {
    id: 'neural-dark',
    name: 'Neural Dark',
    description: 'Deep black with neon cyan execution glow.',
    preview: 'linear-gradient(135deg, #05070f, #0a1224 45%, #0c1f36)',
    accent: '#00e7ff',
    mode: 'dark',
    tradingViewTheme: 'dark',
  },
  {
    id: 'quantum-glass',
    name: 'Quantum Glass',
    description: 'Holographic glassmorphism with soft cyan haze.',
    preview: 'linear-gradient(135deg, rgba(13,34,49,0.94), rgba(18,54,73,0.8), rgba(9,33,47,0.85))',
    accent: '#70f0ff',
    mode: 'dark',
    tradingViewTheme: 'dark',
  },
  {
    id: 'terminal-pro',
    name: 'Terminal Pro',
    description: 'Matte black command center with phosphor green.',
    preview: 'linear-gradient(135deg, #060908, #0a120b 45%, #0f1b10)',
    accent: '#38ff7a',
    mode: 'dark',
    tradingViewTheme: 'dark',
  },
  {
    id: 'midnight-gold',
    name: 'Midnight Gold',
    description: 'Luxury hedge-fund desk with gold accents.',
    preview: 'linear-gradient(135deg, #080809, #141214 45%, #1b1610)',
    accent: '#d9b45f',
    mode: 'dark',
    tradingViewTheme: 'dark',
  },
  {
    id: 'synthwave',
    name: 'Synthwave',
    description: 'Cyberpunk violet-pink gradient terminal.',
    preview: 'linear-gradient(135deg, #11051f, #1f0d44 45%, #390a4c)',
    accent: '#ff47c5',
    mode: 'dark',
    tradingViewTheme: 'dark',
  },
  {
    id: 'light-professional',
    name: 'Light Professional',
    description: 'Ultra-clean institutional light workspace.',
    preview: 'linear-gradient(135deg, #f6f8fc, #eef2f8 45%, #e9eef5)',
    accent: '#2563eb',
    mode: 'light',
    tradingViewTheme: 'light',
  },
]

export const THEME_MAP = THEMES.reduce((acc, theme) => {
  acc[theme.id] = theme
  return acc
}, {})
