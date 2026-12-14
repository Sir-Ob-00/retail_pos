import { useContext, useEffect, useState, type ComponentType, type SVGProps } from 'react'
import { useSearchParams } from 'react-router'
import { Alert } from '../../../shared/ui/Alert'
import {
  AlertTriangleIcon,
  BoxesIcon,
  BuildingIcon,
  CheckCircleIcon,
  DownloadIcon,
  PaletteIcon,
  PrinterIcon,
  ReceiptIcon,
  RefreshCwIcon,
  ShieldCheckIcon,
  TagIcon,
  XIcon,
} from '../../../shared/ui/icons'
import { AuthContext } from '../../auth/context/authContextDef'
import { BusinessProfileTab } from '../components/BusinessProfileTab'
import { LiveBusinessBillingTab } from '../components/LiveBusinessBillingTab'
import {
  InventorySettingsTab,
  PosCheckoutTab,
  SecuritySettingsTab,
} from '../components/OperationsSettingsTabs'
import { ReceiptTaxTab } from '../components/ReceiptTaxTab'
import { LiveReceiptSettingsTab } from '../components/LiveReceiptSettingsTab'
import { LivePosCheckoutSettingsTab } from '../components/LivePosCheckoutSettingsTab'
import { LiveBusinessSupportCard } from '../components/LiveBusinessSupportCard'
import { ThemeSettingsTab } from '../components/ThemeSettingsTab'
import { useSettings } from '../context/useSettings'
import { useTheme } from '../context/useTheme'
import {
  buildSettingsSnapshot,
  resolveSettingsTab,
  type SettingsTabId,
} from '../lib/settingsHelpers'

const SETTINGS_TABS: {
  id: SettingsTabId
  label: string
  Icon: ComponentType<SVGProps<SVGSVGElement>>
}[] = [
  { id: 'theme', label: 'Themes & Brand', Icon: PaletteIcon },
  { id: 'business', label: 'Business Profile', Icon: BuildingIcon },
  { id: 'billing', label: 'Billing & Plan', Icon: TagIcon },
  { id: 'receipt', label: 'Receipt & Taxes', Icon: PrinterIcon },
  { id: 'pos', label: 'Checkout Policies', Icon: ReceiptIcon },
  { id: 'inventory', label: 'Inventory & Ledger', Icon: BoxesIcon },
  { id: 'security', label: 'Security & Backup', Icon: ShieldCheckIcon },
]

