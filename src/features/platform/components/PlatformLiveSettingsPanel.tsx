import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { ApiError, extractErrorMessage } from '../../../shared/api/httpClient'
import { formatDateTime } from '../../../shared/lib/money'
import { Alert } from '../../../shared/ui/Alert'
import { CheckCircleIcon } from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import {
  getPlatformSettings,
  getServiceHealth,
  updateGlobalPosConfig,
  updatePlatformSettings,
  type GlobalPosConfig,
  type PlatformSettings,
  type ServiceHealth,
} from '../api/platformSystemApi'

const inputClass =
  'h-9.5 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none'

function Field({ id, label, children, hint }: { id: string; label: string; children: ReactNode; hint?: string }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="text-xs font-semibold text-ink">
        {label}
      </label>
      {children}
      {hint && <p className="text-[11px] text-ink-muted">{hint}</p>}
    </div>
  )
}

function Toggle({
  id,
  label,
  checked,
  onChange,
}: {
  id: string
  label: string
  checked: boolean
  onChange: (value: boolean) => void
}) {
  return (
    <label htmlFor={id} className="flex items-center justify-between gap-3 text-xs text-ink cursor-pointer">
      <span>{label}</span>
      <input id={id} type="checkbox" checked={checked} onChange={(e) => onChange(e.target.checked)} />
    </label>
  )
}

function conflictMessage(cause: unknown, fallback: string) {
  return cause instanceof ApiError && cause.status === 412
    ? 'Someone else saved these settings first. The latest values have been loaded; review them and save again.'
    : extractErrorMessage(cause, fallback)
}

