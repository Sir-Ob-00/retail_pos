import { useEffect, useState, type ReactNode } from 'react'
import type { ThemeConfig } from '../types'
import { ThemeContext } from './themeContextDef'
import {
  applyThemeToDom,
  DEFAULT_THEME,
  getInitialTheme,
  THEME_PRESETS,
  THEME_STORAGE_KEY,
} from './themeUtils'

export interface ThemeProviderProps {
  children: ReactNode
}

export function ThemeProvider({ children }: ThemeProviderProps) {
  const [theme, setTheme] = useState<ThemeConfig>(getInitialTheme)

  // Apply theme to DOM immediately on mount and on every theme change
  useEffect(() => {
    applyThemeToDom(theme)
    try {
      localStorage.setItem(THEME_STORAGE_KEY, JSON.stringify(theme))
    } catch {
      // Ignore localStorage write error
    }
  }, [theme])

  const setPrimaryColor = (color: string) => {
    setTheme((prev) => ({
      ...prev,
      primaryColor: color,
      activePreset: 'custom',
    }))
  }

  const setSidebarColor = (color: string) => {
    setTheme((prev) => ({
      ...prev,
      sidebarColor: color,
      activePreset: 'custom',
    }))
  }

  const setAppBgColor = (color: string) => {
    setTheme((prev) => ({
      ...prev,
      appBgColor: color,
      activePreset: 'custom',
    }))
  }

  const setSurfaceColor = (color: string) => {
    setTheme((prev) => ({
      ...prev,
      surfaceColor: color,
      activePreset: 'custom',
    }))
  }

  const setCustomTheme = (partial: Partial<ThemeConfig>) => {
    setTheme((prev) => ({
      ...prev,
      ...partial,
      activePreset: 'custom',
    }))
  }

  const applyPreset = (presetId: string) => {
    const preset = THEME_PRESETS.find((p) => p.id === presetId)
    if (!preset) return
    setTheme((prev) => ({
      ...prev,
      primaryColor: preset.primaryColor,
      sidebarColor: preset.sidebarColor,
      appBgColor: preset.appBgColor,
      surfaceColor: preset.surfaceColor,
      activePreset: preset.id,
    }))
  }

  const resetToDefaultTheme = () => {
    setTheme(DEFAULT_THEME)
  }

  return (
    <ThemeContext.Provider
      value={{
        theme,
        presets: THEME_PRESETS,
        setPrimaryColor,
        setSidebarColor,
        setAppBgColor,
        setSurfaceColor,
        setCustomTheme,
        applyPreset,
        resetToDefaultTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  )
}

export default ThemeProvider