export function SettingsPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const activeTab = resolveSettingsTab(searchParams.get('tab'))
  const auth = useContext(AuthContext)
  const [confirmReset, setConfirmReset] = useState(false)
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'info'
    message: string
  } | null>(null)

  const {
    theme,
    presets,
    setPrimaryColor,
    setSidebarColor,
    setAppBgColor,
    applyPreset,
    resetToDefaultTheme,
  } = useTheme()

  const {
    settings,
    settingsError,
    updateBusinessSettings,
    updateReceiptSettings,
    updatePosCheckoutSettings,
    updateInventorySettings,
    updateSecuritySettings,
    resetAllSettingsToDefault,
  } = useSettings()

  useEffect(() => {
    if (!confirmReset) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setConfirmReset(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [confirmReset])

  const handleSelectTab = (tabId: SettingsTabId) => {
    const next = new URLSearchParams(searchParams)
    if (tabId === 'theme') {
      next.delete('tab')
    } else {
      next.set('tab', tabId)
    }
    setSearchParams(next, { replace: true })
  }

  const handleDownloadSnapshot = () => {
    const snapshot = buildSettingsSnapshot(settings, theme)
    const blob = new Blob([JSON.stringify(snapshot, null, 2)], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `retail_pos_settings_${new Date().toISOString().slice(0, 10)}.json`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
    setFeedback({
      variant: 'success',
      message: 'Exported settings and active brand theme snapshot as JSON.',
    })
  }

  const handleResetThemeOnly = () => {
    resetToDefaultTheme()
    setConfirmReset(false)
    setFeedback({ variant: 'info', message: 'Brand colors have been reset to the default theme.' })
  }

  const handleResetEverything = () => {
    resetToDefaultTheme()
    resetAllSettingsToDefault()
    setConfirmReset(false)
    setFeedback({
      variant: 'info',
      message: 'All business settings and brand colors have been restored to defaults.',
    })
  }

  const businessId = auth?.session?.activeBusiness.businessId || 'biz_apex_01'
  const businessName =
    auth?.session?.activeBusiness.businessName || settings.business.tradingName || 'Retail Workspace'

  return (
    <div className="space-y-5 pb-10">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            System Settings
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Configure live brand colors, company profile, thermal receipts, checkout rules, and
            workspace security
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-emerald-200/80 bg-emerald-50 px-3 text-xs font-semibold text-emerald-800">
            <CheckCircleIcon className="h-3.5 w-3.5 text-emerald-600" />
            <span>Auto-saved</span>
          </span>

          <button
            type="button"
            onClick={handleDownloadSnapshot}
            className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3 text-xs sm:text-sm font-medium text-ink hover:bg-app transition cursor-pointer whitespace-nowrap"
          >
            <DownloadIcon className="h-3.5 w-3.5 text-ink-muted" />
            <span>Export JSON</span>
          </button>

          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-rose-200/80 bg-rose-50 px-3 text-xs sm:text-sm font-semibold text-rose-700 hover:bg-rose-100 transition cursor-pointer whitespace-nowrap"
          >
            <RefreshCwIcon className="h-3.5 w-3.5" />
            <span>Reset Defaults</span>
          </button>
        </div>
      </div>

      {settingsError && (
        <Alert variant="danger" className="text-sm">
          {settingsError}
        </Alert>
      )}

      {feedback && (
        <Alert variant={feedback.variant} onDismiss={() => setFeedback(null)} className="text-sm">
          {feedback.message}
        </Alert>
      )}

      {/* Segmented Settings Tab Bar */}
      <div className="rounded-xl border border-divider bg-app/60 p-1 overflow-x-auto">
        <div
          role="tablist"
          aria-label="Settings sections"
          className="flex items-center gap-1 min-w-max"
        >
          {SETTINGS_TABS.map(({ id, label, Icon }) => {
            const isActive = activeTab === id
            return (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => handleSelectTab(id)}
                className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-semibold transition cursor-pointer ${
                  isActive
                    ? 'bg-surface text-ink font-bold shadow-2xs border border-divider/70'
                    : 'text-ink-muted hover:text-ink hover:bg-surface/60'
                }`}
              >
                <Icon className={`h-4 w-4 ${isActive ? 'text-primary' : 'text-ink-muted'}`} />
                <span>{label}</span>
              </button>
            )
          })}
        </div>
      </div>

      {/* Active Tab Panel */}
      <div role="tabpanel">
        {activeTab === 'theme' && (
          <ThemeSettingsTab
            theme={theme}
            presets={presets}
            currency={settings.business.currency || 'GHS'}
            onPrimaryChange={setPrimaryColor}
            onSidebarChange={setSidebarColor}
            onAppBgChange={setAppBgColor}
            onApplyPreset={applyPreset}
            onResetTheme={handleResetThemeOnly}
          />
        )}

        {activeTab === 'business' && (
          <BusinessProfileTab business={settings.business} onChange={updateBusinessSettings} />
        )}

        {activeTab === 'billing' &&
          (auth?.session?.token && businessId && businessId !== 'unassigned' ? (
            <LiveBusinessBillingTab />
          ) : (
            <Alert variant="info" className="text-sm">
              Sign in as a business owner to view live subscription limits, switch plans, and
              download invoices.
            </Alert>
          ))}

        {activeTab === 'receipt' &&
          (auth?.session?.token && businessId && businessId !== 'unassigned' ? (
            <LiveReceiptSettingsTab />
          ) : (
            <ReceiptTaxTab
              settings={settings}
              onChange={updateReceiptSettings}
              onPrintFeedback={(message) => setFeedback({ variant: 'info', message })}
            />
          ))}

        {activeTab === 'pos' &&
          (auth?.session?.token && businessId && businessId !== 'unassigned' ? (
            <LivePosCheckoutSettingsTab />
          ) : (
            <PosCheckoutTab posCheckout={settings.posCheckout} onChange={updatePosCheckoutSettings} />
          ))}

        {activeTab === 'inventory' && (
          <InventorySettingsTab
            inventory={settings.inventory}
            onChange={updateInventorySettings}
          />
        )}

        {activeTab === 'security' && (
          <div className="space-y-5">
            {auth?.session?.token && businessId && businessId !== 'unassigned' && (
              <LiveBusinessSupportCard />
            )}
            <SecuritySettingsTab
              security={settings.security}
              businessId={businessId}
              businessName={businessName}
              onChange={updateSecuritySettings}
              onDownloadSnapshot={handleDownloadSnapshot}
            />
          </div>
        )}
      </div>

      {/* Reset Defaults Confirmation Dialog */}
      {confirmReset && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="reset-settings-title"
          onClick={() => setConfirmReset(false)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-divider bg-surface shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <div className="flex items-center gap-2">
                <AlertTriangleIcon className="h-4.5 w-4.5 text-rose-700" />
                <h2 id="reset-settings-title" className="font-heading text-sm font-bold text-black">
                  Reset Settings to Defaults
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                aria-label="Close reset dialog"
                className="text-ink-muted hover:text-ink cursor-pointer"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 text-xs sm:text-sm text-ink-muted space-y-2">
              <p>
                Restore <strong className="text-ink">{businessName}</strong> settings and brand
                colors back to factory defaults?
              </p>
              <p>Sales history, inventory balances, staff accounts, and invoices are not affected.</p>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 border-t border-divider px-5 py-3 bg-app/30">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="inline-flex h-9 items-center rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleResetThemeOnly}
                className="inline-flex h-9 items-center rounded-lg border border-primary/40 bg-surface px-3.5 text-xs font-semibold text-primary hover:bg-selected/50 transition cursor-pointer"
              >
                Reset Theme Only
              </button>
              <button
                type="button"
                onClick={handleResetEverything}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 text-xs font-semibold text-white hover:bg-rose-700 transition cursor-pointer"
              >
                <RefreshCwIcon className="h-3.5 w-3.5" />
                <span>Reset Everything</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default SettingsPage
