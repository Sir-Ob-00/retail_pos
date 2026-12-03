import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useAuth } from '../../auth/context/useAuth'
import type { BusinessMembership } from '../../auth/types'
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
  businessDefaults,
  businessSettingsKey,
  SETTINGS_CHANGED,
  getInitialSystemSettings,
} from './settingsUtils'

export interface SettingsProviderProps {
  children: ReactNode
}

export function SettingsProvider({ children }: SettingsProviderProps) {
  const { session } = useAuth()
  const business = session?.user?.memberships?.find((m) => m.businessId === session.activeBusiness.businessId) || session?.activeBusiness
  return <BusinessSettingsWorkspace key={business?.businessId || 'signed-out'} business={business}>{children}</BusinessSettingsWorkspace>
}

function BusinessSettingsWorkspace({ children, business }: SettingsProviderProps & { business?: BusinessMembership }) {
  const [settings, setState] = useState<SystemSettings>(() => getInitialSystemSettings(business))
  const settingsRef = useRef(settings)
  const [settingsError, setSettingsError] = useState<string | undefined>()
  useEffect(() => {
    const refresh = (event: StorageEvent) => {
      if (business && (event.key === null || event.key === businessSettingsKey(business.businessId))) {
        const next = getInitialSystemSettings(business); settingsRef.current = next; setState(next)
      }
    }
    window.addEventListener('storage', refresh)
    return () => window.removeEventListener('storage', refresh)
  }, [business])
  const setSettings = (update: SystemSettings | ((previous: SystemSettings) => SystemSettings)) => {
    if (!business) throw new Error('Select a business before changing settings.')
    const next = typeof update === 'function' ? update(settingsRef.current) : update
    // Save before publishing: a failed write must not silently change policy.
    try { window.localStorage.setItem(businessSettingsKey(business.businessId), JSON.stringify(next)) }
    catch { setSettingsError('Settings could not be saved in this browser. No changes were applied.'); return }
    setSettingsError(undefined)
    settingsRef.current = next
    setState(next)
    window.dispatchEvent(new Event(SETTINGS_CHANGED))
  }

  const updateBusinessSettings = (partial: Partial<BusinessProfileSettings>) => {
    if (partial.currency !== undefined && !/^[A-Z]{3}$/.test(partial.currency)) { setSettingsError('Choose a valid three-letter currency code.'); return }
    if (partial.timezone !== undefined) {
      try { new Intl.DateTimeFormat('en', { timeZone: partial.timezone }).format(0) }
      catch { setSettingsError('Choose a valid business timezone.'); return }
    }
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
    setSettings(businessDefaults(business))
  }

  return (
    <SettingsContext.Provider
      value={{
        settings,
        settingsError,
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
