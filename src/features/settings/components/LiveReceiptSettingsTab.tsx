import { useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../../auth/context/useAuth'
import {
  getBranchConfiguration,
  getBusinessSettings,
  updateReceiptSettingsApi,
  type LiveBranchConfiguration,
  type LiveReceiptSettings,
} from '../api/businessGovernanceApi'
import { ApiError, extractErrorMessage } from '../../../shared/api/httpClient'
import { Alert } from '../../../shared/ui/Alert'

export function LiveReceiptSettingsTab() {
  const { session } = useAuth()
  const token = session?.token || ''
  const businessId = session?.activeBusiness.businessId || ''
  const activeBranchId =
    session?.activeBranch?.id || session?.activeBusiness.branches[0]?.id || ''
  const restricted = Boolean(session?.subscription?.restricted)

  const [data, setData] = useState<LiveReceiptSettings | null>(null)
  const [branchConfig, setBranchConfig] = useState<LiveBranchConfiguration | null>(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [refreshTick, setRefreshTick] = useState(0)

  // Form fields
  const [heading, setHeading] = useState('')
  const [tagline, setTagline] = useState('')
  const [footer, setFooter] = useState('')
  const [taxLabel, setTaxLabel] = useState('VAT')
  const [taxPercent, setTaxPercent] = useState('0')
  const [taxIncludedInPrice, setTaxIncludedInPrice] = useState(true)
  const [showBranchAddress, setShowBranchAddress] = useState(true)
  const [showCashierName, setShowCashierName] = useState(true)
  const [showBarcode, setShowBarcode] = useState(true)
  const [autoPrintOnComplete, setAutoPrintOnComplete] = useState(false)

  const hydrate = (r: LiveReceiptSettings) => {
    setData(r)
    setHeading(r.heading || '')
    setTagline(r.tagline || '')
    setFooter(r.footer || '')
    setTaxLabel(r.taxLabel || 'VAT')
    setTaxPercent(String((r.taxRateBasisPoints ?? 0) / 100))
    setTaxIncludedInPrice(Boolean(r.taxIncludedInPrice))
    setShowBranchAddress(Boolean(r.showBranchAddress))
    setShowCashierName(Boolean(r.showCashierName))
    setShowBarcode(Boolean(r.showBarcode))
    setAutoPrintOnComplete(Boolean(r.autoPrintOnComplete))
  }

  useEffect(() => {
    if (!token || !businessId) return
    const controller = new AbortController()
    void (async () => {
      try {
        const [settingsRes, cfgRes] = await Promise.all([
          getBusinessSettings(token, businessId, controller.signal),
          activeBranchId
            ? getBranchConfiguration(token, businessId, activeBranchId, controller.signal).catch(
                () => null,
              )
            : Promise.resolve(null),
        ])
        if (controller.signal.aborted) return
        hydrate(settingsRes.receipt)
        setBranchConfig(cfgRes)
        setError(null)
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(extractErrorMessage(err, 'Unable to load receipt settings.'))
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    })()
    return () => controller.abort()
  }, [token, businessId, activeBranchId, refreshTick])

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!data || restricted || saving) return
    setError(null)
    setNotice(null)
    const parsedPct = Number.parseFloat(taxPercent)
    if (!Number.isFinite(parsedPct) || parsedPct < 0 || parsedPct > 100) {
      setError('Tax rate must be between 0% and 100%.')
      return
    }
    setSaving(true)
    try {
      const updated = await updateReceiptSettingsApi(token, businessId, data.version, {
        heading: heading.trim() || null,
        tagline: tagline.trim() || null,
        footer: footer.trim() || null,
        taxLabel: taxLabel.trim() || 'VAT',
        taxRateBasisPoints: Math.round(parsedPct * 100),
        taxIncludedInPrice,
        showBranchAddress,
        showCashierName,
        showBarcode,
        autoPrintOnComplete,
      })
      hydrate(updated)
      setNotice(`Receipt & tax settings saved (v${updated.version}).`)
    } catch (err) {
      if (err instanceof ApiError && err.status === 412) {
        setError('Receipt settings were updated elsewhere. Reloading latest version...')
        setLoading(true)
        setRefreshTick((n) => n + 1)
      } else {
        setError(extractErrorMessage(err, 'Unable to save receipt settings.'))
      }
    } finally {
      setSaving(false)
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-divider bg-surface p-8 text-center text-sm text-ink-muted">
        Loading live receipt & tax settings...
      </div>
    )
  }

  return (
    <div className="space-y-5">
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
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-ink">Receipt & Tax Settings</h2>
            <p className="text-xs text-ink-muted">
              Version {data?.version ?? 0} · Applied to all printed POS receipts.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-medium text-ink-muted mb-1">Receipt Heading</label>
            <input
              type="text"
              value={heading}
              onChange={(e) => setHeading(e.target.value)}
              placeholder="e.g. Ama Mart"
              className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-ink-muted mb-1">Tagline</label>
            <input
              type="text"
              value={tagline}
              onChange={(e) => setTagline(e.target.value)}
              placeholder="e.g. Fresh every day"
              className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-ink-muted mb-1">Receipt Footer</label>
            <input
              type="text"
              value={footer}
              onChange={(e) => setFooter(e.target.value)}
              placeholder="e.g. Thank you for shopping with us!"
              className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-ink-muted mb-1">Tax Label *</label>
            <input
              type="text"
              required
              value={taxLabel}
              onChange={(e) => setTaxLabel(e.target.value)}
              placeholder="VAT"
              className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-ink-muted mb-1">
              Tax Rate (%) *
            </label>
            <input
              type="number"
              min={0}
              max={100}
              step={0.01}
              required
              value={taxPercent}
              onChange={(e) => setTaxPercent(e.target.value)}
              className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm tabular-nums text-ink"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 pt-2 text-sm">
          {[
            {
              label: 'Tax included in product prices',
              checked: taxIncludedInPrice,
              set: setTaxIncludedInPrice,
            },
            {
              label: 'Show branch address on receipt',
              checked: showBranchAddress,
              set: setShowBranchAddress,
            },
            {
              label: 'Show cashier name on receipt',
              checked: showCashierName,
              set: setShowCashierName,
            },
            {
              label: 'Show receipt barcode',
              checked: showBarcode,
              set: setShowBarcode,
            },
            {
              label: 'Auto-print on sale completion',
              checked: autoPrintOnComplete,
              set: setAutoPrintOnComplete,
            },
          ].map((opt) => (
            <label key={opt.label} className="flex items-center gap-2.5 cursor-pointer text-ink">
              <input
                type="checkbox"
                checked={opt.checked}
                onChange={(e) => opt.set(e.target.checked)}
                className="h-4 w-4 rounded border-divider text-primary"
              />
              <span>{opt.label}</span>
            </label>
          ))}
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving || restricted}
            className="h-9.5 rounded-lg bg-primary px-5 text-sm font-semibold text-on-primary disabled:opacity-50 cursor-pointer"
          >
            {saving ? 'Saving...' : 'Save Receipt Settings'}
          </button>
        </div>
      </form>

      {branchConfig && (
        <div className="rounded-xl border border-divider bg-surface p-4 text-xs space-y-1.5">
          <div className="font-semibold text-ink">
            Active Branch Checkout Configuration ({branchConfig.branch.name})
          </div>
          <div className="text-ink-muted">
            Currency: {branchConfig.currency} · Timezone: {branchConfig.branch.timezone} · Active
            Tills: {branchConfig.tills.map((t) => `${t.name} (${t.receiptPrefix})`).join(', ') || 'None'}
          </div>
        </div>
      )}
    </div>
  )
}
