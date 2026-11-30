import { useEffect, useState, type ReactNode } from 'react'
import type {
  BusinessProfileSettings,
  InventorySettings,
  PosCheckoutSettings,
  ReceiptSettings,
  SecuritySettings,
  SystemSettings,
} from '../types'
import { SettingsContext } from './settingsContextDef'
import {
  DEFAULT_SYSTEM_SETTINGS,
  getInitialSystemSettings,
  SETTINGS_STORAGE_KEY,
} from './settingsUtils'

export interface SettingsProviderProps {
  children: ReactNode
}

export function SettingsProvider({ children }: SettingsProviderProps) {
  const [settings, setSettings] = useState<SystemSettings>(getInitialSystemSettings)

  useEffect(() => {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings))
    } catch {
      // Ignore localStorage error
    }
  }, [settings])

  const updateBusinessSettings = (partial: Partial<BusinessProfileSettings>) => {
    setSettings((prev) => ({
      ...prev,
      business: { ...prev.business, ...partial },
    }))
  }

  const updateReceiptSettings = (partial: Partial<ReceiptSettings>) => {
    setSettings((prev) => ({
      ...prev,
      receipt: { ...prev.receipt, ...partial },
    }))
  }

  const updatePosCheckoutSettings = (partial: Partial<PosCheckoutSettings>) => {
    setSettings((prev) => ({
      ...prev,
      posCheckout: { ...prev.posCheckout, ...partial },
    }))
  }

  const updateInventorySettings = (partial: Partial<InventorySettings>) => {
    setSettings((prev) => ({
      ...prev,
      inventory: { ...prev.inventory, ...partial },
    }))
  }

  const updateSecuritySettings = (partial: Partial<SecuritySettings>) => {
    setSettings((prev) => ({
      ...prev,
      security: { ...prev.security, ...partial },
    }))
  }

  const resetAllSettingsToDefault = () => {
    setSettings(DEFAULT_SYSTEM_SETTINGS)
  }

  return (
    <SettingsContext.Provider
      value={{
        settings,
        updateBusinessSettings,
        updateReceiptSettings,
        updatePosCheckoutSettings,
        updateInventorySettings,
        updateSecuritySettings,
        resetAllSettingsToDefault,
      }}
    >
      {children}
    </SettingsContext.Provider>
  )
}

export default SettingsProvider
