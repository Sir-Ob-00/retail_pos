import { createContext } from 'react'
import type {
  BusinessProfileSettings,
  InventorySettings,
  PosCheckoutSettings,
  ReceiptSettings,
  SecuritySettings,
  SystemSettings,
} from '../types'
import { DEFAULT_SYSTEM_SETTINGS } from './settingsUtils'

export interface SettingsContextValue {
  settingsError?: string
  settings: SystemSettings
  updateBusinessSettings: (partial: Partial<BusinessProfileSettings>) => void
  updateReceiptSettings: (partial: Partial<ReceiptSettings>) => void
  updatePosCheckoutSettings: (partial: Partial<PosCheckoutSettings>) => void
  updateInventorySettings: (partial: Partial<InventorySettings>) => void
  updateSecuritySettings: (partial: Partial<SecuritySettings>) => void
  resetAllSettingsToDefault: () => void
}

export const SettingsContext = createContext<SettingsContextValue>({
  settings: DEFAULT_SYSTEM_SETTINGS,
  updateBusinessSettings: () => {},
  updateReceiptSettings: () => {},
  updatePosCheckoutSettings: () => {},
  updateInventorySettings: () => {},
  updateSecuritySettings: () => {},
  resetAllSettingsToDefault: () => {},
})
