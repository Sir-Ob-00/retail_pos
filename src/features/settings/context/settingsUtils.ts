import type {
  BusinessProfileSettings,
  InventorySettings,
  PosCheckoutSettings,
  ReceiptSettings,
  SecuritySettings,
  SystemSettings,
} from '../types'
import { DEFAULT_THEME } from './themeUtils'
import type { BusinessMembership } from '../../auth/types'

export const SETTINGS_STORAGE_KEY = 'retail_pos_system_settings'
export const SETTINGS_CHANGED = 'retail-pos-business-settings-changed'
export const businessSettingsKey = (businessId: string) => `retail_pos_business_settings:${businessId}`
const LEGACY_MIGRATION_KEY = 'retail_pos_settings_legacy_owner'

export const DEFAULT_BUSINESS_SETTINGS: BusinessProfileSettings = {
  tradingName: 'Apex Tech & Computing',
  legalName: 'Apex Tech & Computing Ghana Ltd',
  taxId: 'C0012398472-GH',
  registrationNumber: 'CS-2024-89312',
  currency: 'GHS',
  timezone: 'Africa/Accra',
  contactEmail: 'operations@apextech.gh',
  contactPhone: '+233 24 555 0192',
  headquartersAddress: '42 Oxford Street, Osu Commercial District',
  city: 'Accra',
  country: 'Ghana',
}

export const DEFAULT_RECEIPT_SETTINGS: ReceiptSettings = {
  headerTradingName: 'APEX TECH & COMPUTING',
  headerTagline: 'Laptops, Desktop PCs & IT Hardware',
  footerMessage: 'Thank you for shopping with us! Hardware warranty & returns within 7 days with original receipt. Support: +233 24 555 0192.',
  taxRateLabel: 'GRA Standard VAT + Levies (NHIL/GETFund)',
  taxRatePercent: 15,
  taxIncludedInPrice: true,
  showBarcode: true,
  showCashierName: true,
  showBranchAddress: true,
  autoPrintOnComplete: true,
}

export const DEFAULT_POS_CHECKOUT_SETTINGS: PosCheckoutSettings = {
  allowCashierDiscounts: false,
  maxCashierDiscountPercent: 5,
  requireManagerVoidApproval: true,
  requireOpeningFloat: true,
  idleLockMinutes: 15,
  offlineDataRetentionDays: 7,
}

export const DEFAULT_INVENTORY_SETTINGS: InventorySettings = {
  defaultLowStockThreshold: 10,
  allowNegativeStock: false,
  barcodeAutoAddQuantity: true,
  requireCountApproval: true,
}

export const DEFAULT_SECURITY_SETTINGS: SecuritySettings = {
  enforceMfaForManagers: true,
  sessionTimeoutMinutes: 60,
  enableAuditLogging: true,
}

export const DEFAULT_SYSTEM_SETTINGS: SystemSettings = {
  theme: DEFAULT_THEME,
  business: DEFAULT_BUSINESS_SETTINGS,
  receipt: DEFAULT_RECEIPT_SETTINGS,
  posCheckout: DEFAULT_POS_CHECKOUT_SETTINGS,
  inventory: DEFAULT_INVENTORY_SETTINGS,
  security: DEFAULT_SECURITY_SETTINGS,
}

export function businessDefaults(business?: BusinessMembership): SystemSettings {
  const settings = structuredClone(DEFAULT_SYSTEM_SETTINGS)
  if (!business) return settings
  settings.business.currency = business.currency
  settings.business.timezone = business.timezone
  if (business.businessId !== 'biz_apex_01') {
    Object.assign(settings.business, { tradingName: business.businessName, legalName: business.businessName, taxId: '', registrationNumber: '', contactEmail: '', contactPhone: '', headquartersAddress: '', city: '', country: '' })
    Object.assign(settings.receipt, { headerTradingName: business.businessName, headerTagline: 'Retail receipt', footerMessage: 'Thank you for shopping with us!' })
  }
  return settings
}

export function migrateLegacySettings(storage: Pick<Storage, 'getItem' | 'setItem'>, businessId?: string) {
  if (storage.getItem(LEGACY_MIGRATION_KEY)) return
  const legacy = storage.getItem(SETTINGS_STORAGE_KEY)
  if (!legacy) return
  // Unowned legacy data is preserved, never copied into every account.
  if (businessId && !storage.getItem(businessSettingsKey(businessId))) {
    JSON.parse(legacy)
    storage.setItem(businessSettingsKey(businessId), legacy)
  }
  storage.setItem(LEGACY_MIGRATION_KEY, businessId || 'unassigned')
}

export function getInitialSystemSettings(business?: BusinessMembership, storage?: Pick<Storage, 'getItem'>): SystemSettings {
  const defaults = businessDefaults(business)
  if (!business) return defaults
  try {
    const source = storage ?? (typeof localStorage !== 'undefined' ? localStorage : undefined)
    const raw = source?.getItem(businessSettingsKey(business.businessId))
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SystemSettings>
      return {
        ...defaults,
        business: { ...defaults.business, ...parsed.business },
        receipt: { ...defaults.receipt, ...parsed.receipt },
        posCheckout: { ...defaults.posCheckout, ...parsed.posCheckout },
        inventory: { ...defaults.inventory, ...parsed.inventory },
        security: { ...defaults.security, ...parsed.security },
      }
    }
  } catch {
    // Ignore JSON error
  }
  return defaults
}