/** Live platform settings (`/superadmin/settings`), global POS defaults and service health. */
export function PlatformLiveSettingsPanel({ onNotice }: { onNotice: (message: string) => void }) {
  const { session } = useAuth()
  const token = session?.token || ''

  const [settings, setSettings] = useState<PlatformSettings | null>(null)
  const [posConfig, setPosConfig] = useState<GlobalPosConfig | null>(null)
  const [settingsDraft, setSettingsDraft] = useState<PlatformSettings | null>(null)
  const [posDraft, setPosDraft] = useState<GlobalPosConfig | null>(null)
  const [settingsReason, setSettingsReason] = useState('')
  const [posReason, setPosReason] = useState('')
  const [health, setHealth] = useState<ServiceHealth | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [settingsError, setSettingsError] = useState<string | null>(null)
  const [posError, setPosError] = useState<string | null>(null)
  const [savingSettings, setSavingSettings] = useState(false)
  const [savingPos, setSavingPos] = useState(false)

  const load = useCallback(
    async (signal?: AbortSignal) => {
      if (!token) return
      try {
        const result = await getPlatformSettings(token, signal)
        setSettings(result.settings)
        setSettingsDraft(result.settings)
        setPosConfig(result.globalPosConfig)
        setPosDraft(result.globalPosConfig)
        setLoadError(null)
      } catch (cause) {
        if (!signal?.aborted) setLoadError(extractErrorMessage(cause, 'Unable to load platform settings.'))
      }
    },
    [token],
  )

  useEffect(() => {
    const controller = new AbortController()
    void (async () => {
      if (!token) return
      getServiceHealth(token, controller.signal)
        .then(setHealth)
        .catch(() => setHealth(null))
      await load(controller.signal)
    })()
    return () => controller.abort()
  }, [load, token])

  const handleSaveSettings = async (event: FormEvent) => {
    event.preventDefault()
    if (!settings || !settingsDraft) return
    if (!settingsReason.trim()) {
      setSettingsError('Enter a reason for this change. It is kept in the audit log.')
      return
    }
    setSavingSettings(true)
    setSettingsError(null)
    try {
      const updated = await updatePlatformSettings(token, settings.version, {
        reason: settingsReason,
        graceDays: settingsDraft.graceDays,
        minimumTillVersion: settingsDraft.minimumTillVersion?.trim() || null,
        latestTillVersion: settingsDraft.latestTillVersion?.trim() || null,
        minimumWebVersion: settingsDraft.minimumWebVersion?.trim() || null,
        maintenanceMessage: settingsDraft.maintenanceMessage?.trim() || null,
      })
      setSettings(updated)
      setSettingsDraft(updated)
      setSettingsReason('')
      onNotice('Saved platform settings.')
    } catch (cause) {
      setSettingsError(conflictMessage(cause, 'Could not save platform settings.'))
      if (cause instanceof ApiError && cause.status === 412) void load()
    } finally {
      setSavingSettings(false)
    }
  }

  const handleSavePos = async (event: FormEvent) => {
    event.preventDefault()
    if (!posConfig || !posDraft) return
    if (!posReason.trim()) {
      setPosError('Enter a reason for this change. It is kept in the audit log.')
      return
    }
    setSavingPos(true)
    setPosError(null)
    try {
      const updated = await updateGlobalPosConfig(token, posConfig.version, {
        reason: posReason,
        receipt: { ...posDraft.receipt, footer: posDraft.receipt.footer?.trim() || null },
        posCheckout: posDraft.posCheckout,
      })
      setPosConfig(updated)
      setPosDraft(updated)
      setPosReason('')
      onNotice('Saved global POS defaults.')
    } catch (cause) {
      setPosError(conflictMessage(cause, 'Could not save the POS defaults.'))
      if (cause instanceof ApiError && cause.status === 412) void load()
    } finally {
      setSavingPos(false)
    }
  }

  if (loadError) {
    return (
      <Alert variant="danger" className="text-sm">
        <span>{loadError}</span>{' '}
        <button type="button" onClick={() => void load()} className="font-semibold underline cursor-pointer">
          Retry
        </button>
      </Alert>
    )
  }
  if (!settingsDraft || !posDraft) {
    return <div className="py-10 text-center text-sm text-ink-muted">Loading platform settings…</div>
  }

  const setReceipt = (patch: Partial<GlobalPosConfig['receipt']>) =>
    setPosDraft({ ...posDraft, receipt: { ...posDraft.receipt, ...patch } })
  const setCheckout = (patch: Partial<GlobalPosConfig['posCheckout']>) =>
    setPosDraft({ ...posDraft, posCheckout: { ...posDraft.posCheckout, ...patch } })

  return (
    <div className="space-y-4">
      {health && (
        <section className="rounded-xl border border-divider bg-surface p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-heading text-sm sm:text-base font-bold text-black">Service Health</h2>
            <span
              className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                health.status === 'ok'
                  ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                  : 'bg-amber-50 text-amber-900 border border-amber-200/80'
              }`}
            >
              {health.status === 'ok' ? 'All systems normal' : 'Degraded'}
            </span>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            <div>
              <p className="text-ink-muted">Database</p>
              <p className="font-semibold text-ink">
                {health.database.status === 'ok' ? 'Up' : 'Down'}
                {health.database.latencyMs != null ? ` · ${health.database.latencyMs} ms` : ''}
              </p>
            </div>
            <div>
              <p className="text-ink-muted">Environment</p>
              <p className="font-semibold text-ink">
                {health.service.environment} · {Math.round(health.service.uptimeSeconds / 3600)}h up
              </p>
            </div>
            <div>
              <p className="text-ink-muted">Integrations</p>
              <p className="font-semibold text-ink">
                Email {health.integrations.email ? 'on' : 'off'} · Push {health.integrations.push ? 'on' : 'off'} ·
                Images {health.integrations.imageUploads ? 'on' : 'off'}
              </p>
            </div>
            <div>
              <p className="text-ink-muted">Till uploads (last hour)</p>
              <p className="font-semibold text-ink tabular-nums">
                {health.tillUploadsLastHour
                  ? `${health.tillUploadsLastHour.accepted} ok · ${health.tillUploadsLastHour.reviewRequired} review · ${health.tillUploadsLastHour.rejected} rejected`
                  : 'No data'}
              </p>
            </div>
          </div>
          {health.jobs.length > 0 && (
            <ul className="divide-y divide-divider/60 text-xs border-t border-divider/70">
              {health.jobs.map((job) => (
                <li key={job.name} className="flex items-center justify-between gap-2 py-2">
                  <span className="font-mono text-ink">{job.name}</span>
                  <span className="text-ink-muted tabular-nums">
                    <span className={job.status === 'ok' ? 'text-emerald-700' : 'text-rose-700'}>{job.status}</span>
                    {' · '}
                    {formatDateTime(job.lastRunAt)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <form onSubmit={handleSaveSettings} className="rounded-xl border border-divider bg-surface p-5 space-y-4">
          <h2 className="font-heading text-sm sm:text-base font-bold text-black">Platform Settings</h2>
          {settingsError && (
            <Alert variant="danger" onDismiss={() => setSettingsError(null)} className="text-xs">
              {settingsError}
            </Alert>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Field id="set-grace" label="Payment Grace Period (days)">
              <input
                id="set-grace"
                type="number"
                min={0}
                max={90}
                value={settingsDraft.graceDays}
                onChange={(e) => setSettingsDraft({ ...settingsDraft, graceDays: Number(e.target.value) || 0 })}
                className={`${inputClass} tabular-nums`}
              />
            </Field>
            <Field id="set-web" label="Minimum Web App Version">
              <input
                id="set-web"
                value={settingsDraft.minimumWebVersion || ''}
                onChange={(e) => setSettingsDraft({ ...settingsDraft, minimumWebVersion: e.target.value })}
                placeholder="e.g. 1.4.0"
                className={inputClass}
              />
            </Field>
            <Field id="set-min-till" label="Minimum Till Version">
              <input
                id="set-min-till"
                value={settingsDraft.minimumTillVersion || ''}
                onChange={(e) => setSettingsDraft({ ...settingsDraft, minimumTillVersion: e.target.value })}
                placeholder="e.g. 2.4.0"
                className={inputClass}
              />
            </Field>
            <Field id="set-latest-till" label="Latest Till Version">
              <input
                id="set-latest-till"
                value={settingsDraft.latestTillVersion || ''}
                onChange={(e) => setSettingsDraft({ ...settingsDraft, latestTillVersion: e.target.value })}
                placeholder="e.g. 2.5.0"
                className={inputClass}
              />
            </Field>
          </div>
          <Field
            id="set-maint"
            label="Maintenance Message"
            hint="Shown to every signed-in user while set. Leave empty to hide it."
          >
            <input
              id="set-maint"
              value={settingsDraft.maintenanceMessage || ''}
              maxLength={500}
              onChange={(e) => setSettingsDraft({ ...settingsDraft, maintenanceMessage: e.target.value })}
              className={inputClass}
            />
          </Field>
          <Field id="set-reason" label="Reason for change *">
            <input
              id="set-reason"
              value={settingsReason}
              maxLength={500}
              onChange={(e) => setSettingsReason(e.target.value)}
              className={inputClass}
            />
          </Field>
          <div className="flex justify-end pt-2 border-t border-divider/70">
            <button
              type="submit"
              disabled={savingSettings}
              className="inline-flex h-9.5 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer disabled:opacity-50"
            >
              <CheckCircleIcon className="h-4 w-4" />
              <span>{savingSettings ? 'Saving...' : 'Save Platform Settings'}</span>
            </button>
          </div>
        </form>

        <form onSubmit={handleSavePos} className="rounded-xl border border-divider bg-surface p-5 space-y-4">
          <h2 className="font-heading text-sm sm:text-base font-bold text-black">Global POS Defaults</h2>
          {posError && (
            <Alert variant="danger" onDismiss={() => setPosError(null)} className="text-xs">
              {posError}
            </Alert>
          )}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <Field id="pos-tax-label" label="Receipt Tax Label">
              <input
                id="pos-tax-label"
                value={posDraft.receipt.taxLabel}
                maxLength={40}
                onChange={(e) => setReceipt({ taxLabel: e.target.value })}
                className={inputClass}
              />
            </Field>
            <Field id="pos-idle" label="Idle Lock (minutes)">
              <input
                id="pos-idle"
                type="number"
                min={0}
                max={240}
                value={posDraft.posCheckout.idleLockMinutes}
                onChange={(e) => setCheckout({ idleLockMinutes: Number(e.target.value) || 0 })}
                className={`${inputClass} tabular-nums`}
              />
            </Field>
            <Field id="pos-max-disc" label="Max Cashier Discount (%)">
              <input
                id="pos-max-disc"
                type="number"
                min={0}
                max={100}
                value={posDraft.posCheckout.maxCashierDiscountPercent}
                disabled={!posDraft.posCheckout.allowCashierDiscounts}
                onChange={(e) => setCheckout({ maxCashierDiscountPercent: Number(e.target.value) || 0 })}
                className={`${inputClass} tabular-nums`}
              />
            </Field>
          </div>
          <Field id="pos-footer" label="Default Receipt Footer">
            <input
              id="pos-footer"
              value={posDraft.receipt.footer || ''}
              maxLength={200}
              onChange={(e) => setReceipt({ footer: e.target.value })}
              className={inputClass}
            />
          </Field>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-2.5 rounded-lg border border-divider/70 p-3">
            <Toggle
              id="pos-branch-addr"
              label="Show branch address"
              checked={posDraft.receipt.showBranchAddress}
              onChange={(v) => setReceipt({ showBranchAddress: v })}
            />
            <Toggle
              id="pos-cashier"
              label="Show cashier name"
              checked={posDraft.receipt.showCashierName}
              onChange={(v) => setReceipt({ showCashierName: v })}
            />
            <Toggle
              id="pos-barcode"
              label="Print receipt barcode"
              checked={posDraft.receipt.showBarcode}
              onChange={(v) => setReceipt({ showBarcode: v })}
            />
            <Toggle
              id="pos-autoprint"
              label="Auto-print on sale"
              checked={posDraft.receipt.autoPrintOnComplete}
              onChange={(v) => setReceipt({ autoPrintOnComplete: v })}
            />
            <Toggle
              id="pos-disc"
              label="Allow cashier discounts"
              checked={posDraft.posCheckout.allowCashierDiscounts}
              onChange={(v) => setCheckout({ allowCashierDiscounts: v })}
            />
            <Toggle
              id="pos-void"
              label="Manager approves voids"
              checked={posDraft.posCheckout.requireManagerVoidApproval}
              onChange={(v) => setCheckout({ requireManagerVoidApproval: v })}
            />
            <Toggle
              id="pos-float"
              label="Require opening float"
              checked={posDraft.posCheckout.requireOpeningFloat}
              onChange={(v) => setCheckout({ requireOpeningFloat: v })}
            />
          </div>
          <Field id="pos-reason" label="Reason for change *">
            <input
              id="pos-reason"
              value={posReason}
              maxLength={500}
              onChange={(e) => setPosReason(e.target.value)}
              className={inputClass}
            />
          </Field>
          <div className="flex justify-end pt-2 border-t border-divider/70">
            <button
              type="submit"
              disabled={savingPos}
              className="inline-flex h-9.5 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer disabled:opacity-50"
            >
              <CheckCircleIcon className="h-4 w-4" />
              <span>{savingPos ? 'Saving...' : 'Save POS Defaults'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
