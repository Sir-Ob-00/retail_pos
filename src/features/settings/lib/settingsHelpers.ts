import { escapeHtml } from '../../../shared/lib/exportUtils'
import type { SystemSettings, ThemeConfig } from '../types'

export type SettingsTabId =
  | 'theme'
  | 'business'
  | 'billing'
  | 'receipt'
  | 'pos'
  | 'inventory'
  | 'security'

export const VALID_SETTINGS_TABS: SettingsTabId[] = [
  'theme',
  'business',
  'billing',
  'receipt',
  'pos',
  'inventory',
  'security',
]

export function resolveSettingsTab(raw: string | null): SettingsTabId {
  if (raw && (VALID_SETTINGS_TABS as string[]).includes(raw)) {
    return raw as SettingsTabId
  }
  return 'theme'
}

export function isValidHexColor(value: string): boolean {
  return /^#[0-9A-Fa-f]{6}$/.test(value.trim())
}

export function normalizeHexColor(value: string, fallback: string): string {
  const clean = value.trim().replace(/^#*/, '')
  if (/^[0-9A-Fa-f]{6}$/.test(clean)) {
    return `#${clean.toUpperCase()}`
  }
  if (/^[0-9A-Fa-f]{3}$/.test(clean)) {
    return `#${clean
      .split('')
      .map((ch) => ch + ch)
      .join('')
      .toUpperCase()}`
  }
  return fallback
}

export function clampNumber(value: number, min: number, max: number, fallback: number): number {
  if (!Number.isFinite(value)) return fallback
  return Math.min(max, Math.max(min, value))
}

export interface SampleReceiptTotals {
  subtotal: number
  tax: number
  total: number
  tender: number
  changeDue: number
}

export const SAMPLE_RECEIPT_ITEMS = [
  { name: 'Wireless Mouse x2', amount: 240.0 },
  { name: 'USB-C Hub 7-in-1 x1', amount: 180.0 },
] as const

export function calculateSampleReceiptTotals(
  subtotal: number,
  taxRatePercent: number,
  taxIncludedInPrice: boolean,
): SampleReceiptTotals {
  const rate = clampNumber(taxRatePercent, 0, 100, 0)
  const tax = taxIncludedInPrice
    ? Number((subtotal * (rate / (100 + rate))).toFixed(2))
    : Number(((subtotal * rate) / 100).toFixed(2))
  const total = taxIncludedInPrice ? Number(subtotal.toFixed(2)) : Number((subtotal + tax).toFixed(2))
  const tender = Math.ceil(total / 50) * 50
  const changeDue = Number(Math.max(0, tender - total).toFixed(2))
  return { subtotal, tax, total, tender, changeDue }
}

export function buildSettingsSnapshot(settings: SystemSettings, theme: ThemeConfig): SystemSettings {
  return {
    ...settings,
    theme: { ...theme },
  }
}

export function buildTestReceiptHtml(settings: SystemSettings): string {
  const subtotal = SAMPLE_RECEIPT_ITEMS.reduce((sum, item) => sum + item.amount, 0)
  const totals = calculateSampleReceiptTotals(
    subtotal,
    settings.receipt.taxRatePercent,
    settings.receipt.taxIncludedInPrice,
  )
  const currency = escapeHtml(settings.business.currency || 'GHS')
  const headerName = escapeHtml(
    settings.receipt.headerTradingName || settings.business.tradingName || 'RETAIL POS',
  )
  const tagline = escapeHtml(settings.receipt.headerTagline || '')
  const addressParts = [settings.business.headquartersAddress, settings.business.city]
    .map((p) => p?.trim())
    .filter(Boolean)
  const addressLine = escapeHtml(addressParts.join(', ') || '42 Oxford Street, Accra')
  const tin = escapeHtml(settings.business.taxId || '—')
  const taxLabel = escapeHtml(settings.receipt.taxRateLabel || 'Tax')
  const footer = escapeHtml(settings.receipt.footerMessage || '')

  return `<div class="receipt">
    <div style="text-align:center;">
      <div class="bold" style="font-size:14px;">${headerName}</div>
      ${tagline ? `<div class="muted">${tagline}</div>` : ''}
      ${settings.receipt.showBranchAddress ? `<div class="muted">${addressLine}</div>` : ''}
      <div class="bold" style="margin-top:4px;">TIN: ${tin}</div>
    </div>
    <div class="divider"></div>
    <div style="display:flex;justify-content:space-between;"><span>Receipt #:</span><span class="bold">REC-TEST-1049</span></div>
    <div style="display:flex;justify-content:space-between;"><span>Date:</span><span>${escapeHtml(new Date().toLocaleDateString('en-GB'))}</span></div>
    ${
      settings.receipt.showCashierName
        ? `<div style="display:flex;justify-content:space-between;"><span>Cashier:</span><span>Kofi Mensah</span></div>`
        : ''
    }
    <div class="divider"></div>
    ${SAMPLE_RECEIPT_ITEMS.map(
      (item) =>
        `<div style="display:flex;justify-content:space-between;"><span>${escapeHtml(item.name)}</span><span>${item.amount.toFixed(2)}</span></div>`,
    ).join('')}
    <div class="divider"></div>
    <div style="display:flex;justify-content:space-between;"><span>Subtotal:</span><span>${currency} ${totals.subtotal.toFixed(2)}</span></div>
    <div style="display:flex;justify-content:space-between;" class="muted"><span>${taxLabel} (${settings.receipt.taxRatePercent}%${settings.receipt.taxIncludedInPrice ? ' incl.' : ''}):</span><span>${currency} ${totals.tax.toFixed(2)}</span></div>
    <div style="display:flex;justify-content:space-between;margin-top:4px;font-size:13px;" class="bold"><span>TOTAL:</span><span>${currency} ${totals.total.toFixed(2)}</span></div>
    <div style="display:flex;justify-content:space-between;" class="muted"><span>CASH TENDER:</span><span>${currency} ${totals.tender.toFixed(2)}</span></div>
    <div style="display:flex;justify-content:space-between;" class="muted"><span>CHANGE DUE:</span><span>${currency} ${totals.changeDue.toFixed(2)}</span></div>
    ${
      settings.receipt.showBarcode
        ? `<div class="divider"></div><div style="text-align:center;letter-spacing:2px;font-weight:700;">|||| | ||| ||||| || |||</div><div style="text-align:center;font-size:10px;" class="muted">REC-TEST-1049</div>`
        : ''
    }
    ${footer ? `<div class="divider"></div><div style="text-align:center;" class="muted">${footer}</div>` : ''}
  </div>`
}
