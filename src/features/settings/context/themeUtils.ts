import type { ThemeConfig, ThemePreset } from '../types'

export const THEME_STORAGE_KEY = 'retail_pos_theme_config'

export const DEFAULT_THEME: ThemeConfig = {
  primaryColor: '#6B336F',
  sidebarColor: '#2B1734',
  appBgColor: '#F1F2F5',
  surfaceColor: '#FFFFFF',
  activePreset: 'plum',
  mode: 'light',
  borderRadius: 'rounded-xl',
}

export const THEME_PRESETS: ThemePreset[] = [
  {
    id: 'plum',
    name: 'Imperial Plum',
    description: 'The official regal brand theme with deep berry tones and midnight plum sidebar.',
    primaryColor: '#6B336F',
    sidebarColor: '#2B1734',
    appBgColor: '#F1F2F5',
    surfaceColor: '#FFFFFF',
    badgeColor: '#6B336F',
  },
  {
    id: 'emerald',
    name: 'Emerald Merchant',
    description: 'Classic banking & organic retail feel with forest emerald and deep green navigation.',
    primaryColor: '#059669',
    sidebarColor: '#064E3B',
    appBgColor: '#F1F5F2',
    surfaceColor: '#FFFFFF',
    badgeColor: '#059669',
  },
  {
    id: 'indigo',
    name: 'Deep Ocean Indigo',
    description: 'Corporate analytical theme with vibrant sapphire blue and midnight navy.',
    primaryColor: '#2563EB',
    sidebarColor: '#0F172A',
    appBgColor: '#F1F5F9',
    surfaceColor: '#FFFFFF',
    badgeColor: '#2563EB',
  },
  {
    id: 'slate',
    name: 'Executive Slate',
    description: 'High-contrast monochrome minimalism with cool steel gray and obsidian tones.',
    primaryColor: '#334155',
    sidebarColor: '#090D16',
    appBgColor: '#F1F2F6',
    surfaceColor: '#FFFFFF',
    badgeColor: '#334155',
  },
  {
    id: 'burgundy',
    name: 'Royal Burgundy',
    description: 'Luxurious wine & crimson branding for boutique, fashion, and luxury retail stores.',
    primaryColor: '#9F1239',
    sidebarColor: '#270812',
    appBgColor: '#FAF2F4',
    surfaceColor: '#FFFFFF',
    badgeColor: '#9F1239',
  },
  {
    id: 'teal',
    name: 'Modern Cyber Teal',
    description: 'Fresh tech-forward aesthetic with crisp cyan teal and deep charcoal slate.',
    primaryColor: '#0D9488',
    sidebarColor: '#111D22',
    appBgColor: '#F0FDF9',
    surfaceColor: '#FFFFFF',
    badgeColor: '#0D9488',
  },
  {
    id: 'amber',
    name: 'Artisan Bronze',
    description: 'Warm artisan & coffeehouse aesthetic with golden amber and rich espresso wood.',
    primaryColor: '#B45309',
    sidebarColor: '#1C1917',
    appBgColor: '#FBF7F0',
    surfaceColor: '#FFFFFF',
    badgeColor: '#B45309',
  },
]

export function hexToRgb(hex: string): { r: number; g: number; b: number } | null {
  const clean = hex.replace('#', '')
  if (clean.length !== 6) return null
  const num = parseInt(clean, 16)
  if (isNaN(num)) return null
  return {
    r: (num >> 16) & 255,
    g: (num >> 8) & 255,
    b: num & 255,
  }
}

export function deriveHover(hex: string): string {
  const rgb = hexToRgb(hex)
  if (!rgb) return hex
  const r = Math.max(0, Math.round(rgb.r * 0.82))
  const g = Math.max(0, Math.round(rgb.g * 0.82))
  const b = Math.max(0, Math.round(rgb.b * 0.82))
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`
}

export function deriveSelected(hex: string): string {
  const rgb = hexToRgb(hex)
  if (!rgb) return '#F2E8F3'
  // 10% tint blend with pure white
  const r = Math.round(rgb.r * 0.10 + 255 * 0.90)
  const g = Math.round(rgb.g * 0.10 + 255 * 0.90)
  const b = Math.round(rgb.b * 0.10 + 255 * 0.90)
  return `#${((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1)}`
}

export function deriveOnPrimary(hex: string): string {
  const rgb = hexToRgb(hex)
  if (!rgb) return '#FFFFFF'
  const luminance = (0.299 * rgb.r + 0.587 * rgb.g + 0.114 * rgb.b) / 255
  return luminance > 0.62 ? '#1F1622' : '#FFFFFF'
}

export function applyThemeToDom(theme: ThemeConfig) {
  if (typeof document === 'undefined') return
  const root = document.documentElement
  root.style.setProperty('--color-primary', theme.primaryColor)
  root.style.setProperty('--color-primary-hover', deriveHover(theme.primaryColor))
  root.style.setProperty('--color-selected', deriveSelected(theme.primaryColor))
  root.style.setProperty('--color-on-primary', deriveOnPrimary(theme.primaryColor))
  root.style.setProperty('--color-sidebar', theme.sidebarColor)
  root.style.setProperty('--color-app', theme.appBgColor)
  root.style.setProperty('--color-surface', theme.surfaceColor || '#FFFFFF')
}

export function getInitialTheme(): ThemeConfig {
  if (typeof window === 'undefined') return DEFAULT_THEME
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<ThemeConfig>
      return {
        ...DEFAULT_THEME,
        ...parsed,
      }
    }
  } catch {
    // ignore JSON error
  }
  return DEFAULT_THEME
}
