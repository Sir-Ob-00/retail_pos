import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useAuth } from '../../auth/context/useAuth'
import {
  createTill,
  createTillEnrollmentCode,
  createTillSyncRequest,
  generatePosIdempotencyKey,
  getTill,
  getTillSyncRequest,
  listTills,
  reauthorizeTill,
  renameTill,
  revokeTill,
  type LiveTill,
  type LiveTillDeviceType,
  type LiveTillEnrollmentCode,
  type LiveTillStatus,
  type LiveTillSyncRequest,
} from '../api/tillsAndShiftsApi'
import { LiveSyncExceptionsPanel } from './LiveSyncExceptionsPanel'
import { ApiError, extractErrorMessage } from '../../../shared/api/httpClient'
import { Alert } from '../../../shared/ui/Alert'
import { EyeIcon, PlusIcon, XIcon } from '../../../shared/ui/icons'

function formatDateTime(raw: string | null | undefined): string {
  if (!raw) return '—'
  const ts = Date.parse(raw)
  if (!Number.isFinite(ts)) return raw
  return new Date(ts).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function LiveTillsView() {
  const { session } = useAuth()
  const token = session?.token || ''
  const businessId = session?.activeBusiness.businessId || ''
  const branches = useMemo(
    () => session?.activeBusiness.branches ?? [],
    [session?.activeBusiness.branches],
  )
  const restricted = Boolean(session?.subscription?.restricted)
  const role = session?.activeBusiness.role
  const capabilities = session?.activeBusiness.capabilities ?? []
  const canManageTills =
    !restricted &&
    (capabilities.includes('tills.manage') ||
      role === 'business_owner' ||
      role === 'platform_operator')

  const [activeSection, setActiveSection] = useState<'tills' | 'exceptions'>('tills')
  const [branchId, setBranchId] = useState('')
  const [statusFilter, setStatusFilter] = useState<'' | LiveTillStatus>('')
  const [tills, setTills] = useState<LiveTill[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [refreshTick, setRefreshTick] = useState(0)

  // Add Till modal
  const [addOpen, setAddOpen] = useState(false)
  const [addBranchId, setAddBranchId] = useState(session?.activeBranch?.id || branches[0]?.id || '')
  const [addName, setAddName] = useState('')
  const [addDeviceType, setAddDeviceType] = useState<LiveTillDeviceType>('web')
  const [addIdemKey, setAddIdemKey] = useState(() => generatePosIdempotencyKey('till'))
  const [addBusy, setAddBusy] = useState(false)

  // Inspect / Manage modal
  const [activeTill, setActiveTill] = useState<LiveTill | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [actionReason, setActionReason] = useState('')
  const [modalMode, setModalMode] = useState<'inspect' | 'rename' | 'revoke' | 'reauthorize'>('inspect')
  const [modalBusy, setModalBusy] = useState(false)
  const [modalError, setModalError] = useState<string | null>(null)
  const [enrollmentResult, setEnrollmentResult] = useState<LiveTillEnrollmentCode | null>(null)
  const [syncReason, setSyncReason] = useState('')
  const [syncStatus, setSyncStatus] = useState<LiveTillSyncRequest | null>(null)
  const [syncBusy, setSyncBusy] = useState(false)

  useEffect(() => {
    if (!token || !businessId) return
    const controller = new AbortController()
    void (async () => {
      try {
        const res = await listTills(token, businessId, {
          branchId: branchId || undefined,
          status: statusFilter || undefined,
          limit: 25,
          signal: controller.signal,
        })
        if (controller.signal.aborted) return
        setTills(res.tills)
        setNextCursor(res.nextCursor)
        setHasMore(res.hasMore)
        setError(null)
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(extractErrorMessage(err, 'Unable to load tills.'))
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    })()
    return () => controller.abort()
  }, [token, businessId, branchId, statusFilter, refreshTick])

  const handleLoadMore = async () => {
    if (!hasMore || !nextCursor || loadingMore) return
    setLoadingMore(true)
    try {
      const res = await listTills(token, businessId, {
        branchId: branchId || undefined,
        status: statusFilter || undefined,
        cursor: nextCursor,
        limit: 25,
      })
      setTills((prev) => [...prev, ...res.tills])
      setNextCursor(res.nextCursor)
      setHasMore(res.hasMore)
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load more tills.'))
    } finally {
      setLoadingMore(false)
    }
  }

  const handleAddSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!canManageTills || addBusy || !addBranchId || !addName.trim()) return
    setError(null)
    setAddBusy(true)
    try {
      const created = await createTill(
        token,
        businessId,
        { branchId: addBranchId, name: addName.trim(), deviceType: addDeviceType },
        addIdemKey,
      )
      setTills((prev) => [...prev, created])
      setAddOpen(false)
      setAddName('')
      setAddIdemKey(generatePosIdempotencyKey('till'))
      setNotice(`Till "${created.name}" (${created.receiptPrefix}) added to ${created.branch.name}.`)
    } catch (err) {
      if (err instanceof ApiError && err.code === 'IDEMPOTENCY_CONFLICT') {
        setAddIdemKey(generatePosIdempotencyKey('till'))
      }
      setError(extractErrorMessage(err, 'Unable to add till.'))
    } finally {
      setAddBusy(false)
    }
  }

  const openTillModal = async (tillId: string) => {
    setModalError(null)
    setModalMode('inspect')
    setActionReason('')
    setEnrollmentResult(null)
    setSyncStatus(null)
    setSyncReason('')
    try {
      const fresh = await getTill(token, businessId, tillId)
      setActiveTill(fresh)
      setRenameValue(fresh.name)
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load till details.'))
    }
  }

  const handleGenerateEnrollmentCode = async () => {
    if (!activeTill || syncBusy) return
    setSyncBusy(true)
    setModalError(null)
    try {
      const code = await createTillEnrollmentCode(token, businessId, activeTill.id)
      setEnrollmentResult(code)
    } catch (err) {
      setModalError(extractErrorMessage(err, 'Could not generate enrolment code.'))
    } finally {
      setSyncBusy(false)
    }
  }

  const handleRequestSync = async () => {
    if (!activeTill || syncBusy) return
    setSyncBusy(true)
    setModalError(null)
    try {
      const req = await createTillSyncRequest(token, businessId, activeTill.id, syncReason)
      setSyncStatus(req)
      setSyncReason('')
    } catch (err) {
      setModalError(extractErrorMessage(err, 'Could not queue till sync request.'))
    } finally {
      setSyncBusy(false)
    }
  }

  const handleCheckSyncRequest = async () => {
    if (!activeTill || !syncStatus || syncBusy) return
    setSyncBusy(true)
    setModalError(null)
    try {
      const fresh = await getTillSyncRequest(token, businessId, activeTill.id, syncStatus.requestId)
      setSyncStatus(fresh)
    } catch (err) {
      setModalError(extractErrorMessage(err, 'Could not check sync request status.'))
    } finally {
      setSyncBusy(false)
    }
  }

  const handleRenameSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!activeTill || !renameValue.trim() || modalBusy) return
    setModalError(null)
    setModalBusy(true)
    try {
      const updated = await renameTill(
        token,
        businessId,
        activeTill.id,
        activeTill.version,
        renameValue.trim(),
      )
      setActiveTill(updated)
      setTills((prev) => prev.map((t) => (t.id === updated.id ? updated : t)))
      setModalMode('inspect')
      setNotice(`Till renamed to "${updated.name}".`)
    } catch (err) {
      setModalError(extractErrorMessage(err, 'Unable to rename till.'))
    } finally {
      setModalBusy(false)
    }
  }

  const handleStatusChangeSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!activeTill || !actionReason.trim() || modalBusy) return
    setModalError(null)
    setModalBusy(true)
    try {
      const updated =
        modalMode === 'revoke'
          ? await revokeTill(token, businessId, activeTill.id, actionReason.trim())
          : await reauthorizeTill(token, businessId, activeTill.id, actionReason.trim())
      setActiveTill(updated)
      setTills((prev) => prev.map((t) => (t.id === updated.id ? updated : t)))
      setModalMode('inspect')
      setActionReason('')
      setNotice(
        updated.status === 'revoked'
          ? `Till "${updated.name}" revoked.`
          : `Till "${updated.name}" reauthorized.`,
      )
    } catch (err) {
      setModalError(extractErrorMessage(err, 'Unable to update till status.'))
    } finally {
      setModalBusy(false)
    }
  }

  return (
    <div className="space-y-5 pb-10">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-ink tracking-tight">Tills & Registers</h1>
          <p className="mt-0.5 text-sm text-ink-muted">
            Manage POS registers, receipt prefixes, active shifts, and device authorization.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setLoading(true)
              setRefreshTick((n) => n + 1)
            }}
            className="h-9.5 rounded-lg border border-divider bg-surface px-3.5 text-sm font-medium text-ink hover:bg-app cursor-pointer"
          >
            Refresh
          </button>
          {canManageTills && (
            <button
              type="button"
              onClick={() => {
                setAddIdemKey(generatePosIdempotencyKey('till'))
                setAddOpen(true)
              }}
              className="inline-flex items-center gap-1.5 h-9.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary shadow-sm hover:opacity-95 cursor-pointer"
            >
              <PlusIcon className="h-4 w-4" />
              <span>Add Till</span>
            </button>
          )}
        </div>
      </div>

      {/* Section Switcher: Tills vs Offline Sync Exceptions */}
      <div className="inline-flex rounded-xl border border-divider bg-app/60 p-1">
        {(
          [
            { id: 'tills', label: 'Tills & Registers' },
            { id: 'exceptions', label: 'Offline Sync Exceptions' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setActiveSection(tab.id)}
            className={`rounded-lg px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
              activeSection === tab.id
                ? 'bg-surface text-ink font-bold shadow-2xs border border-divider/70'
                : 'text-ink-muted hover:text-ink'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {activeSection === 'exceptions' ? (
        <LiveSyncExceptionsPanel />
      ) : (
        <>
      {notice && (
        <Alert variant="success" onDismiss={() => setNotice(null)}>
          {notice}
        </Alert>
      )}
      {restricted && (
        <Alert variant="warning">
          This business is read-only due to subscription status. Adding, renaming, or revoking tills is disabled.
        </Alert>
      )}
      {error && <Alert variant="danger">{error}</Alert>}

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 bg-surface border border-divider rounded-xl p-3.5">
        <select
          value={branchId}
          onChange={(e) => {
            setBranchId(e.target.value)
            setLoading(true)
          }}
          aria-label="Filter by branch"
          className="h-9.5 rounded-lg border border-divider bg-app px-3 text-sm text-ink"
        >
          <option value="">All branches</option>
          {branches.map((b) => (
            <option key={b.id} value={b.id}>
              {b.name} ({b.code})
            </option>
          ))}
        </select>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value as '' | LiveTillStatus)
            setLoading(true)
          }}
          aria-label="Filter by status"
          className="h-9.5 rounded-lg border border-divider bg-app px-3 text-sm text-ink"
        >
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="revoked">Revoked</option>
        </select>
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-divider bg-surface">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-divider text-sm">
            <thead className="bg-app/70 text-left text-xs font-semibold uppercase tracking-wider text-ink-muted">
              <tr>
                <th className="px-4 py-3">Till</th>
                <th className="px-4 py-3">Branch</th>
                <th className="px-4 py-3">Receipt Series</th>
                <th className="px-4 py-3">Current Shift</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider">
              {loading ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-ink-muted">
                    Loading tills...
                  </td>
                </tr>
              ) : tills.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-ink-muted">
                    No tills found for these filters.
                  </td>
                </tr>
              ) : (
                tills.map((till) => (
                  <tr key={till.id} className="hover:bg-app/40 transition-colors">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-ink">{till.name}</div>
                      <div className="text-xs text-ink-muted capitalize">
                        {till.deviceType.replace(/_/g, ' ')}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-ink">{till.branch.name}</td>
                    <td className="px-4 py-3 text-xs font-mono text-ink-muted">
                      {till.receiptPrefix} (last #{till.lastReceiptNumber})
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {till.openShift ? (
                        <div>
                          <span className="font-medium text-emerald-700">
                            Open · {till.openShift.cashier.name}
                          </span>
                          <div className="text-ink-muted">
                            since {formatDateTime(till.openShift.openedAt)}
                          </div>
                        </div>
                      ) : (
                        <span className="text-ink-muted">No open shift</span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${
                          till.status === 'active'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                            : 'bg-rose-50 text-rose-800 border border-rose-200/80'
                        }`}
                      >
                        {till.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => void openTillModal(till.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-divider bg-app px-2.5 py-1.5 text-xs font-medium text-ink hover:border-primary cursor-pointer"
                      >
                        <EyeIcon className="h-3.5 w-3.5" />
                        <span>Manage</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {hasMore && (
          <div className="border-t border-divider bg-app/40 px-4 py-3 text-center">
            <button
              type="button"
              disabled={loadingMore}
              onClick={handleLoadMore}
              className="rounded-lg border border-divider bg-surface px-4 py-2 text-xs font-semibold text-ink hover:bg-app disabled:opacity-50 cursor-pointer"
            >
              {loadingMore ? 'Loading more...' : 'Load more tills'}
            </button>
          </div>
        )}
      </div>

      {/* Add Till Modal */}
      {addOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Add till"
        >
          <form
            onSubmit={handleAddSubmit}
            className="w-full max-w-md rounded-2xl border border-divider bg-surface p-5 shadow-xl space-y-4"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-semibold text-ink">Add Till</h3>
                <p className="text-xs text-ink-muted">
                  A unique receipt prefix (e.g. T2) will be assigned automatically.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="rounded-lg p-1 text-ink-muted hover:bg-app cursor-pointer"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium text-ink-muted mb-1">Branch *</label>
              <select
                required
                value={addBranchId}
                onChange={(e) => setAddBranchId(e.target.value)}
                className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
              >
                <option value="">Select branch</option>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.code})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-ink-muted mb-1">Till Name *</label>
              <input
                type="text"
                required
                maxLength={80}
                value={addName}
                onChange={(e) => setAddName(e.target.value)}
                placeholder="e.g. Front Counter 2"
                className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-ink-muted mb-1">Device Type *</label>
              <select
                value={addDeviceType}
                onChange={(e) => setAddDeviceType(e.target.value as LiveTillDeviceType)}
                className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
              >
                <option value="web">Web Browser</option>
                <option value="windows_electron">Windows Desktop (Electron)</option>
              </select>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setAddOpen(false)}
                className="h-9 rounded-lg border border-divider bg-app px-3.5 text-xs font-medium text-ink cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={addBusy}
                className="h-9 rounded-lg bg-primary px-4 text-xs font-semibold text-on-primary disabled:opacity-50 cursor-pointer"
              >
                {addBusy ? 'Adding...' : 'Add Till'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Inspect / Rename / Revoke / Reauthorize Modal */}
      {activeTill && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Manage till"
        >
          <div className="w-full max-w-md rounded-2xl border border-divider bg-surface p-5 shadow-xl space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-semibold text-ink">{activeTill.name}</h3>
                <p className="text-xs text-ink-muted">
                  {activeTill.branch.name} · Prefix {activeTill.receiptPrefix} · v{activeTill.version}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveTill(null)}
                className="rounded-lg p-1 text-ink-muted hover:bg-app cursor-pointer"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>

            {modalError && <Alert variant="danger">{modalError}</Alert>}

            {modalMode === 'inspect' && (
              <>
                <div className="rounded-lg border border-divider bg-app/50 p-3.5 text-xs space-y-1.5">
                  <div className="flex justify-between">
                    <span className="text-ink-muted">Status</span>
                    <span className="font-semibold capitalize text-ink">{activeTill.status}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-ink-muted">Device Type</span>
                    <span className="text-ink capitalize">
                      {activeTill.deviceType.replace(/_/g, ' ')}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-ink-muted">Last Receipt #</span>
                    <span className="font-mono text-ink">{activeTill.lastReceiptNumber}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-ink-muted">Created</span>
                    <span className="text-ink">{formatDateTime(activeTill.createdAt)}</span>
                  </div>
                  {activeTill.revokedReason && (
                    <div className="pt-1 border-t border-divider text-rose-700">
                      Revoked: {activeTill.revokedReason}
                    </div>
                  )}
                </div>

                {/* Offline Enrolment & Sync Controls */}
                {activeTill.status === 'active' && (
                  <div className="rounded-lg border border-divider bg-app/40 p-3.5 space-y-3 text-xs">
                    <div className="font-semibold text-ink">Offline Device Enrolment & Sync</div>

                    {canManageTills && (
                      <div className="space-y-2">
                        <button
                          type="button"
                          disabled={syncBusy}
                          onClick={() => void handleGenerateEnrollmentCode()}
                          className="h-8 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app disabled:opacity-50 cursor-pointer"
                        >
                          {syncBusy ? 'Working…' : 'Generate Enrolment Code'}
                        </button>
                        {enrollmentResult && (
                          <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-emerald-900 space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-mono text-sm font-bold tracking-wider">
                                {enrollmentResult.enrollmentCode}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  void navigator.clipboard?.writeText(
                                    enrollmentResult.enrollmentCode,
                                  )
                                }
                                className="rounded border border-emerald-300 bg-white px-2 py-0.5 text-[11px] font-semibold text-emerald-800 cursor-pointer"
                              >
                                Copy
                              </button>
                            </div>
                            <div className="text-[11px]">
                              One-time code · expires {formatDateTime(enrollmentResult.expiresAt)}
                            </div>
                          </div>
                        )}
                      </div>
                    )}

                    <div className="pt-2 border-t border-divider/70 space-y-2">
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={syncReason}
                          onChange={(e) => setSyncReason(e.target.value)}
                          placeholder="Optional sync reason (e.g. Closing up)"
                          className="h-8 flex-1 rounded-lg border border-divider bg-surface px-2.5 text-xs text-ink"
                        />
                        <button
                          type="button"
                          disabled={syncBusy}
                          onClick={() => void handleRequestSync()}
                          className="h-8 rounded-lg bg-primary px-3 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer shrink-0"
                        >
                          Request Sync
                        </button>
                      </div>
                      {syncStatus && (
                        <div className="rounded-lg border border-divider bg-surface p-2.5 space-y-1">
                          <div className="flex items-center justify-between">
                            <span>
                              Command status:{' '}
                              <strong className="capitalize text-ink">{syncStatus.status}</strong>
                            </span>
                            <button
                              type="button"
                              disabled={syncBusy}
                              onClick={() => void handleCheckSyncRequest()}
                              className="text-[11px] font-semibold text-primary hover:underline cursor-pointer"
                            >
                              Check Status
                            </button>
                          </div>
                          {syncStatus.observed && (
                            <div className="text-[11px] text-ink-muted">
                              Uploaded since request:{' '}
                              <strong className="text-ink">
                                {syncStatus.observed.uploadedSinceRequest ? 'Yes' : 'No'}
                              </strong>
                              {syncStatus.observed.reportedQueueDepth !== null
                                ? ` · Queue: ${syncStatus.observed.reportedQueueDepth}`
                                : ''}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}

                {canManageTills && (
                  <div className="flex flex-wrap justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setModalMode('rename')}
                      className="h-9 rounded-lg border border-divider bg-app px-3.5 text-xs font-semibold text-ink cursor-pointer"
                    >
                      Rename
                    </button>
                    {activeTill.status === 'active' ? (
                      <button
                        type="button"
                        disabled={Boolean(activeTill.openShift)}
                        title={
                          activeTill.openShift
                            ? 'Close the open shift before revoking this till'
                            : undefined
                        }
                        onClick={() => setModalMode('revoke')}
                        className="h-9 rounded-lg border border-rose-300 bg-rose-50 px-3.5 text-xs font-semibold text-rose-800 disabled:opacity-40 cursor-pointer"
                      >
                        Revoke Till
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setModalMode('reauthorize')}
                        className="h-9 rounded-lg bg-primary px-4 text-xs font-semibold text-on-primary cursor-pointer"
                      >
                        Reauthorize Till
                      </button>
                    )}
                  </div>
                )}
              </>
            )}

            {modalMode === 'rename' && (
              <form onSubmit={handleRenameSubmit} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-ink-muted mb-1">
                    New Name *
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={80}
                    value={renameValue}
                    onChange={(e) => setRenameValue(e.target.value)}
                    className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setModalMode('inspect')}
                    className="h-9 rounded-lg border border-divider bg-app px-3.5 text-xs text-ink cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={modalBusy}
                    className="h-9 rounded-lg bg-primary px-4 text-xs font-semibold text-on-primary disabled:opacity-50 cursor-pointer"
                  >
                    {modalBusy ? 'Saving...' : 'Save Name'}
                  </button>
                </div>
              </form>
            )}

            {(modalMode === 'revoke' || modalMode === 'reauthorize') && (
              <form onSubmit={handleStatusChangeSubmit} className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-ink-muted mb-1">
                    Reason for {modalMode === 'revoke' ? 'revoking' : 'reauthorizing'} *
                  </label>
                  <textarea
                    required
                    rows={3}
                    maxLength={500}
                    value={actionReason}
                    onChange={(e) => setActionReason(e.target.value)}
                    placeholder={
                      modalMode === 'revoke'
                        ? 'e.g. Device retired or stolen'
                        : 'e.g. Register returned to service'
                    }
                    className="w-full rounded-lg border border-divider bg-app p-2.5 text-sm text-ink"
                  />
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setModalMode('inspect')}
                    className="h-9 rounded-lg border border-divider bg-app px-3.5 text-xs text-ink cursor-pointer"
                  >
                    Back
                  </button>
                  <button
                    type="submit"
                    disabled={modalBusy || !actionReason.trim()}
                    className={`h-9 rounded-lg px-4 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer ${
                      modalMode === 'revoke' ? 'bg-rose-600' : 'bg-primary text-on-primary'
                    }`}
                  >
                    {modalBusy
                      ? 'Saving...'
                      : modalMode === 'revoke'
                        ? 'Confirm Revoke'
                        : 'Confirm Reauthorize'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
        </>
      )}
    </div>
  )
}
