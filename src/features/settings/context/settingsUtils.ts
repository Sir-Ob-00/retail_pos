import type {
  BusinessProfileSettings,
  InventorySettings,
  PosCheckoutSettings,
  ReceiptSettings,
  SecuritySettings,
  SystemSettings,
} from '../types'
import { DEFAULT_THEME } from './themeUtils'

export const SETTINGS_STORAGE_KEY = 'retail_pos_system_settings'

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

export function getInitialSystemSettings(): SystemSettings {
  if (typeof window === 'undefined') return DEFAULT_SYSTEM_SETTINGS
  try {
    const raw = localStorage.getItem(SETTINGS_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<SystemSettings>
      return {
        ...DEFAULT_SYSTEM_SETTINGS,
        ...parsed,
        business: { ...DEFAULT_BUSINESS_SETTINGS, ...parsed.business },
        receipt: { ...DEFAULT_RECEIPT_SETTINGS, ...parsed.receipt },
        posCheckout: { ...DEFAULT_POS_CHECKOUT_SETTINGS, ...parsed.posCheckout },
        inventory: { ...DEFAULT_INVENTORY_SETTINGS, ...parsed.inventory },
        security: { ...DEFAULT_SECURITY_SETTINGS, ...parsed.security },
      }
    }
  } catch {
    // Ignore JSON error
  }
  return DEFAULT_SYSTEM_SETTINGS
}
