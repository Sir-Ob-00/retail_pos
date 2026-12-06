import { printHtmlDocument } from '../../../shared/lib/exportUtils'
import { PrinterIcon } from '../../../shared/ui/icons'
import {
  SAMPLE_RECEIPT_ITEMS,
  buildTestReceiptHtml,
  calculateSampleReceiptTotals,
  clampNumber,
} from '../lib/settingsHelpers'
import type { ReceiptSettings, SystemSettings } from '../types'
import { SettingsSwitchRow } from './SettingsSwitchRow'

interface ReceiptTaxTabProps {
  settings: SystemSettings
  onChange: (partial: Partial<ReceiptSettings>) => void
  onPrintFeedback?: (message: string) => void
}

export function ReceiptTaxTab({ settings, onChange, onPrintFeedback }: ReceiptTaxTabProps) {
  const { receipt, business } = settings
  const currency = business.currency || 'GHS'
  const subtotal = SAMPLE_RECEIPT_ITEMS.reduce((sum, item) => sum + item.amount, 0)
  const totals = calculateSampleReceiptTotals(
    subtotal,
    receipt.taxRatePercent,
    receipt.taxIncludedInPrice,
  )

  const addressLine =
    [business.headquartersAddress, business.city]
      .map((part) => part?.trim())
      .filter(Boolean)
      .join(', ') || '42 Oxford Street, Accra'

  const handlePrintSample = () => {
    printHtmlDocument('Test Thermal Receipt', buildTestReceiptHtml(settings))
    onPrintFeedback?.('Opened test thermal receipt print dialog.')
  }

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 items-start">
      {/* Configuration Form (7 cols) */}
      <section className="lg:col-span-7 rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
          <h2 className="font-heading text-sm font-bold text-black">
            Thermal Receipt &amp; Tax Configuration
          </h2>
        </div>

        <div className="p-5 space-y-5">
          <p className="text-xs text-ink-muted">
            Configure printed 80mm thermal receipt headers, footer messages, and sales tax
            calculations applied at checkout.
          </p>

          <div className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="receipt-header-input" className="block text-xs font-semibold text-ink">
                Receipt Header Title
              </label>
              <input
                id="receipt-header-input"
                type="text"
                value={receipt.headerTradingName}
                onChange={(e) => onChange({ headerTradingName: e.target.value })}
                className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="receipt-tagline-input"
                className="block text-xs font-semibold text-ink"
              >
                Store Tagline
              </label>
              <input
                id="receipt-tagline-input"
                type="text"
                value={receipt.headerTagline}
                onChange={(e) => onChange({ headerTagline: e.target.value })}
                className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="receipt-footer-input" className="block text-xs font-semibold text-ink">
                Receipt Footer Policy Message
              </label>
              <textarea
                id="receipt-footer-input"
                rows={2}
                value={receipt.footerMessage}
                onChange={(e) => onChange({ footerMessage: e.target.value })}
                className="w-full rounded-lg border border-divider bg-surface p-3 text-xs sm:text-sm text-ink focus:border-primary focus:outline-none"
              />
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 pt-3 border-t border-divider/60">
              <div className="space-y-1.5">
                <label htmlFor="tax-label-input" className="block text-xs font-semibold text-ink">
                  Tax Levy Name
                </label>
                <input
                  id="tax-label-input"
                  type="text"
                  value={receipt.taxRateLabel}
                  onChange={(e) => onChange({ taxRateLabel: e.target.value })}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="tax-rate-input" className="block text-xs font-semibold text-ink">
                  Statutory Tax Rate (%)
                </label>
                <input
                  id="tax-rate-input"
                  type="number"
                  min="0"
                  max="100"
                  step="0.5"
                  value={receipt.taxRatePercent}
                  onChange={(e) =>
                    onChange({
                      taxRatePercent: clampNumber(parseFloat(e.target.value), 0, 100, 0),
                    })
                  }
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm font-semibold tabular-nums text-ink focus:border-primary focus:outline-none"
                />
              </div>
            </div>

            <div className="space-y-2.5 pt-3 border-t border-divider/60">
              <SettingsSwitchRow
                title="VAT-Inclusive Product Pricing"
                description="Catalogue prices already include statutory sales taxes; disable to add tax on top of subtotal."
                checked={receipt.taxIncludedInPrice}
                onToggle={(next) => onChange({ taxIncludedInPrice: next })}
              />

              <SettingsSwitchRow
                title="Show Shop Address on Receipt"
                description="Print the branch street address and city beneath the header tagline."
                checked={receipt.showBranchAddress}
                onToggle={(next) => onChange({ showBranchAddress: next })}
              />

              <SettingsSwitchRow
                title="Show Serving Cashier Name"
                description="Display the logged-in cashier or sales rep name on printed customer receipts."
                checked={receipt.showCashierName}
                onToggle={(next) => onChange({ showCashierName: next })}
              />

              <SettingsSwitchRow
                title="Print Code128 Receipt Barcode"
                description="Include a scannable receipt barcode at the bottom for faster lookup and refunds."
                checked={receipt.showBarcode}
                onToggle={(next) => onChange({ showBarcode: next })}
              />

              <SettingsSwitchRow
                title="Auto-Print Receipt After Sale"
                description="Open the browser print dialog immediately after completing a POS checkout."
                checked={receipt.autoPrintOnComplete}
                onToggle={(next) => onChange({ autoPrintOnComplete: next })}
              />
            </div>
          </div>
        </div>
      </section>

      {/* Sticky Live 80mm Thermal Receipt Preview (5 cols) */}
      <aside className="lg:col-span-5 lg:sticky lg:top-6 rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="flex items-center justify-between gap-2 bg-gray-200/80 px-5 py-3.5 border-b border-divider">
          <h2 className="font-heading text-sm font-bold text-black">
            Live Thermal Preview (80mm)
          </h2>
          <button
            type="button"
            onClick={handlePrintSample}
            className="inline-flex h-7.5 items-center gap-1.5 rounded-lg border border-violet-200/80 bg-violet-50 px-2.5 text-xs font-semibold text-violet-700 hover:bg-violet-100 transition cursor-pointer"
          >
            <PrinterIcon className="h-3.5 w-3.5" />
            <span>Test Print</span>
          </button>
        </div>

        <div className="p-5 bg-app/45 flex flex-col items-center">
          <div className="w-full max-w-[300px] bg-white border border-neutral-300 p-4 shadow-md font-mono text-[11px] text-neutral-800 space-y-2 select-none">
            <div className="text-center pb-2 border-b border-dashed border-neutral-300">
              <div className="font-bold text-xs uppercase tracking-wide">
                {receipt.headerTradingName || business.tradingName || 'RETAIL POS'}
              </div>
              {receipt.headerTagline && (
                <div className="text-[10px] text-neutral-500">{receipt.headerTagline}</div>
              )}
              {receipt.showBranchAddress && (
                <div className="text-[9px] text-neutral-500 mt-0.5">{addressLine}</div>
              )}
              <div className="text-[9px] text-neutral-600 font-bold mt-1">
                TIN: {business.taxId || '—'}
              </div>
            </div>

            <div className="text-[9px] text-neutral-600 space-y-0.5">
              <div className="flex justify-between">
                <span>Receipt #:</span>
                <span className="font-bold">REC-OSU-1049</span>
              </div>
              <div className="flex justify-between">
                <span>Date/Time:</span>
                <span>06 Dec 2026, 10:42 AM</span>
              </div>
              {receipt.showCashierName && (
                <div className="flex justify-between">
                  <span>Cashier:</span>
                  <span>Kofi Mensah</span>
                </div>
              )}
            </div>

            <div className="border-t border-b border-dashed border-neutral-300 py-1.5 space-y-1">
              {SAMPLE_RECEIPT_ITEMS.map((item) => (
                <div key={item.name} className="flex justify-between gap-2">
                  <span className="truncate">{item.name}</span>
                  <span className="tabular-nums">{item.amount.toFixed(2)}</span>
                </div>
              ))}
            </div>

            <div className="space-y-0.5 text-[10px] tabular-nums">
              <div className="flex justify-between">
                <span>Subtotal:</span>
                <span>
                  {currency} {totals.subtotal.toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between text-neutral-500 text-[9px] gap-2">
                <span className="truncate">
                  {receipt.taxRateLabel || 'Tax'} ({receipt.taxRatePercent}%
                  {receipt.taxIncludedInPrice ? ' incl.' : ''}):
                </span>
                <span className="shrink-0">
                  {currency} {totals.tax.toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between font-bold text-xs border-t border-neutral-300 pt-1 text-black">
                <span>TOTAL:</span>
                <span>
                  {currency} {totals.total.toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between text-neutral-600 text-[9px] pt-0.5">
                <span>CASH TENDER:</span>
                <span>
                  {currency} {totals.tender.toFixed(2)}
                </span>
              </div>
              <div className="flex justify-between text-neutral-600 text-[9px]">
                <span>CHANGE DUE:</span>
                <span>
                  {currency} {totals.changeDue.toFixed(2)}
                </span>
              </div>
            </div>

            {receipt.showBarcode && (
              <div className="text-center pt-2 border-t border-dashed border-neutral-300">
                <div className="tracking-widest font-extrabold text-[12px] bg-neutral-100 py-1 font-mono">
                  |||| | ||| ||||| || |||
                </div>
                <span className="text-[8px] text-neutral-400">REC-OSU-1049</span>
              </div>
            )}

            {receipt.footerMessage && (
              <div className="text-center text-[9px] text-neutral-500 pt-1 leading-tight">
                {receipt.footerMessage}
              </div>
            )}
          </div>
        </div>
      </aside>
    </div>
  )
}
