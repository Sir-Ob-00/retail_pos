import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../../auth/context/useAuth'
import { can } from '../../auth/lib/permissions'
import {
  formatMinorMoney,
  toMinorUnits,
} from '../../catalogue/api/catalogueApi'
import {
  closeShift,
  generatePosIdempotencyKey,
  getCurrentShift,
  getShift,
  getShiftSummary,
  listShifts,
  openShift,
  reconcileShift,
  type LiveShift,
  type LiveShiftBalanceFilter,
  type LiveShiftStatus,
  type LiveShiftSummary,
} from '../api/tillsAndShiftsApi'
import {
  getBranchConfiguration,
  type LiveBranchConfiguration,
} from '../../settings/api/businessGovernanceApi'
import { ApiError, extractErrorMessage } from '../../../shared/api/httpClient'
import { escapeHtml, printHtmlDocument } from '../../../shared/lib/exportUtils'
import { Alert } from '../../../shared/ui/Alert'
import { CheckCircleIcon, EyeIcon, PlusIcon, PrinterIcon, XIcon } from '../../../shared/ui/icons'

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

export function LiveShiftsView() {
  const { session } = useAuth()
  const token = session?.token || ''
  const businessId = session?.activeBusiness.businessId || ''
  const currentUserId = session?.user.id || ''
  const currency = session?.activeBusiness.currency || 'GHS'
  const currencyExponent = session?.activeBusiness.currencyExponent ?? 2
  const branches = useMemo(
    () => session?.activeBusiness.branches ?? [],
    [session?.activeBusiness.branches],
  )
  const restricted = Boolean(session?.subscription?.restricted)
  const role = session?.activeBusiness.role
  const capabilities = session?.activeBusiness.capabilities ?? []
  const canManageTills = can(role, 'tills.manage', capabilities)
  // Owners, and managers of the branch, may close a shift someone else left open.
  const canCloseOthersShifts =
    role === 'business_owner' || role === 'branch_manager' || role === 'platform_operator'

  const canReconcile =
    !restricted &&
    (capabilities.includes('shifts.reconcile') ||
      role === 'business_owner' ||
      role === 'branch_manager' ||
      role === 'platform_operator')

  const [branchId, setBranchId] = useState('')
  const [statusFilter, setStatusFilter] = useState<'' | LiveShiftStatus>('')
  const [balanceFilter, setBalanceFilter] = useState<'' | LiveShiftBalanceFilter>('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')

  const [shifts, setShifts] = useState<LiveShift[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [refreshTick, setRefreshTick] = useState(0)

  // Open Shift modal
  const [openModal, setOpenModal] = useState(false)
  const [openBranchId, setOpenBranchId] = useState(session?.activeBranch?.id || branches[0]?.id || '')
  const [branchTills, setBranchTills] = useState<LiveBranchConfiguration['tills']>([])
  const [openTillId, setOpenTillId] = useState('')
  const [openingFloat, setOpeningFloat] = useState('0.00')
  const [currentShiftOnTill, setCurrentShiftOnTill] = useState<LiveShift | null>(null)
  // The backend allows one open shift per person: any open shift of yours blocks a new one.
  const [myOpenShift, setMyOpenShift] = useState<LiveShift | null>(null)
  // Open shifts visible to you (owners/managers see their branches'), to spot a till in use.
  const [visibleOpenShifts, setVisibleOpenShifts] = useState<LiveShift[]>([])
  const [openIdemKey, setOpenIdemKey] = useState(() => generatePosIdempotencyKey('shift-open'))
  const [openBusy, setOpenBusy] = useState(false)
  const [openError, setOpenError] = useState<string | null>(null)

  // Detail / Close / Reconcile modal
  const [activeShift, setActiveShift] = useState<LiveShift | null>(null)
  const [activeSummary, setActiveSummary] = useState<LiveShiftSummary | null>(null)
  const [detailError, setDetailError] = useState<string | null>(null)
  const [detailBusy, setDetailBusy] = useState<'close' | 'reconcile' | null>(null)

  // Close form
  const [countedCash, setCountedCash] = useState('')
  const [closingNote, setClosingNote] = useState('')
  const [closeIdemKey, setCloseIdemKey] = useState(() => generatePosIdempotencyKey('shift-close'))

  // Reconcile form
  const [reconCash, setReconCash] = useState('')
  const [reconReason, setReconReason] = useState('')
  const [reconEvidence, setReconEvidence] = useState('')
  const [reconIdemKey, setReconIdemKey] = useState(() => generatePosIdempotencyKey('shift-recon'))

  useEffect(() => {
    if (!token || !businessId) return
    const controller = new AbortController()
    void (async () => {
      try {
        const res = await listShifts(token, businessId, {
          branchId: branchId || undefined,
          status: statusFilter || undefined,
          balance: balanceFilter || undefined,
          dateFrom: dateFrom || undefined,
          dateTo: dateTo || undefined,
          limit: 25,
          signal: controller.signal,
        })
        if (controller.signal.aborted) return
        setShifts(res.shifts)
        setNextCursor(res.nextCursor)
        setHasMore(res.hasMore)
        setError(null)
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(extractErrorMessage(err, 'Unable to load shifts.'))
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    })()
    return () => controller.abort()
  }, [token, businessId, branchId, statusFilter, balanceFilter, dateFrom, dateTo, refreshTick])

  // Load active tills from branch checkout configuration (works for all selling roles)
  useEffect(() => {
    if (!openModal || !token || !businessId || !openBranchId) return
    const controller = new AbortController()
    void (async () => {
      try {
        const cfg = await getBranchConfiguration(
          token,
          businessId,
          openBranchId,
          controller.signal,
        )
        if (controller.signal.aborted) return
        const nextTills = Array.isArray(cfg.tills) ? cfg.tills : []
        setBranchTills(nextTills)
        setOpenTillId((prev) =>
          prev && nextTills.some((t) => t.id === prev) ? prev : nextTills[0]?.id || '',
        )
      } catch {
        if (!controller.signal.aborted) setBranchTills([])
      }
    })()
    return () => controller.abort()
  }, [openModal, token, businessId, openBranchId])

  // Find your own open shift (any branch or till) when the modal opens.
  useEffect(() => {
    const userId = session?.user.id
    if (!openModal || !token || !businessId || !userId) return
    const controller = new AbortController()
    void (async () => {
      try {
        const res = await listShifts(token, businessId, { status: 'open', limit: 100, signal: controller.signal })
        if (controller.signal.aborted) return
        setMyOpenShift(res.shifts.find((sh) => sh.cashier.userId === userId) ?? null)
        setVisibleOpenShifts(res.shifts)
      } catch {
        if (!controller.signal.aborted) {
          setMyOpenShift(null)
          setVisibleOpenShifts([])
        }
      }
    })()
    return () => controller.abort()
  }, [openModal, token, businessId, session?.user.id])

  // Check GET /shifts/current when till is selected in open modal
  useEffect(() => {
    if (!openModal || !token || !businessId || !openBranchId || !openTillId) return
    const controller = new AbortController()
    void (async () => {
      try {
        const cur = await getCurrentShift(
          token,
          businessId,
          openBranchId,
          openTillId,
          controller.signal,
        )
        if (!controller.signal.aborted) setCurrentShiftOnTill(cur)
      } catch {
        if (!controller.signal.aborted) setCurrentShiftOnTill(null)
      }
    })()
    return () => controller.abort()
  }, [openModal, token, businessId, openBranchId, openTillId])

  const handleLoadMore = async () => {
    if (!hasMore || !nextCursor || loadingMore) return
    setLoadingMore(true)
    try {
      const res = await listShifts(token, businessId, {
        branchId: branchId || undefined,
        status: statusFilter || undefined,
        balance: balanceFilter || undefined,
        dateFrom: dateFrom || undefined,
        dateTo: dateTo || undefined,
        cursor: nextCursor,
        limit: 25,
      })
      setShifts((prev) => [...prev, ...res.shifts])
      setNextCursor(res.nextCursor)
      setHasMore(res.hasMore)
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load more shifts.'))
    } finally {
      setLoadingMore(false)
    }
  }

  const blockingShift = myOpenShift ?? currentShiftOnTill
  // Someone else's open shift on the selected till (the till is then in use).
  const tillHolderShift = blockingShift
    ? null
    : (visibleOpenShifts.find(
        (sh) =>
          sh.till.id === openTillId &&
          sh.branch.id === openBranchId &&
          sh.cashier.userId !== session?.user.id,
      ) ?? null)

  const handleOpenShiftSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (restricted || openBusy || !openBranchId || !openTillId) return
    setOpenError(null)
    const floatMinor = toMinorUnits(openingFloat, currencyExponent)
    if (floatMinor === null || floatMinor < 0) {
      setOpenError('Opening float must be 0 or greater.')
      return
    }
    setOpenBusy(true)
    try {
      const opened = await openShift(
        token,
        businessId,
        { branchId: openBranchId, tillId: openTillId, openingFloatMinor: floatMinor },
        openIdemKey,
      )
      setShifts((prev) => [opened, ...prev])
      setOpenModal(false)
      setOpenIdemKey(generatePosIdempotencyKey('shift-open'))
      setNotice(`Shift opened on ${opened.till.name} (${opened.branch.name}).`)
    } catch (err) {
      if (err instanceof ApiError && err.code === 'IDEMPOTENCY_CONFLICT') {
        setOpenIdemKey(generatePosIdempotencyKey('shift-open'))
      }
      if (err instanceof ApiError && (err.code === 'SHIFT_ALREADY_OPEN' || err.code === 'TILL_HAS_OPEN_SHIFT')) {
        setOpenIdemKey(generatePosIdempotencyKey('shift-open'))
        setOpenError(
          err.details?.heldBy !== 'you'
            ? 'Someone else already has an open shift on this till. Choose another till, or ask them to close their shift.'
            : 'You already have an open shift. Close it before opening a new one.',
        )
        return
      }
      setOpenError(extractErrorMessage(err, 'Unable to open shift.'))
    } finally {
      setOpenBusy(false)
    }
  }

  const openShiftDetail = async (shiftId: string) => {
    setDetailError(null)
    setCountedCash('')
    setClosingNote('')
    setReconCash('')
    setReconReason('')
    setReconEvidence('')
    setCloseIdemKey(generatePosIdempotencyKey('shift-close'))
    setReconIdemKey(generatePosIdempotencyKey('shift-recon'))
    try {
      const [detail, summary] = await Promise.all([
        getShift(token, businessId, shiftId),
        getShiftSummary(token, businessId, shiftId),
      ])
      setActiveShift(detail)
      setActiveSummary(summary)
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to load shift details.'))
    }
  }

  const handleCloseShiftSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!activeShift || detailBusy) return
    setDetailError(null)
    const countedMinor = toMinorUnits(countedCash, activeShift.currencyExponent)
    if (countedMinor === null || countedMinor < 0) {
      setDetailError('Enter a valid counted cash amount (0 or greater).')
      return
    }
    if (activeShift.cashier.userId !== currentUserId && !closingNote.trim()) {
      setDetailError(`Add a closing note explaining why you are closing ${activeShift.cashier.name}'s shift.`)
      return
    }
    setDetailBusy('close')
    try {
      const closed = await closeShift(
        token,
        businessId,
        activeShift.id,
        { countedCashMinor: countedMinor, closingNote: closingNote.trim() || null },
        closeIdemKey,
      )
      const summary = await getShiftSummary(token, businessId, closed.id)
      setActiveShift(closed)
      setActiveSummary(summary)
      setShifts((prev) => prev.map((s) => (s.id === closed.id ? closed : s)))
      setNotice(`Shift on ${closed.till.name} closed.`)
    } catch (err) {
      if (err instanceof ApiError && err.code === 'IDEMPOTENCY_CONFLICT') {
        setCloseIdemKey(generatePosIdempotencyKey('shift-close'))
      }
      setDetailError(extractErrorMessage(err, 'Unable to close shift.'))
    } finally {
      setDetailBusy(null)
    }
  }

  const handleReconcileSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!activeShift || !reconReason.trim() || detailBusy) return
    setDetailError(null)
    const countedMinor = toMinorUnits(reconCash, activeShift.currencyExponent)
    if (countedMinor === null || countedMinor < 0) {
      setDetailError('Enter a valid recounted cash amount (0 or greater).')
      return
    }
    const evidenceReferences = reconEvidence
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)

    setDetailBusy('reconcile')
    try {
      const updated = await reconcileShift(
        token,
        businessId,
        activeShift.id,
        {
          countedCashMinor: countedMinor,
          reason: reconReason.trim(),
          evidenceReferences,
        },
        reconIdemKey,
      )
      const summary = await getShiftSummary(token, businessId, updated.id)
      setActiveShift(updated)
      setActiveSummary(summary)
      setShifts((prev) => prev.map((s) => (s.id === updated.id ? updated : s)))
      setReconCash('')
      setReconReason('')
      setReconEvidence('')
      setReconIdemKey(generatePosIdempotencyKey('shift-recon'))
      setNotice('Shift reconciliation review recorded.')
    } catch (err) {
      if (err instanceof ApiError && err.code === 'IDEMPOTENCY_CONFLICT') {
        setReconIdemKey(generatePosIdempotencyKey('shift-recon'))
      }
      setDetailError(extractErrorMessage(err, 'Unable to record reconciliation.'))
    } finally {
      setDetailBusy(null)
    }
  }

  const handlePrintSlip = () => {
    if (!activeShift || !activeSummary) return
    const cur = activeShift.currency
    const exp = activeShift.currencyExponent
    printHtmlDocument(
      `Shift Summary — ${activeShift.till.name} (${activeShift.businessDate})`,
      `
      <div class="doc">
        <h1>Shift Closing Slip — ${escapeHtml(activeShift.till.name)}</h1>
        <p><strong>Branch:</strong> ${escapeHtml(activeShift.branch.name)} | <strong>Cashier:</strong> ${escapeHtml(activeShift.cashier.name)}</p>
        <p><strong>Business Date:</strong> ${escapeHtml(activeShift.businessDate)} | <strong>Status:</strong> ${escapeHtml(activeShift.status.toUpperCase())}</p>
        <table>
          <tbody>
            <tr><td>Opening Float</td><td class="right">${escapeHtml(formatMinorMoney(activeShift.openingFloatMinor, cur, exp))}</td></tr>
            <tr><td>Cash Sales (${activeShift.sales.count} total sales)</td><td class="right">${escapeHtml(formatMinorMoney(activeShift.sales.cashMinor, cur, exp))}</td></tr>
            <tr><td>Mobile Money Sales</td><td class="right">${escapeHtml(formatMinorMoney(activeShift.sales.mobileMoneyMinor, cur, exp))}</td></tr>
            <tr><td>Card Sales</td><td class="right">${escapeHtml(formatMinorMoney(activeShift.sales.cardMinor, cur, exp))}</td></tr>
            <tr><td>Cash Refunds (${activeShift.refunds.count} total refunds)</td><td class="right">-${escapeHtml(formatMinorMoney(activeShift.refunds.cashMinor, cur, exp))}</td></tr>
            <tr><td class="bold">Net Sales</td><td class="right bold">${escapeHtml(formatMinorMoney(activeSummary.netSalesMinor, cur, exp))}</td></tr>
            <tr><td class="bold">Expected Cash</td><td class="right bold">${escapeHtml(formatMinorMoney(activeShift.expectedCashMinor, cur, exp))}</td></tr>
            <tr><td>Counted Cash</td><td class="right">${activeShift.countedCashMinor !== null ? escapeHtml(formatMinorMoney(activeShift.countedCashMinor, cur, exp)) : '—'}</td></tr>
            <tr><td class="bold">Variance</td><td class="right bold">${activeShift.varianceMinor !== null ? escapeHtml(formatMinorMoney(activeShift.varianceMinor, cur, exp)) : '—'}</td></tr>
          </tbody>
        </table>
      </div>`,
    )
  }

  const isOwnShift = Boolean(activeShift && activeShift.cashier.userId === currentUserId)

  return (
    <div className="space-y-5 pb-10">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold text-ink tracking-tight">Shifts & Cash Drawer</h1>
          <p className="mt-0.5 text-sm text-ink-muted">
            Open and close cashier shifts, monitor live expected cash, and record manager reconciliations.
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
          {!restricted && (
            <button
              type="button"
              onClick={() => {
                setOpenError(null)
                setOpenIdemKey(generatePosIdempotencyKey('shift-open'))
                setOpenModal(true)
              }}
              className="inline-flex items-center gap-1.5 h-9.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary shadow-sm hover:opacity-95 cursor-pointer"
            >
              <PlusIcon className="h-4 w-4" />
              <span>Open Shift</span>
            </button>
          )}
        </div>
      </div>

      {notice && (
        <Alert variant="success" onDismiss={() => setNotice(null)}>
          {notice}
        </Alert>
      )}
      {restricted && (
        <Alert variant="warning">
          This business is read-only due to subscription status. Opening, closing, or reconciling shifts is disabled.
        </Alert>
      )}
      {error && <Alert variant="danger">{error}</Alert>}

      {/* Filters */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5 bg-surface border border-divider rounded-xl p-3.5">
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
            setStatusFilter(e.target.value as '' | LiveShiftStatus)
            setLoading(true)
          }}
          aria-label="Filter by status"
          className="h-9.5 rounded-lg border border-divider bg-app px-3 text-sm text-ink"
        >
          <option value="">All statuses</option>
          <option value="open">Open</option>
          <option value="closed">Closed</option>
        </select>

        <select
          value={balanceFilter}
          onChange={(e) => {
            setBalanceFilter(e.target.value as '' | LiveShiftBalanceFilter)
            setLoading(true)
          }}
          aria-label="Filter by cash balance"
          className="h-9.5 rounded-lg border border-divider bg-app px-3 text-sm text-ink"
        >
          <option value="">All cash balances</option>
          <option value="balanced">Balanced</option>
          <option value="variance">Has Variance</option>
        </select>

        <input
          type="date"
          value={dateFrom}
          onChange={(e) => {
            setDateFrom(e.target.value)
            setLoading(true)
          }}
          aria-label="Date from"
          className="h-9.5 rounded-lg border border-divider bg-app px-3 text-sm text-ink"
        />

        <input
          type="date"
          value={dateTo}
          onChange={(e) => {
            setDateTo(e.target.value)
            setLoading(true)
          }}
          aria-label="Date to"
          className="h-9.5 rounded-lg border border-divider bg-app px-3 text-sm text-ink"
        />
      </div>

      {/* Table */}
      <div className="overflow-hidden rounded-xl border border-divider bg-surface">
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-divider text-sm">
            <thead className="bg-app/70 text-left text-xs font-semibold uppercase tracking-wider text-ink-muted">
              <tr>
                <th className="px-4 py-3">Date & Till</th>
                <th className="px-4 py-3">Cashier</th>
                <th className="px-4 py-3 text-right">Float</th>
                <th className="px-4 py-3 text-right">Expected Cash</th>
                <th className="px-4 py-3 text-right">Variance</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider">
              {loading ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-ink-muted">
                    Loading shifts...
                  </td>
                </tr>
              ) : shifts.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-ink-muted">
                    No shifts found for these filters.
                  </td>
                </tr>
              ) : (
                shifts.map((sh) => (
                  <tr key={sh.id} className="hover:bg-app/40 transition-colors">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-ink">
                        {sh.till.name} · {sh.businessDate}
                      </div>
                      <div className="text-xs text-ink-muted">{sh.branch.name}</div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-ink">{sh.cashier.name}</div>
                      <div className="text-xs text-ink-muted">
                        Opened {formatDateTime(sh.openedAt)}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-ink-muted">
                      {formatMinorMoney(sh.openingFloatMinor, sh.currency, sh.currencyExponent)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums text-ink">
                      {formatMinorMoney(sh.expectedCashMinor, sh.currency, sh.currencyExponent)}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums font-semibold">
                      {sh.varianceMinor === null ? (
                        <span className="text-ink-muted">—</span>
                      ) : sh.varianceMinor === 0 ? (
                        <span className="text-emerald-700">Balanced</span>
                      ) : (
                        <span className="text-rose-700">
                          {formatMinorMoney(sh.varianceMinor, sh.currency, sh.currencyExponent)}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${
                          sh.status === 'open'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                            : 'bg-app text-ink-muted border border-divider'
                        }`}
                      >
                        {sh.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => void openShiftDetail(sh.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-divider bg-app px-2.5 py-1.5 text-xs font-medium text-ink hover:border-primary cursor-pointer"
                      >
                        <EyeIcon className="h-3.5 w-3.5" />
                        <span>{sh.status === 'open' ? 'Manage' : 'Summary'}</span>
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
              {loadingMore ? 'Loading more...' : 'Load more shifts'}
            </button>
          </div>
        )}
      </div>

      {/* Open Shift Modal */}
      {openModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Open shift"
        >
          <form
            onSubmit={handleOpenShiftSubmit}
            className="w-full max-w-md rounded-2xl border border-divider bg-surface p-5 shadow-xl space-y-4"
          >
            <div className="flex items-start justify-between">
              <div>
                <h3 className="text-base font-semibold text-ink">Open Cashier Shift</h3>
                <p className="text-xs text-ink-muted">
                  Select your branch, till, and starting cash drawer float.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setOpenModal(false)}
                className="rounded-lg p-1 text-ink-muted hover:bg-app cursor-pointer"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>

            {openError && <Alert variant="danger">{openError}</Alert>}
            {blockingShift && (
              <Alert variant="warning">
                <div className="space-y-2">
                  <p>
                    You already have an open shift on <strong>{blockingShift.till.name}</strong> at{' '}
                    {blockingShift.branch.name} (opened {formatDateTime(blockingShift.openedAt)}). You can only
                    have one open shift at a time, so close it before opening a new one.
                  </p>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setOpenModal(false)
                        void openShiftDetail(blockingShift.id)
                      }}
                      className="h-8 rounded-lg bg-primary px-3 text-xs font-semibold text-on-primary cursor-pointer"
                    >
                      Close that shift
                    </button>
                    <Link
                      to="/pos"
                      className="inline-flex h-8 items-center rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app"
                    >
                      Keep selling on POS
                    </Link>
                  </div>
                </div>
              </Alert>
            )}

            <div>
              <label className="block text-xs font-medium text-ink-muted mb-1">Branch *</label>
              <select
                required
                value={openBranchId}
                onChange={(e) => setOpenBranchId(e.target.value)}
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
              <label className="block text-xs font-medium text-ink-muted mb-1">Till *</label>
              {branchTills.length > 0 ? (
                <select
                  required
                  value={openTillId}
                  onChange={(e) => setOpenTillId(e.target.value)}
                  className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
                >
                  {branchTills.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} ({t.receiptPrefix})
                    </option>
                  ))}
                </select>
              ) : (
                <p className="rounded-lg border border-amber-200/80 bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  This branch has no till yet.{' '}
                  {canManageTills ? (
                    <Link to="/tills" className="font-semibold underline">
                      Set up a till
                    </Link>
                  ) : (
                    'Ask a manager to set one up.'
                  )}
                </p>
              )}
            </div>

            {tillHolderShift && (
              <Alert variant="warning">
                {tillHolderShift.till.name} is in use: <strong>{tillHolderShift.cashier.name}</strong> has had a
                shift open on it since {formatDateTime(tillHolderShift.openedAt)}. Choose another till, or ask
                them to close their shift.
                {canCloseOthersShifts && (
                  <div className="mt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setOpenModal(false)
                        void openShiftDetail(tillHolderShift.id)
                      }}
                      className="h-8 rounded-lg bg-primary px-3 text-xs font-semibold text-on-primary cursor-pointer"
                    >
                      Close their shift
                    </button>
                  </div>
                )}
              </Alert>
            )}

            <div>
              <label className="block text-xs font-medium text-ink-muted mb-1">
                Opening Float ({currency}) *
              </label>
              <input
                type="number"
                min={0}
                step={currencyExponent === 0 ? 1 : 0.01}
                required
                value={openingFloat}
                onChange={(e) => setOpeningFloat(e.target.value)}
                className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm tabular-nums text-ink"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setOpenModal(false)}
                className="h-9 rounded-lg border border-divider bg-app px-3.5 text-xs font-medium text-ink cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={openBusy || Boolean(blockingShift) || Boolean(tillHolderShift) || !openTillId}
                className="h-9 rounded-lg bg-primary px-4 text-xs font-semibold text-on-primary disabled:opacity-50 cursor-pointer"
              >
                {openBusy ? 'Opening...' : 'Open Shift'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Shift Detail / Close / Reconcile Modal */}
      {activeShift && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Shift details"
        >
          <div className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-2xl border border-divider bg-surface shadow-xl overflow-hidden">
            <div className="flex items-start justify-between gap-2 border-b border-divider px-5 py-4">
              <div>
                <h2 className="text-base font-semibold text-ink">
                  {activeShift.till.name} — {activeShift.businessDate}
                </h2>
                <p className="text-xs text-ink-muted">
                  {activeShift.branch.name} · Cashier: {activeShift.cashier.name} · Status:{' '}
                  <span className="capitalize font-medium">{activeShift.status}</span>
                </p>
              </div>
              <div className="flex items-center gap-1.5">
                {activeSummary && (
                  <button
                    type="button"
                    onClick={handlePrintSlip}
                    className="inline-flex items-center gap-1 rounded-lg border border-divider bg-app px-2.5 py-1.5 text-xs font-medium text-ink hover:border-primary cursor-pointer"
                  >
                    <PrinterIcon className="h-3.5 w-3.5" />
                    <span>Print Slip</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setActiveShift(null)
                    setActiveSummary(null)
                  }}
                  className="rounded-lg p-1 text-ink-muted hover:bg-app cursor-pointer"
                >
                  <XIcon className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="overflow-y-auto p-5 space-y-4 text-sm">
              {detailError && <Alert variant="danger">{detailError}</Alert>}

              {/* Financial Summary */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
                <div className="rounded-lg bg-app p-3">
                  <div className="text-ink-muted">Opening Float</div>
                  <div className="mt-0.5 text-sm font-bold tabular-nums text-ink">
                    {formatMinorMoney(
                      activeShift.openingFloatMinor,
                      activeShift.currency,
                      activeShift.currencyExponent,
                    )}
                  </div>
                </div>
                <div className="rounded-lg bg-app p-3">
                  <div className="text-ink-muted">Net Sales</div>
                  <div className="mt-0.5 text-sm font-bold tabular-nums text-ink">
                    {activeSummary
                      ? formatMinorMoney(
                          activeSummary.netSalesMinor,
                          activeShift.currency,
                          activeShift.currencyExponent,
                        )
                      : '—'}
                  </div>
                </div>
                <div className="rounded-lg bg-app p-3">
                  <div className="text-ink-muted">Expected Cash</div>
                  <div className="mt-0.5 text-sm font-bold tabular-nums text-ink">
                    {formatMinorMoney(
                      activeShift.expectedCashMinor,
                      activeShift.currency,
                      activeShift.currencyExponent,
                    )}
                  </div>
                </div>
                <div className="rounded-lg bg-app p-3">
                  <div className="text-ink-muted">Counted / Variance</div>
                  <div className="mt-0.5 text-sm font-bold tabular-nums text-ink">
                    {activeShift.countedCashMinor !== null
                      ? formatMinorMoney(
                          activeShift.countedCashMinor,
                          activeShift.currency,
                          activeShift.currencyExponent,
                        )
                      : 'Open'}
                  </div>
                  {activeShift.varianceMinor !== null && (
                    <div
                      className={`text-[11px] font-semibold ${
                        activeShift.varianceMinor === 0 ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      Var:{' '}
                      {formatMinorMoney(
                        activeShift.varianceMinor,
                        activeShift.currency,
                        activeShift.currencyExponent,
                      )}
                    </div>
                  )}
                </div>
              </div>

              {/* Payment Breakdown */}
              <div className="rounded-lg border border-divider p-3.5 text-xs grid grid-cols-3 gap-2">
                <div>
                  <div className="text-ink-muted">Cash ({activeShift.sales.count} sales)</div>
                  <div className="font-semibold text-ink">
                    {formatMinorMoney(
                      activeShift.sales.cashMinor,
                      activeShift.currency,
                      activeShift.currencyExponent,
                    )}
                  </div>
                </div>
                <div>
                  <div className="text-ink-muted">Mobile Money</div>
                  <div className="font-semibold text-ink">
                    {formatMinorMoney(
                      activeShift.sales.mobileMoneyMinor,
                      activeShift.currency,
                      activeShift.currencyExponent,
                    )}
                  </div>
                </div>
                <div>
                  <div className="text-ink-muted">Card</div>
                  <div className="font-semibold text-ink">
                    {formatMinorMoney(
                      activeShift.sales.cardMinor,
                      activeShift.currency,
                      activeShift.currencyExponent,
                    )}
                  </div>
                </div>
              </div>

              {/* Close Shift Form (owner of open shift) */}
              {activeShift.status === 'open' && (isOwnShift || canCloseOthersShifts) && !restricted && (
                <form
                  onSubmit={handleCloseShiftSubmit}
                  className="rounded-xl border border-primary/40 bg-app/30 p-4 space-y-3"
                >
                  <div className="text-xs font-semibold uppercase tracking-wider text-ink">
                    {isOwnShift ? 'Close My Shift' : `Close ${activeShift.cashier.name}'s Shift`}
                  </div>
                  {!isOwnShift && (
                    <p className="text-xs text-ink-muted">
                      Count the cash in this till's drawer. A closing note is required, and any unpaid basket
                      {` ${activeShift.cashier.name}`} left will be cleared.
                    </p>
                  )}
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-ink-muted mb-1">
                        Counted Cash ({activeShift.currency}) *
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={activeShift.currencyExponent === 0 ? 1 : 0.01}
                        required
                        value={countedCash}
                        onChange={(e) => setCountedCash(e.target.value)}
                        className="h-9.5 w-full rounded-lg border border-divider bg-surface px-3 text-sm tabular-nums text-ink"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-ink-muted mb-1">
                        {isOwnShift ? 'Closing Note (required if variance)' : 'Closing Note *'}
                      </label>
                      <input
                        type="text"
                        maxLength={500}
                        required={!isOwnShift}
                        value={closingNote}
                        onChange={(e) => setClosingNote(e.target.value)}
                        placeholder="Explain any difference..."
                        className="h-9.5 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={Boolean(detailBusy)}
                      className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-primary px-4 text-xs font-semibold text-on-primary disabled:opacity-50 cursor-pointer"
                    >
                      <CheckCircleIcon className="h-3.5 w-3.5" />
                      <span>{detailBusy === 'close' ? 'Closing...' : 'Close Shift'}</span>
                    </button>
                  </div>
                </form>
              )}

              {/* Manager Reconciliation Form (closed shift, not self) */}
              {activeShift.status === 'closed' && canReconcile && !isOwnShift && (
                <form
                  onSubmit={handleReconcileSubmit}
                  className="rounded-xl border border-divider p-4 space-y-3"
                >
                  <div className="text-xs font-semibold uppercase tracking-wider text-ink">
                    Record Manager Reconciliation
                  </div>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="block text-xs font-medium text-ink-muted mb-1">
                        Recounted Cash ({activeShift.currency}) *
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={activeShift.currencyExponent === 0 ? 1 : 0.01}
                        required
                        value={reconCash}
                        onChange={(e) => setReconCash(e.target.value)}
                        className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm tabular-nums text-ink"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-ink-muted mb-1">
                        Evidence Refs (comma-separated, optional)
                      </label>
                      <input
                        type="text"
                        value={reconEvidence}
                        onChange={(e) => setReconEvidence(e.target.value)}
                        placeholder="e.g. SLIP-01, CCTV-14"
                        className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
                      />
                    </div>
                    <div className="sm:col-span-2">
                      <label className="block text-xs font-medium text-ink-muted mb-1">
                        Reason *
                      </label>
                      <input
                        type="text"
                        required
                        maxLength={500}
                        value={reconReason}
                        onChange={(e) => setReconReason(e.target.value)}
                        placeholder="e.g. Found GHS 5 note under tray"
                        className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
                      />
                    </div>
                  </div>
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={Boolean(detailBusy)}
                      className="h-9 rounded-lg bg-primary px-4 text-xs font-semibold text-on-primary disabled:opacity-50 cursor-pointer"
                    >
                      {detailBusy === 'reconcile' ? 'Recording...' : 'Record Reconciliation'}
                    </button>
                  </div>
                </form>
              )}

              {/* Past Reconciliations */}
              {activeShift.reconciliations && activeShift.reconciliations.length > 0 && (
                <div className="space-y-2">
                  <div className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                    Reconciliation History
                  </div>
                  <div className="divide-y divide-divider rounded-lg border border-divider px-3">
                    {activeShift.reconciliations.map((rec) => (
                      <div key={rec.id} className="py-2 text-xs space-y-0.5">
                        <div className="flex justify-between">
                          <span className="font-semibold text-ink">
                            Recounted:{' '}
                            {formatMinorMoney(
                              rec.countedCashMinor,
                              activeShift.currency,
                              activeShift.currencyExponent,
                            )}{' '}
                            (Var:{' '}
                            {formatMinorMoney(
                              rec.varianceMinor,
                              activeShift.currency,
                              activeShift.currencyExponent,
                            )}
                            )
                          </span>
                          <span className="text-ink-muted">{formatDateTime(rec.createdAt)}</span>
                        </div>
                        <div className="text-ink-muted">
                          {rec.reason}
                          {rec.reviewedBy ? ` — by ${rec.reviewedBy.name}` : ''}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
