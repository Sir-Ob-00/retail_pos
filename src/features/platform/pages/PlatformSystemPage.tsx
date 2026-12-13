import { useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import { ThemeSettingsTab } from '../../settings/components/ThemeSettingsTab'
import { useTheme } from '../../settings/context/useTheme'
import type { GlobalPosConfig } from '../data/platformAdvanced'
import { Alert } from '../../../shared/ui/Alert'
import { CheckCircleIcon, DownloadIcon, PaletteIcon, PlusIcon, SettingsIcon } from '../../../shared/ui/icons'

type PlatformSystemTab = 'system' | 'theme'

export function PlatformSystemPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const activeTab: PlatformSystemTab = searchParams.get('tab') === 'theme' ? 'theme' : 'system'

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
    globalPosConfig,
    backups,
    coupons,
    platformBusinesses,
    updateGlobalPosConfig,
    triggerManualBackup,
    toggleCouponActive,
  } = useWorkspaceData()

  const [draft, setDraft] = useState<GlobalPosConfig>(globalPosConfig)
  const [notice, setNotice] = useState<string | null>(null)

  const handleSelectTab = (tab: PlatformSystemTab) => {
    const next = new URLSearchParams(searchParams)
    if (tab === 'system') next.delete('tab')
    else next.set('tab', tab)
    setSearchParams(next, { replace: true })
  }

  const handleResetTheme = () => {
    resetToDefaultTheme()
    setNotice('Theme colors restored to platform defaults.')
  }

  const handleSaveConfig = (e: FormEvent) => {
    e.preventDefault()
    updateGlobalPosConfig(draft)
    setNotice('Saved global POS platform configuration and logged in Audit History.')
  }

  const handleManualBackup = () => {
    const created = triggerManualBackup('Manual Super Admin Full Snapshot')
    setNotice(`Created verified backup ${created.id} (${created.sizeMb} MB).`)
  }

  const handleExportSnapshotJson = (backupId: string) => {
    const payload = JSON.stringify(
      {
        backupId,
        exportedAt: new Date().toISOString(),
        companiesCount: platformBusinesses.length,
        globalPosConfig,
      },
      null,
      2,
    )
    const blob = new Blob([payload], { type: 'application/json' })
    const url = URL.createObjectURL(blob)
    const link = document.createElement('a')
    link.href = url
    link.download = `${backupId}.json`
    link.click()
    URL.revokeObjectURL(url)
    setNotice(`Downloaded metadata snapshot ${backupId}.json.`)
  }

  return (
    <div className="space-y-5 pb-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            {activeTab === 'theme'
              ? 'Custom UI & Brand Theme'
              : 'System Settings, Backups & Coupons'}
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            {activeTab === 'theme'
              ? 'Customize live primary, sidebar, and background colors across the Super Admin console'
              : 'Configure global POS defaults, encrypted database backups, and SaaS promotional discount codes'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleManualBackup}
            className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
          >
            <CheckCircleIcon className="h-3.5 w-3.5 text-emerald-600" />
            <span>Run Backup Now</span>
          </button>
          <Link
            to="/platform/coupons/new"
            className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-primary px-3.5 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition whitespace-nowrap"
          >
            <PlusIcon className="h-4 w-4" />
            <span>Create Coupon</span>
          </Link>
        </div>
      </div>

      {notice && (
        <Alert variant="success" onDismiss={() => setNotice(null)} className="text-sm">
          {notice}
        </Alert>
      )}

      {/* Tab Bar */}
      <div className="rounded-xl border border-divider bg-app/60 p-1 overflow-x-auto">
        <div role="tablist" aria-label="Platform system sections" className="flex items-center gap-1 min-w-max">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'system'}
            onClick={() => handleSelectTab('system')}
            className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-semibold transition cursor-pointer ${
              activeTab === 'system'
                ? 'bg-surface text-ink font-bold shadow-2xs border border-divider/70'
                : 'text-ink-muted hover:text-ink hover:bg-surface/60'
            }`}
          >
            <SettingsIcon className={`h-4 w-4 ${activeTab === 'system' ? 'text-primary' : 'text-ink-muted'}`} />
            <span>System, Backups &amp; Coupons</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'theme'}
            onClick={() => handleSelectTab('theme')}
            className={`flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-semibold transition cursor-pointer ${
              activeTab === 'theme'
                ? 'bg-surface text-ink font-bold shadow-2xs border border-divider/70'
                : 'text-ink-muted hover:text-ink hover:bg-surface/60'
            }`}
          >
            <PaletteIcon className={`h-4 w-4 ${activeTab === 'theme' ? 'text-primary' : 'text-ink-muted'}`} />
            <span>Custom UI Design</span>
          </button>
        </div>
      </div>

      {activeTab === 'theme' ? (
        <ThemeSettingsTab
          theme={theme}
          presets={presets}
          currency={globalPosConfig.defaultCurrency || 'GHS'}
          onPrimaryChange={setPrimaryColor}
          onSidebarChange={setSidebarColor}
          onAppBgChange={setAppBgColor}
          onApplyPreset={applyPreset}
          onResetTheme={handleResetTheme}
        />
      ) : (
        <>

      {/* Global POS Configuration + Backup Snapshot Status */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <form
          onSubmit={handleSaveConfig}
          className="lg:col-span-7 rounded-xl border border-divider bg-surface p-5 space-y-4"
        >
          <h2 className="font-heading text-sm sm:text-base font-bold text-black">
            Global POS Defaults &amp; Rollout
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div className="space-y-1.5">
              <label htmlFor="sys-curr" className="text-xs font-semibold text-ink">
                Default Platform Currency
              </label>
              <select
                id="sys-curr"
                value={draft.defaultCurrency}
                onChange={(e) => setDraft({ ...draft, defaultCurrency: e.target.value })}
                className="h-9.5 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink cursor-pointer"
              >
                <option value="GHS">GHS (Ghana Cedi)</option>
                <option value="USD">USD (US Dollar)</option>
                <option value="NGN">NGN (Nigerian Naira)</option>
                <option value="KES">KES (Kenyan Shilling)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="sys-tax" className="text-xs font-semibold text-ink">
                Default VAT / Tax Rate (%)
              </label>
              <input
                id="sys-tax"
                type="number"
                min="0"
                max="30"
                step="0.5"
                value={draft.defaultTaxRatePct}
                onChange={(e) => setDraft({ ...draft, defaultTaxRatePct: Number(e.target.value) || 0 })}
                className="h-9.5 w-full rounded-lg border border-divider bg-surface px-3 text-sm tabular-nums text-ink focus:border-primary focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="sys-barcode" className="text-xs font-semibold text-ink">
                Global Barcode Standard
              </label>
              <select
                id="sys-barcode"
                value={draft.barcodeStandard}
                onChange={(e) =>
                  setDraft({ ...draft, barcodeStandard: e.target.value as GlobalPosConfig['barcodeStandard'] })
                }
                className="h-9.5 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink cursor-pointer"
              >
                <option value="EAN-13">EAN-13</option>
                <option value="Code 128">Code 128</option>
                <option value="UPC-A">UPC-A</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="sys-release" className="text-xs font-semibold text-ink">
                POS Terminal Release Channel
              </label>
              <select
                id="sys-release"
                value={draft.posReleaseChannel}
                onChange={(e) =>
                  setDraft({ ...draft, posReleaseChannel: e.target.value as GlobalPosConfig['posReleaseChannel'] })
                }
                className="h-9.5 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink cursor-pointer"
              >
                <option value="Stable (v2.4.1)">Stable (v2.4.1)</option>
                <option value="Beta (v2.5.0-rc1)">Beta (v2.5.0-rc1)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="sys-backup" className="text-xs font-semibold text-ink">
                Automated Backup Schedule
              </label>
              <select
                id="sys-backup"
                value={draft.backupSchedule}
                onChange={(e) =>
                  setDraft({ ...draft, backupSchedule: e.target.value as GlobalPosConfig['backupSchedule'] })
                }
                className="h-9.5 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink cursor-pointer"
              >
                <option value="Daily 02:00 UTC">Daily 02:00 UTC</option>
                <option value="Every 12 Hours">Every 12 Hours</option>
                <option value="Weekly Sunday">Weekly Sunday</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="sys-retain" className="text-xs font-semibold text-ink">
                Backup Retention (days)
              </label>
              <input
                id="sys-retain"
                type="number"
                min="7"
                max="365"
                value={draft.retentionDays}
                onChange={(e) => setDraft({ ...draft, retentionDays: Number(e.target.value) || 90 })}
                className="h-9.5 w-full rounded-lg border border-divider bg-surface px-3 text-sm tabular-nums text-ink focus:border-primary focus:outline-none"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="sys-footer" className="text-xs font-semibold text-ink">
              Default Receipt Footer Branding
            </label>
            <input
              id="sys-footer"
              type="text"
              value={draft.defaultReceiptFooter}
              onChange={(e) => setDraft({ ...draft, defaultReceiptFooter: e.target.value })}
              className="h-9.5 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
            />
          </div>

          <div className="flex justify-end pt-2 border-t border-divider/70">
            <button
              type="submit"
              className="inline-flex h-9.5 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer"
            >
              <CheckCircleIcon className="h-4 w-4" />
              <span>Save Platform Configuration</span>
            </button>
          </div>
        </form>

        {/* Automated Backups History */}
        <section className="lg:col-span-5 rounded-xl border border-divider bg-surface overflow-hidden self-start">
          <div className="px-4 sm:px-5 py-3.5 border-b border-divider/80 flex items-center justify-between">
            <h2 className="font-heading text-sm sm:text-base font-bold text-black">
              Database Backups ({backups.length})
            </h2>
            <span className="inline-flex rounded-full bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 text-[10px] font-semibold text-emerald-800">
              AES-256 Verified
            </span>
          </div>
          <div className="divide-y divide-divider/60">
            {backups.map((b) => (
              <div key={b.id} className="p-4 flex items-center justify-between gap-3 text-xs">
                <div className="min-w-0">
                  <div className="font-mono font-semibold text-ink">{b.id}</div>
                  <div className="text-ink-muted truncate">{b.label}</div>
                  <div className="text-[11px] text-ink-muted tabular-nums mt-0.5">
                    {b.createdAt} · {b.sizeMb} MB · Keep {b.retentionDays}d
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => handleExportSnapshotJson(b.id)}
                  className="inline-flex items-center gap-1 h-7.5 rounded-lg border border-divider bg-surface px-2.5 text-[11px] font-semibold text-ink hover:bg-app cursor-pointer shrink-0"
                >
                  <DownloadIcon className="h-3.5 w-3.5 text-ink-muted" />
                  <span>JSON</span>
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* SaaS Subscription Coupons */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-divider/80 flex items-center justify-between">
          <h2 className="font-heading text-sm sm:text-base font-bold text-black">
            SaaS Subscription Coupons &amp; Promo Codes ({coupons.length})
          </h2>
          <Link to="/platform/coupons/new" className="text-xs font-semibold text-primary hover:underline">
            + Create Coupon
          </Link>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                <th className="py-2.5 px-4">Code / Description</th>
                <th className="py-2.5 px-3">Discount</th>
                <th className="py-2.5 px-3">Applies To</th>
                <th className="py-2.5 px-3 text-center">Redemptions</th>
                <th className="py-2.5 px-3">Expires</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/60">
              {coupons.map((c) => (
                <tr key={c.id} className="hover:bg-app/40 transition-colors">
                  <td className="py-3 px-4">
                    <div className="font-mono font-bold text-ink">{c.code}</div>
                    <div className="text-[11px] text-ink-muted">{c.description}</div>
                  </td>
                  <td className="py-3 px-3 font-semibold text-primary tabular-nums whitespace-nowrap">
                    {c.discountType === 'Percent' ? `${c.discountValue}% off` : `GHS ${c.discountValue} off`}
                  </td>
                  <td className="py-3 px-3 text-ink whitespace-nowrap">{c.appliesTo}</td>
                  <td className="py-3 px-3 text-center tabular-nums text-ink">
                    {c.usedCount} / {c.maxUses}
                  </td>
                  <td className="py-3 px-3 text-xs text-ink-muted tabular-nums whitespace-nowrap">
                    {c.expiresAt}
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        c.active
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                          : 'bg-app text-ink-muted border border-divider'
                      }`}
                    >
                      {c.active ? 'Active' : 'Disabled'}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => {
                        toggleCouponActive(c.id)
                        setNotice(`${c.active ? 'Disabled' : 'Activated'} promo code ${c.code}.`)
                      }}
                      className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                    >
                      {c.active ? 'Disable' : 'Activate'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
        </>
      )}
    </div>
  )
}

export default PlatformSystemPage
