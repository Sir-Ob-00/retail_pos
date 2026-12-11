import {
  CheckCircleIcon,
  DownloadIcon,
  ShieldCheckIcon,
  StoreIcon,
} from '../../../shared/ui/icons'
import { clampNumber } from '../lib/settingsHelpers'
import type {
  InventorySettings,
  PosCheckoutSettings,
  SecuritySettings,
} from '../types'
import { SettingsSwitchRow } from './SettingsSwitchRow'

/* ============================================================================ */
/* POS CHECKOUT POLICIES TAB                                                    */
/* ============================================================================ */

interface PosCheckoutTabProps {
  posCheckout: PosCheckoutSettings
  onChange: (partial: Partial<PosCheckoutSettings>) => void
}

export function PosCheckoutTab({ posCheckout, onChange }: PosCheckoutTabProps) {
  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
          <h2 className="font-heading text-sm font-bold text-black">
            POS Checkout Rules &amp; Shift Permissions
          </h2>
        </div>

        <div className="p-5 space-y-4">
          <p className="text-xs text-ink-muted">
            Control cashier discounts, refund approvals, shift cash float requirements, and POS
            inactivity locking.
          </p>

          <SettingsSwitchRow
            title="Allow Cashier Custom Discounts"
            description="Let cashiers apply line-item promo discounts during checkout without manager approval."
            checked={posCheckout.allowCashierDiscounts}
            onToggle={(next) => onChange({ allowCashierDiscounts: next })}
          />

          {posCheckout.allowCashierDiscounts && (
            <div className="rounded-xl border border-primary/25 bg-selected/25 p-4 space-y-1.5">
              <label htmlFor="max-discount-input" className="block text-xs font-semibold text-ink">
                Maximum Cashier Discretionary Discount (%)
              </label>
              <input
                id="max-discount-input"
                type="number"
                min="1"
                max="50"
                value={posCheckout.maxCashierDiscountPercent}
                onChange={(e) =>
                  onChange({
                    maxCashierDiscountPercent: clampNumber(parseInt(e.target.value, 10), 1, 50, 5),
                  })
                }
                className="h-9.5 w-36 rounded-lg border border-divider bg-surface px-3 text-sm font-semibold tabular-nums text-ink focus:border-primary focus:outline-none"
              />
              <span className="text-[11px] text-ink-muted block">
                Allowed range: 1% – 50% per sale line.
              </span>
            </div>
          )}

          <SettingsSwitchRow
            title="Require Manager Approval for Receipt Voids & Returns"
            description="Require a Branch Manager or Business Owner to authenticate voided sales and customer returns."
            checked={posCheckout.requireManagerVoidApproval}
            onToggle={(next) => onChange({ requireManagerVoidApproval: next })}
          />

          <SettingsSwitchRow
            title="Mandatory Shift Opening Cash Float"
            description="Require cashiers to declare and verify drawer opening cash float before taking sales."
            checked={posCheckout.requireOpeningFloat}
            onToggle={(next) => onChange({ requireOpeningFloat: next })}
          />

          <div className="pt-3 border-t border-divider/60 grid grid-cols-1 sm:grid-cols-2 gap-4 items-start">
            <div className="space-y-1.5">
              <label htmlFor="idle-lock-select" className="block text-xs font-semibold text-ink">
                POS Idle Lockout Timer
              </label>
              <select
                id="idle-lock-select"
                value={posCheckout.idleLockMinutes}
                onChange={(e) => onChange({ idleLockMinutes: parseInt(e.target.value, 10) })}
                className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm font-medium text-ink focus:border-primary focus:outline-none cursor-pointer"
              >
                <option value={1}>1 minute (Quick Demo)</option>
                <option value={5}>5 minutes of inactivity</option>
                <option value={15}>15 minutes of inactivity (Standard)</option>
                <option value={30}>30 minutes of inactivity</option>
                <option value={0}>Never auto-lock</option>
              </select>
              <span className="text-[11px] text-ink-muted block">
                Locks the POS screen while preserving the active cart and unsynced sales. Choose
                &ldquo;Never auto-lock&rdquo; to disable.
              </span>
            </div>

            <div className="rounded-xl border border-divider bg-app/35 p-3.5 space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-ink">Offline Queue Protection</span>
                <span className="rounded-full bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                  Always On
                </span>
              </div>
              <p className="text-[11px] text-ink-muted leading-snug">
                Unsynced offline cash sales are preserved locally in browser storage until synced
                and are never auto-purged.
              </p>
            </div>
          </div>
        </div>
      </section>
    </div>
  )
}

/* ============================================================================ */
/* INVENTORY & LEDGER TAB                                                       */
/* ============================================================================ */

interface InventorySettingsTabProps {
  inventory: InventorySettings
  onChange: (partial: Partial<InventorySettings>) => void
}

