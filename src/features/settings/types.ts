export interface ThemeConfig {
  primaryColor: string
  sidebarColor: string
  appBgColor: string
  surfaceColor: string
  activePreset: string
  mode: 'light' | 'dark' | 'system'
  borderRadius: 'rounded-md' | 'rounded-lg' | 'rounded-xl' | 'rounded-2xl'
}

export interface ThemePreset {
  id: string
  name: string
  description: string
  primaryColor: string
  sidebarColor: string
  appBgColor: string
  surfaceColor: string
  badgeColor?: string
}

export interface BusinessProfileSettings {
  tradingName: string
  legalName: string
  taxId: string
  registrationNumber: string
  currency: string
  timezone: string
  contactEmail: string
  contactPhone: string
  headquartersAddress: string
  city: string
  country: string
}

export interface ReceiptSettings {
  headerTradingName: string
  headerTagline: string
  footerMessage: string
  taxRateLabel: string
  taxRatePercent: number
  taxIncludedInPrice: boolean
  showBarcode: boolean
  showCashierName: boolean
  showBranchAddress: boolean
  autoPrintOnComplete: boolean
}

export interface PosCheckoutSettings {
  allowCashierDiscounts: boolean
  maxCashierDiscountPercent: number
  requireManagerVoidApproval: boolean
  requireOpeningFloat: boolean
  idleLockMinutes: number
  offlineDataRetentionDays: number
}

export interface InventorySettings {
  defaultLowStockThreshold: number
  allowNegativeStock: boolean
  barcodeAutoAddQuantity: boolean
  requireCountApproval: boolean
}

export interface SecuritySettings {
  enforceMfaForManagers: boolean
  sessionTimeoutMinutes: number
  enableAuditLogging: boolean
}

export interface SystemSettings {
  theme: ThemeConfig
  business: BusinessProfileSettings
  receipt: ReceiptSettings
  posCheckout: PosCheckoutSettings
  inventory: InventorySettings
  security: SecuritySettings
}
