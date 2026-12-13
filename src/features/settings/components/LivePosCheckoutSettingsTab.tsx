import { useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../../auth/context/useAuth'
import {
  getBusinessSettings,
  updatePosCheckoutSettingsApi,
  type LivePosCheckoutSettings,
} from '../api/businessGovernanceApi'
import { ApiError, extractErrorMessage } from '../../../shared/api/httpClient'
import { Alert } from '../../../shared/ui/Alert'

export function LivePosCheckoutSettingsTab() {
  const { session } = useAuth()
  const token = session?.token || ''
  const businessId = session?.activeBusiness.businessId || ''
  const restricted = Boolean(session?.subscription?.restricted)

  const [data, setData] = useState<LivePosCheckoutSettings | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [refreshTick, setRefreshTick] = useState(0)

  const [allowCashierDiscounts, setAllowCashierDiscounts] = useState(false)
  const [maxCashierDiscountPercent, setMaxCashierDiscountPercent] = useState('0')
  const [requireManagerVoidApproval, setRequireManagerVoidApproval] = useState(true)
  const [requireOpeningFloat, setRequireOpeningFloat] = useState(true)
  const [idleLockMinutes, setIdleLockMinutes] = useState('0')

  const hydrate = (p: LivePosCheckoutSettings) => {
    setData(p)
    setAllowCashierDiscounts(Boolean(p.allowCashierDiscounts))
    setMaxCashierDiscountPercent(String(p.maxCashierDiscountPercent ?? 0))
    setRequireManagerVoidApproval(Boolean(p.requireManagerVoidApproval))
    setRequireOpeningFloat(Boolean(p.requireOpeningFloat))
    setIdleLockMinutes(String(p.idleLockMinutes ?? 0))
  }

  useEffect(() => {
    if (!token || !businessId) return
    const controller = new AbortController()
    void (async () => {
      try {
        const res = await getBusinessSettings(token, businessId, controller.signal)
        if (controller.signal.aborted) return
        hydrate(res.posCheckout)
        setError(null)
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(extractErrorMessage(err, 'Unable to load checkout policies.'))
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    })()
    return () => controller.abort()
  }, [token, businessId, refreshTick])

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!data || restricted || saving) return
    setError(null)
    setNotice(null)
    const maxPct = Number.parseInt(maxCashierDiscountPercent, 10)
    const idleMins = Number.parseInt(idleLockMinutes, 10)
    if (!Number.isFinite(maxPct) || maxPct < 0 || maxPct > 100) {
      setError('Max cashier discount percent must be between 0 and 100.')
      return
    }
    if (!Number.isFinite(idleMins) || idleMins < 0) {
      setError('Idle lock minutes must be 0 or greater.')
      return
    }
    setSaving(true)
    try {
      const updated = await updatePosCheckoutSettingsApi(token, businessId, data.version, {
        allowCashierDiscounts,
        maxCashierDiscountPercent: maxPct,
        requireManagerVoidApproval,
        requireOpeningFloat,
        idleLockMinutes: idleMins,
      })
      hydrate(updated)
      setNotice(`Checkout policies saved (v${updated.version}).`)
    } catch (err) {
      if (err instanceof ApiError && err.status === 412) {
        setError('Checkout policies were updated elsewhere. Reloading latest version...')
        setLoading(true)
        setRefreshTick((n) => n + 1)
      } else {
        setError(extractErrorMessage(err, 'Unable to save checkout policies.'))
      }
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-divider bg-surface p-8 text-center text-sm text-ink-muted">
        Loading live checkout policies...
      </div>
    )
  }

  return (
    <div className="space-y-4">
      {notice && (
        <Alert variant="success" onDismiss={() => setNotice(null)}>
          {notice}
        </Alert>
      )}
      {error && <Alert variant="danger">{error}</Alert>}

      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-divider bg-surface p-5 space-y-4"
      >
        <div>
          <h2 className="text-base font-semibold text-ink">POS Checkout & Approval Policies</h2>
          <p className="text-xs text-ink-muted">
            Version {data?.version ?? 0} · Controls cashier discounts, void approvals, opening floats, and idle lock.
          </p>
        </div>

        <div className="space-y-3 text-sm">
          <label className="flex items-center gap-2.5 cursor-pointer text-ink">
            <input
              type="checkbox"
              checked={allowCashierDiscounts}
              onChange={(e) => setAllowCashierDiscounts(e.target.checked)}
              className="h-4 w-4 rounded border-divider text-primary"
            />
            <span>Allow cashiers & sales persons to apply discounts without manager approval</span>
          </label>

          <label className="flex items-center gap-2.5 cursor-pointer text-ink">
            <input
              type="checkbox"
              checked={requireManagerVoidApproval}
              onChange={(e) => setRequireManagerVoidApproval(e.target.checked)}
              className="h-4 w-4 rounded border-divider text-primary"
            />
            <span>Require manager approval to clear / void a non-empty basket</span>
          </label>

          <label className="flex items-center gap-2.5 cursor-pointer text-ink">
            <input
              type="checkbox"
              checked={requireOpeningFloat}
              onChange={(e) => setRequireOpeningFloat(e.target.checked)}
              className="h-4 w-4 rounded border-divider text-primary"
            />
            <span>Require opening cash float when starting a shift</span>
          </label>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 pt-2">
          <div>
            <label className="block text-xs font-medium text-ink-muted mb-1">
              Max Cashier Discount (%)
            </label>
            <input
              type="number"
              min={0}
              max={100}
              step={1}
              value={maxCashierDiscountPercent}
              onChange={(e) => setMaxCashierDiscountPercent(e.target.value)}
              className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm tabular-nums text-ink"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-ink-muted mb-1">
              POS Idle Lock (minutes, 0 = disabled)
            </label>
            <input
              type="number"
              min={0}
              step={1}
              value={idleLockMinutes}
              onChange={(e) => setIdleLockMinutes(e.target.value)}
              className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm tabular-nums text-ink"
            />
          </div>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving || restricted}
            className="h-9.5 rounded-lg bg-primary px-5 text-sm font-semibold text-on-primary disabled:opacity-50 cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Checkout Policies'}
          </button>
        </div>
      </form>
    </div>
  )
}
