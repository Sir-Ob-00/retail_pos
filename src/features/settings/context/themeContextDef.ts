import { createContext } from 'react'
import type { ThemeConfig, ThemePreset } from '../types'
import { DEFAULT_THEME, THEME_PRESETS } from './themeUtils'

export interface ThemeContextValue {
  theme: ThemeConfig
  presets: ThemePreset[]
  setPrimaryColor: (color: string) => void
  setSidebarColor: (color: string) => void
  setAppBgColor: (color: string) => void
  setSurfaceColor: (color: string) => void
  setCustomTheme: (partial: Partial<ThemeConfig>) => void
  applyPreset: (presetId: string) => void
  resetToDefaultTheme: () => void
}

export const ThemeContext = createContext<ThemeContextValue>({
  theme: DEFAULT_THEME,
  presets: THEME_PRESETS,
  setPrimaryColor: () => {},
  setSidebarColor: () => {},
  setAppBgColor: () => {},
  setSurfaceColor: () => {},
  setCustomTheme: () => {},
  applyPreset: () => {},
  resetToDefaultTheme: () => {},
})
