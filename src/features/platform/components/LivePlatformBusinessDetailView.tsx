import { useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router'
import { useAuth } from '../../auth/context/useAuth'
import { formatMinorMoney } from '../../catalogue/api/catalogueApi'
import { startSupportSession } from '../api/platformSupportApi'
import { BusinessEntitlementsForm } from './BusinessEntitlementsForm'
import {
  closeBusiness,
  extendBusinessTrial,
  getBusinessFeatureFlags,
  getSuperAdminBusiness,
  reactivateBusiness,
  suspendBusiness,
  updateBusinessFeatureFlags,
  updateSuperAdminBusiness,
  type LiveFeatureFlagEntry,
  type LivePlatformBusinessDetail,
  type PlatformFeatureFlagKey,
} from '../api/platformBusinessesApi'
import { ApiError, extractErrorMessage } from '../../../shared/api/httpClient'
import { Alert } from '../../../shared/ui/Alert'
import { ArrowLeftIcon, ShieldCheckIcon, XIcon } from '../../../shared/ui/icons'

function formatDate(raw: string | null | undefined): string {
  if (!raw) return '—'
  const ts = Date.parse(raw)
  if (!Number.isFinite(ts)) return raw
  return new Date(ts).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  })
}

export function LivePlatformBusinessDetailView() {
  const { id } = useParams<{ id: string }>()
  const businessId = id ? decodeURIComponent(id) : ''
  const { session } = useAuth()
  const token = session?.token || ''

  const [biz, setBiz] = useState<LivePlatformBusinessDetail | null>(null)
  const [flagsList, setFlagsList] = useState<LiveFeatureFlagEntry[]>([])
  const [flagsVersion, setFlagsVersion] = useState<number>(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [refreshTick, setRefreshTick] = useState(0)

  // Edit profile form
  const [editOpen, setEditOpen] = useState(false)
  const [editName, setEditName] = useState('')
  const [editLegalName, setEditLegalName] = useState('')
  const [editEmail, setEditEmail] = useState('')
  const [editPhone, setEditPhone] = useState('')
  const [editAddress, setEditAddress] = useState('')
  const [editCity, setEditCity] = useState('')
  const [editCountry, setEditCountry] = useState('')
  const [editRegNo, setEditRegNo] = useState('')
  const [editTaxId, setEditTaxId] = useState('')
  const [editReason, setEditReason] = useState('')

  // Feature flags state
  const [flagDraft, setFlagDraft] = useState<Record<PlatformFeatureFlagKey, boolean>>({
    product_imports: true,
    transfers: true,
    exports: true,
    offline_selling: true,
  })
  const [flagReason, setFlagReason] = useState('')

  // Action modals
  const [modalKind, setModalKind] = useState<
    null | 'extend_trial' | 'suspend' | 'close' | 'reactivate' | 'support'
  >(null)
  const [trialDays, setTrialDays] = useState('14')
  const [actionReason, setActionReason] = useState('')
  const [confirmCloseName, setConfirmCloseName] = useState('')
  const [supportDuration, setSupportDuration] = useState('60')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!token || !businessId) return
    const controller = new AbortController()
    void (async () => {
      try {
        const [detail, flagsRes] = await Promise.all([
          getSuperAdminBusiness(token, businessId, controller.signal),
          getBusinessFeatureFlags(token, businessId, controller.signal).catch(() => null),
        ])
        if (controller.signal.aborted) return
        setBiz(detail)
        if (flagsRes) {
          setFlagsList(flagsRes.flags)
          setFlagsVersion(flagsRes.version)
          const map: Record<PlatformFeatureFlagKey, boolean> = {
            product_imports: true,
            transfers: true,
            exports: true,
            offline_selling: true,
          }
          for (const f of flagsRes.flags) map[f.flag] = f.enabled
          setFlagDraft(map)
        }
        setError(null)
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(extractErrorMessage(err, 'Unable to load business details.'))
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    })()
    return () => controller.abort()
  }, [token, businessId, refreshTick])

  const openEditProfile = () => {
    if (!biz) return
    setEditName(biz.name)
    setEditLegalName(biz.legalName || '')
    setEditEmail(biz.email || '')
    setEditPhone(biz.phone || '')
    setEditAddress(biz.address || '')
    setEditCity(biz.city || '')
    setEditCountry(biz.country || '')
    setEditRegNo(biz.registrationNumber || '')
    setEditTaxId(biz.taxId || '')
    setEditReason('')
    setEditOpen(true)
  }

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault()
    if (!biz || !editReason.trim() || busy) return
    setError(null)
    setBusy(true)
    try {
      const updated = await updateSuperAdminBusiness(token, biz.id, biz.version, {
        reason: editReason.trim(),
        name: editName,
        legalName: editLegalName,
        email: editEmail,
        phone: editPhone,
        address: editAddress,
        city: editCity,
        country: editCountry,
        registrationNumber: editRegNo,
        taxId: editTaxId,
      })
      setBiz(updated)
      setFlagsVersion(updated.version)
      setEditOpen(false)
      setNotice(`Business profile updated (v${updated.version}).`)
    } catch (err) {
      if (err instanceof ApiError && err.status === 412) {
        setError('Business was modified elsewhere. Reloading latest version...')
        setEditOpen(false)
        setLoading(true)
        setRefreshTick((n) => n + 1)
      } else {
        setError(extractErrorMessage(err, 'Unable to update business profile.'))
      }
    } finally {
      setBusy(false)
    }
  }

  const handleSaveFlags = async (e: FormEvent) => {
    e.preventDefault()
    if (!biz || !flagReason.trim() || busy) return
    setError(null)
    setBusy(true)
    try {
      const updated = await updateBusinessFeatureFlags(
        token,
        biz.id,
        flagsVersion,
        flagDraft,
        flagReason.trim(),
      )
      setFlagsList(updated.flags)
      setFlagsVersion(updated.version)
      setFlagReason('')
      setNotice(`Feature flags updated (v${updated.version}).`)
      setRefreshTick((n) => n + 1)
    } catch (err) {
      if (err instanceof ApiError && err.status === 412) {
        setError('Feature flags changed elsewhere. Reloading...')
        setLoading(true)
        setRefreshTick((n) => n + 1)
      } else {
        setError(extractErrorMessage(err, 'Unable to update feature flags.'))
      }
    } finally {
      setBusy(false)
    }
  }

  const handleLifecycleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!biz || !modalKind || !actionReason.trim() || busy) return
    setError(null)
    setBusy(true)
    try {
      if (modalKind === 'extend_trial') {
        const updated = await extendBusinessTrial(
          token,
          biz.id,
          Number.parseInt(trialDays, 10) || 14,
          actionReason.trim(),
        )
        setBiz(updated)
        setNotice(`Trial extended by ${trialDays} day(s).`)
      } else if (modalKind === 'suspend') {
        const updated = await suspendBusiness(token, biz.id, actionReason.trim())
        setBiz(updated)
        setNotice(`Business "${updated.name}" suspended.`)
      } else if (modalKind === 'close') {
        const updated = await closeBusiness(token, biz.id, confirmCloseName, actionReason.trim())
        setBiz(updated)
        setNotice(`Business "${updated.name}" closed.`)
      } else if (modalKind === 'reactivate') {
        const updated = await reactivateBusiness(token, biz.id, actionReason.trim())
        setBiz(updated)
        setNotice(`Business "${updated.name}" reactivated.`)
      } else if (modalKind === 'support') {
        await startSupportSession(token, biz.id, {
          reason: actionReason.trim(),
          durationMinutes: Number.parseInt(supportDuration, 10) || 60,
        })
        setNotice('Support session started. Owners have been notified.')
        setRefreshTick((n) => n + 1)
      }
      setModalKind(null)
      setActionReason('')
      setConfirmCloseName('')
    } catch (err) {
      setError(extractErrorMessage(err, 'Action failed.'))
    } finally {
      setBusy(false)
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-divider bg-surface p-10 text-center text-sm text-ink-muted">
        Loading business details...
      </div>
    )
  }

  if (!biz) {
    return (
      <div className="space-y-4">
        <Alert variant="danger">{error || 'Business not found.'}</Alert>
        <Link to="/platform/companies" className="text-sm font-semibold text-primary hover:underline">
          ← Back to Businesses
        </Link>
      </div>
    )
  }

  return (
    <div className="space-y-5 pb-10">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <Link
            to="/platform/companies"
            className="inline-flex items-center gap-1 text-xs font-medium text-ink-muted hover:text-primary"
          >
            <ArrowLeftIcon className="h-3.5 w-3.5" />
            <span>Back to Businesses</span>
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-semibold text-ink tracking-tight">{biz.name}</h1>
            <span className="rounded-full border border-divider bg-app px-2.5 py-0.5 text-xs font-medium capitalize text-ink">
              {biz.status}
            </span>
            <span className="text-xs text-ink-muted">v{biz.version}</span>
          </div>
          <p className="text-xs text-ink-muted">
            {biz.legalName || '—'} · {biz.city || '—'}, {biz.country || '—'} · {biz.currency} ·{' '}
            {biz.timezone}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={openEditProfile}
            className="h-9 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app cursor-pointer"
          >
            Edit Profile
          </button>
          {biz.status === 'active' && (
            <>
              <button
                type="button"
                onClick={() => setModalKind('support')}
                className="inline-flex items-center gap-1 h-9 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app cursor-pointer"
              >
                <ShieldCheckIcon className="h-3.5 w-3.5" />
                <span>Support Session</span>
              </button>
              <button
                type="button"
                onClick={() => setModalKind('extend_trial')}
                className="h-9 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app cursor-pointer"
              >
                Extend Trial
              </button>
              <button
                type="button"
                onClick={() => setModalKind('suspend')}
                className="h-9 rounded-lg border border-amber-300 bg-amber-50 px-3 text-xs font-semibold text-amber-950 cursor-pointer"
              >
                Suspend
              </button>
            </>
          )}
          {biz.status !== 'active' && (
            <button
              type="button"
              onClick={() => setModalKind('reactivate')}
              className="h-9 rounded-lg bg-primary px-3.5 text-xs font-semibold text-on-primary cursor-pointer"
            >
              Reactivate
            </button>
          )}
          {biz.status !== 'closed' && (
            <button
              type="button"
              onClick={() => setModalKind('close')}
              className="h-9 rounded-lg border border-rose-300 bg-rose-50 px-3 text-xs font-semibold text-rose-800 cursor-pointer"
            >
              Close Business
            </button>
          )}
        </div>
      </div>

      {notice && (
        <Alert variant="success" onDismiss={() => setNotice(null)}>
          {notice}
        </Alert>
      )}
      {error && (
        <Alert variant="danger" onDismiss={() => setError(null)}>
          {error}
        </Alert>
      )}
      {biz.statusReason && (
        <Alert variant="warning">
          <strong>Status reason:</strong> {biz.statusReason} ({formatDate(biz.statusChangedAt)})
        </Alert>
      )}

      {/* KPI Row */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-divider bg-surface p-4">
          <div className="text-xs text-ink-muted">MRR</div>
          <div className="mt-1 text-xl font-bold tabular-nums text-ink">
            {formatMinorMoney(biz.mrrMinor, biz.currency, 2)}
          </div>
          <div className="text-xs text-ink-muted">
            {biz.overdueInvoices} overdue invoice(s)
          </div>
        </div>
        <div className="rounded-xl border border-divider bg-surface p-4">
          <div className="text-xs text-ink-muted">Usage</div>
          <div className="mt-1 text-base font-bold tabular-nums text-ink">
            {biz.usage.branches}B · {biz.usage.staff}S · {biz.usage.tills}T
          </div>
          <div className="text-xs text-ink-muted">Branches · Staff · Tills</div>
        </div>
        <div className="rounded-xl border border-divider bg-surface p-4">
          <div className="text-xs text-ink-muted">Health</div>
          <div className="mt-1 text-base font-bold capitalize text-ink">
            {biz.health.status.replace('_', ' ')}
          </div>
          <div className="text-xs text-ink-muted truncate">
            {biz.health.reasons?.join(', ') || 'All clear'}
          </div>
        </div>
        <div className="rounded-xl border border-divider bg-surface p-4">
          <div className="text-xs text-ink-muted">Active Support</div>
          <div className="mt-1 text-xl font-bold tabular-nums text-ink">
            {biz.activeSupportSessions.length}
          </div>
          <div className="text-xs text-ink-muted">Open operator session(s)</div>
        </div>
      </div>

      {/* Edit Profile Inline Panel */}
      {editOpen && (
        <form
          onSubmit={handleSaveProfile}
          className="rounded-xl border border-primary/40 bg-surface p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-ink">Edit Business Details</h2>
            <button
              type="button"
              onClick={() => setEditOpen(false)}
              className="text-xs text-ink-muted hover:text-ink cursor-pointer"
            >
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 text-sm">
            <input type="text" required value={editName} onChange={(e) => setEditName(e.target.value)} placeholder="Trading Name *" className="h-9.5 rounded-lg border border-divider bg-app px-3" />
            <input type="text" value={editLegalName} onChange={(e) => setEditLegalName(e.target.value)} placeholder="Legal Name" className="h-9.5 rounded-lg border border-divider bg-app px-3" />
            <input type="email" value={editEmail} onChange={(e) => setEditEmail(e.target.value)} placeholder="Email" className="h-9.5 rounded-lg border border-divider bg-app px-3" />
            <input type="text" value={editPhone} onChange={(e) => setEditPhone(e.target.value)} placeholder="Phone" className="h-9.5 rounded-lg border border-divider bg-app px-3" />
            <input type="text" value={editAddress} onChange={(e) => setEditAddress(e.target.value)} placeholder="Address" className="h-9.5 rounded-lg border border-divider bg-app px-3" />
            <input type="text" value={editCity} onChange={(e) => setEditCity(e.target.value)} placeholder="City" className="h-9.5 rounded-lg border border-divider bg-app px-3" />
            <input type="text" value={editCountry} onChange={(e) => setEditCountry(e.target.value)} placeholder="Country" className="h-9.5 rounded-lg border border-divider bg-app px-3" />
            <input type="text" value={editRegNo} onChange={(e) => setEditRegNo(e.target.value)} placeholder="Registration #" className="h-9.5 rounded-lg border border-divider bg-app px-3" />
            <input type="text" value={editTaxId} onChange={(e) => setEditTaxId(e.target.value)} placeholder="Tax ID" className="h-9.5 rounded-lg border border-divider bg-app px-3" />
            <input type="text" required value={editReason} onChange={(e) => setEditReason(e.target.value)} placeholder="Audit reason *" className="sm:col-span-3 h-9.5 rounded-lg border border-divider bg-app px-3" />
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setEditOpen(false)} className="h-9 rounded-lg border border-divider bg-app px-4 text-xs text-ink cursor-pointer">
              Cancel
            </button>
            <button type="submit" disabled={busy} className="h-9 rounded-lg bg-primary px-4 text-xs font-semibold text-on-primary cursor-pointer">
              {busy ? 'Saving...' : 'Save Profile'}
            </button>
          </div>
        </form>
      )}

      {/* Owners + Feature Flags */}
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <div className="rounded-xl border border-divider bg-surface p-5 space-y-3">
          <h2 className="text-sm font-semibold text-ink">Owners ({biz.owners.length})</h2>
          <div className="divide-y divide-divider text-xs">
            {biz.owners.map((o) => (
              <div key={o.membershipId} className="py-2 flex justify-between">
                <span className="font-semibold text-ink">{o.fullName}</span>
                <span className="text-ink-muted">{o.email}</span>
              </div>
            ))}
          </div>
        </div>

        <form
          onSubmit={handleSaveFlags}
          className="rounded-xl border border-divider bg-surface p-5 space-y-3"
        >
          <h2 className="text-sm font-semibold text-ink">Feature Flags (v{flagsVersion})</h2>
          <div className="space-y-2 text-xs">
            {flagsList.map((f) => (
              <label key={f.flag} className="flex items-center justify-between gap-2 cursor-pointer">
                <span className="text-ink">{f.label}</span>
                <input
                  type="checkbox"
                  checked={Boolean(flagDraft[f.flag])}
                  onChange={(e) =>
                    setFlagDraft((prev) => ({ ...prev, [f.flag]: e.target.checked }))
                  }
                  className="h-4 w-4 rounded border-divider text-primary"
                />
              </label>
            ))}
          </div>
          <div className="flex gap-2 pt-2">
            <input
              type="text"
              required
              value={flagReason}
              onChange={(e) => setFlagReason(e.target.value)}
              placeholder="Reason for changing flags *"
              className="h-9 flex-1 rounded-lg border border-divider bg-app px-3 text-xs text-ink"
            />
            <button
              type="submit"
              disabled={busy || !flagReason.trim()}
              className="h-9 rounded-lg bg-primary px-3.5 text-xs font-semibold text-on-primary disabled:opacity-50 cursor-pointer"
            >
              Save Flags
            </button>
          </div>
        </form>
      </div>

      <BusinessEntitlementsForm
        businessId={biz.id}
        limits={biz.entitlements?.limits}
        usage={biz.usage}
        onSaved={(message) => {
          setNotice(message)
          setRefreshTick((t) => t + 1)
        }}
      />

      {/* Recent Invoices */}
      <div className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="flex items-center justify-between border-b border-divider px-4 py-3">
          <h2 className="text-sm font-semibold text-ink">Recent Invoices</h2>
          <Link
            to={`/platform/transactions?businessId=${encodeURIComponent(biz.id)}`}
            className="text-xs font-semibold text-primary hover:underline"
          >
            View all invoices →
          </Link>
        </div>
        {biz.recentInvoices.length === 0 ? (
          <div className="p-5 text-xs text-ink-muted">No invoices issued for this business yet.</div>
        ) : (
          <div className="divide-y divide-divider text-xs">
            {biz.recentInvoices.map((inv) => (
              <div key={inv.id} className="flex items-center justify-between px-4 py-2.5">
                <div>
                  <span className="font-semibold text-ink">{inv.number}</span>
                  <span className="ml-2 capitalize text-ink-muted">{inv.status}</span>
                </div>
                <div className="tabular-nums font-semibold text-ink">
                  {formatMinorMoney(inv.amountMinor, biz.currency, 2)} · Due {formatDate(inv.dueAt)}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Lifecycle / Support Modal */}
      {modalKind && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
        >
          <form
            onSubmit={handleLifecycleSubmit}
            className="w-full max-w-md rounded-2xl border border-divider bg-surface p-5 shadow-xl space-y-4"
          >
            <div className="flex items-start justify-between">
              <h3 className="text-base font-semibold text-ink capitalize">
                {modalKind.replace('_', ' ')} — {biz.name}
              </h3>
              <button
                type="button"
                onClick={() => setModalKind(null)}
                className="rounded-lg p-1 text-ink-muted hover:bg-app cursor-pointer"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>

            {modalKind === 'extend_trial' && (
              <div>
                <label className="block text-xs font-medium text-ink-muted mb-1">
                  Extra Days (1–90) *
                </label>
                <input
                  type="number"
                  min={1}
                  max={90}
                  required
                  value={trialDays}
                  onChange={(e) => setTrialDays(e.target.value)}
                  className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm tabular-nums text-ink"
                />
              </div>
            )}

            {modalKind === 'support' && (
              <div>
                <label className="block text-xs font-medium text-ink-muted mb-1">
                  Duration (15–240 minutes) *
                </label>
                <input
                  type="number"
                  min={15}
                  max={240}
                  required
                  value={supportDuration}
                  onChange={(e) => setSupportDuration(e.target.value)}
                  className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm tabular-nums text-ink"
                />
              </div>
            )}

            {modalKind === 'close' && (
              <div>
                <label className="block text-xs font-medium text-ink-muted mb-1">
                  Type <strong>{biz.name}</strong> to confirm closing *
                </label>
                <input
                  type="text"
                  required
                  value={confirmCloseName}
                  onChange={(e) => setConfirmCloseName(e.target.value)}
                  placeholder={biz.name}
                  className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-medium text-ink-muted mb-1">Reason *</label>
              <textarea
                required
                rows={3}
                value={actionReason}
                onChange={(e) => setActionReason(e.target.value)}
                placeholder="Audit reason..."
                className="w-full rounded-lg border border-divider bg-app p-2.5 text-sm text-ink"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalKind(null)}
                className="h-9 rounded-lg border border-divider bg-app px-3.5 text-xs text-ink cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className={`h-9 rounded-lg px-4 text-xs font-semibold text-white cursor-pointer ${
                  modalKind === 'close' ? 'bg-rose-600' : 'bg-primary text-on-primary'
                }`}
              >
                {busy ? 'Processing...' : 'Confirm'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