export function InventorySettingsTab({ inventory, onChange }: InventorySettingsTabProps) {
  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
          <h2 className="font-heading text-sm font-bold text-black">
            Inventory Controls &amp; Scanner Preferences
          </h2>
        </div>

        <div className="p-5 space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="low-stock-threshold-input"
              className="block text-xs font-semibold text-ink"
            >
              Default Low-Stock Alert Threshold
            </label>
            <input
              id="low-stock-threshold-input"
              type="number"
              min="1"
              max="500"
              value={inventory.defaultLowStockThreshold}
              onChange={(e) =>
                onChange({
                  defaultLowStockThreshold: clampNumber(parseInt(e.target.value, 10), 1, 500, 10),
                })
              }
              className="h-10 w-44 rounded-lg border border-divider bg-surface px-3 text-sm font-semibold tabular-nums text-ink focus:border-primary focus:outline-none"
            />
            <span className="text-[11px] text-ink-muted block">
              Pre-filled reorder threshold when creating new catalogue products (1 – 500 units).
              Existing products retain their individual threshold.
            </span>
          </div>

          <SettingsSwitchRow
            title="Barcode Auto-Increment (+1) Mode"
            description="Scanning an item already in the POS cart automatically increases its quantity by 1 instead of adding a duplicate line."
            checked={inventory.barcodeAutoAddQuantity}
            onToggle={(next) => onChange({ barcodeAutoAddQuantity: next })}
          />
        </div>
      </section>

      {/* Enforced System Guardrails */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
          <h2 className="font-heading text-sm font-bold text-black">
            Enforced Ledger Guardrails
          </h2>
        </div>

        <div className="divide-y divide-divider/60">
          {[
            {
              title: 'Immutable Double-Entry Stock Ledger',
              desc: 'Balances are computed from posted deliveries, sales, transfers, and approved adjustments — direct balance edits are disabled.',
            },
            {
              title: 'Available Stock Enforcement at Checkout',
              desc: 'Online POS checkout blocks negative stock sales; any offline variance is flagged in Audit & Exceptions.',
            },
            {
              title: 'Variance Review Before Posting Adjustments',
              desc: 'Stock counts and manual write-off requests are logged and reviewed in Audit & Exceptions.',
            },
          ].map((rule) => (
            <div key={rule.title} className="px-5 py-3.5 flex items-start justify-between gap-3">
              <div className="flex items-start gap-2.5">
                <CheckCircleIcon className="h-4 w-4 text-emerald-700 shrink-0 mt-0.5" />
                <div>
                  <p className="text-xs sm:text-sm font-semibold text-ink">{rule.title}</p>
                  <p className="text-[11px] text-ink-muted mt-0.5">{rule.desc}</p>
                </div>
              </div>
              <span className="shrink-0 rounded-full bg-emerald-50 border border-emerald-200/80 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
                Enforced
              </span>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}

/* ============================================================================ */
/* SECURITY & BACKUP TAB                                                        */
/* ============================================================================ */

interface SecuritySettingsTabProps {
  security: SecuritySettings
  businessId: string
  businessName: string
  onChange: (partial: Partial<SecuritySettings>) => void
  onDownloadSnapshot: () => void
}

export function SecuritySettingsTab({
  security,
  businessId,
  businessName,
  onChange,
  onDownloadSnapshot,
}: SecuritySettingsTabProps) {
  return (
    <div className="space-y-5">
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
          <h2 className="font-heading text-sm font-bold text-black">
            Authentication, Session Timeout &amp; Audit Logging
          </h2>
        </div>

        <div className="p-5 space-y-4">
          <SettingsSwitchRow
            title="Enforce 6-Digit TOTP MFA for Managers & Owners"
            description="Require a 6-digit verification code when Branch Managers or Owners sign in or unlock an idle session."
            checked={security.enforceMfaForManagers}
            onToggle={(next) => onChange({ enforceMfaForManagers: next })}
          />

          <SettingsSwitchRow
            title="Workspace Audit Trail Logging"
            description="Record staff updates, price overrides, stock adjustments, and billing changes in Audit & Exceptions."
            checked={security.enableAuditLogging}
            onToggle={(next) => onChange({ enableAuditLogging: next })}
          />

          <div className="pt-3 border-t border-divider/60 space-y-1.5">
            <label
              htmlFor="session-timeout-select"
              className="block text-xs font-semibold text-ink"
            >
              Back-Office Inactivity Lock
            </label>
            <select
              id="session-timeout-select"
              value={security.sessionTimeoutMinutes}
              onChange={(e) => onChange({ sessionTimeoutMinutes: parseInt(e.target.value, 10) })}
              className="h-10 w-full sm:w-80 rounded-lg border border-divider bg-surface px-3 text-sm font-medium text-ink focus:border-primary focus:outline-none cursor-pointer"
            >
              <option value={1}>1 minute (Quick Demo)</option>
              <option value={30}>30 minutes</option>
              <option value={60}>1 hour (Recommended)</option>
              <option value={240}>4 hours</option>
              <option value={480}>8 hours (Full shift)</option>
            </select>
          </div>
        </div>
      </section>

      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
          <h2 className="font-heading text-sm font-bold text-black">
            Tenant Isolation &amp; Configuration Backup
          </h2>
        </div>

        <div className="p-5 space-y-4">
          <div className="rounded-xl border border-divider bg-app/35 p-4 flex items-start gap-3">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <StoreIcon className="h-4.5 w-4.5" />
            </div>
            <div className="text-xs space-y-1">
              <p className="font-bold text-ink flex items-center gap-1.5">
                <ShieldCheckIcon className="h-3.5 w-3.5 text-emerald-700" />
                <span>Isolated Workspace Partition · {businessName}</span>
              </p>
              <p className="text-ink-muted leading-relaxed">
                Business settings, staff records, and sales are isolated under tenant key{' '}
                <code className="font-mono font-bold text-ink">{businessId}</code>. Switching
                businesses never leaks settings across accounts.
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-divider bg-surface p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div>
              <p className="text-xs sm:text-sm font-bold text-ink">Settings &amp; Theme Snapshot</p>
              <p className="text-xs text-ink-muted mt-0.5">
                Download your active business settings and live brand color palette as a JSON file.
              </p>
            </div>
            <button
              type="button"
              onClick={onDownloadSnapshot}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app transition shrink-0 cursor-pointer self-start sm:self-auto"
            >
              <DownloadIcon className="h-3.5 w-3.5 text-primary" />
              <span>Download JSON</span>
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}
