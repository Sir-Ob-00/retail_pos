import { useContext, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router'
import { AuthContext } from '../../auth/context/authContextDef'
import { LiveTransferDetailView } from '../components/LiveTransferDetailView'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import type { TransferStatus } from '../../../app/context/workspaceDataDef'
import { Alert } from '../../../shared/ui/Alert'
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckCircleIcon,
  EyeIcon,
  StoreIcon,
} from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { can } from '../../auth/lib/permissions'

function formatTimestamp(raw: string): string {
  const parsed = Date.parse(raw)
  if (!Number.isFinite(parsed)) return raw
  return new Date(parsed).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function statusPill(status: TransferStatus) {
  if (status === 'Received') return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
  if (status === 'Dispatched') return 'bg-indigo-50 text-indigo-800 border border-indigo-200/80'
  if (status === 'Shortfall') return 'bg-rose-50 text-rose-700 border border-rose-200/80'
  return 'bg-slate-100 text-slate-700 border border-slate-200'
}

export function TransferDetailPage() {
  const auth = useContext(AuthContext)
  const token = auth?.session?.token
  const businessId = auth?.session?.activeBusiness?.businessId
  if (token && businessId && businessId !== 'unassigned') {
    return <LiveTransferDetailView />
  }
  return <LegacyTransferDetailPage />
}

function LegacyTransferDetailPage() {
  const { id } = useParams<{ id: string }>()
  const decodedId = id ? decodeURIComponent(id) : undefined
  const { session } = useAuth()
  const {
    transfers = [],
    catalogue = [],
    movements = [],
    dispatchTransfer,
    receiveTransfer,
    resolveShortfall,
  } = useWorkspaceData()

  const canApprove = can(session?.activeBusiness.role, 'transfer.writeoff')
  const transfer = decodedId ? transfers.find((t) => t.id === decodedId) : undefined

  const [acceptedQty, setAcceptedQty] = useState('')
  const [resolutionAction, setResolutionAction] = useState<'additional' | 'return' | 'writeoff'>('additional')
  const [resolutionQty, setResolutionQty] = useState('')
  const [resolutionReason, setResolutionReason] = useState('')
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'info' | 'warning'
    message: string
  } | null>(null)

  const linkedProduct = useMemo(() => {
    if (!transfer) return undefined
    return catalogue.find(
      (p) => (transfer.productId && p.id === transfer.productId) || p.sku === transfer.sku,
    )
  }, [transfer, catalogue])

  const relatedMovements = useMemo(() => {
    if (!transfer) return []
    return movements.filter((m) => m.ref.startsWith(transfer.id))
  }, [transfer, movements])

  if (!transfer) {
    return (
      <div className="space-y-4 pb-10">
        <Alert variant="warning">Transfer record was not found.</Alert>
        <Link
          to="/inventory/transfers"
          className="inline-flex items-center gap-1.5 h-9.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover transition"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          <span>Back to Stock Transfers</span>
        </Link>
      </div>
    )
  }

  const received = transfer.receivedQty ?? 0
  const returned = transfer.returnedQty ?? 0
  const writtenOff = transfer.writtenOffQty ?? 0
  const unresolvedCount =
    transfer.status === 'Draft'
      ? 0
      : Math.max(0, transfer.dispatchedQty - received - returned - writtenOff)
  const unitLabel = linkedProduct?.unit || 'Each'

  const effectiveAccepted = acceptedQty === '' ? String(transfer.dispatchedQty) : acceptedQty
  const effectiveResolutionAction =
    !transfer.productId && resolutionAction !== 'writeoff' ? 'writeoff' : resolutionAction
  const effectiveResolutionQty = resolutionQty === '' ? String(unresolvedCount) : resolutionQty

  const stages = [
    { key: 'Draft', label: '1. Draft', reached: true },
    {
      key: 'Dispatched',
      label: '2. Dispatched',
      reached: transfer.status !== 'Draft',
    },
    {
      key: transfer.status === 'Shortfall' ? 'Shortfall' : 'Received',
      label: transfer.status === 'Shortfall' ? '3. Shortfall Open' : '3. Received',
      reached: transfer.status === 'Received' || transfer.status === 'Shortfall',
    },
  ]

  const handleDispatch = () => {
    try {
      dispatchTransfer(transfer.id)
      setFeedback({
        variant: 'info',
        message: `${transfer.id} dispatched (${transfer.dispatchedQty} ${unitLabel} in transit to ${transfer.toBranch}).`,
      })
    } catch (cause) {
      setFeedback({
        variant: 'warning',
        message: cause instanceof Error ? cause.message : 'Unable to dispatch transfer.',
      })
    }
  }

  const handleReceive = (e: React.FormEvent) => {
    e.preventDefault()
    const qtyNum = Number(effectiveAccepted)
    if (!Number.isSafeInteger(qtyNum) || qtyNum < 0 || qtyNum > transfer.dispatchedQty) {
      setFeedback({
        variant: 'warning',
        message: `Enter a whole quantity between 0 and ${transfer.dispatchedQty}.`,
      })
      return
    }
    try {
      const result = receiveTransfer(transfer.id, qtyNum)
      setAcceptedQty('')
      setFeedback({
        variant: result.isShortfall ? 'info' : 'success',
        message: result.isShortfall
          ? `${transfer.id} received with a shortfall of ${result.shortfall} ${unitLabel}.`
          : `${transfer.id} received in full.`,
      })
    } catch (cause) {
      setFeedback({
        variant: 'warning',
        message: cause instanceof Error ? cause.message : 'Unable to receive transfer.',
      })
    }
  }

  const handleResolve = (e: React.FormEvent) => {
    e.preventDefault()
    const qtyNum = Number(effectiveResolutionQty)
    try {
      resolveShortfall(transfer.id, effectiveResolutionAction, qtyNum, resolutionReason)
      setResolutionQty('')
      setResolutionReason('')
      setFeedback({
        variant: 'success',
        message: `Recorded ${qtyNum} ${unitLabel} as ${
          effectiveResolutionAction === 'additional'
            ? 'additional receipt'
            : effectiveResolutionAction === 'return'
              ? 'returned to source'
              : 'written off'
        }.`,
      })
    } catch (cause) {
      setFeedback({
        variant: 'warning',
        message: cause instanceof Error ? cause.message : 'Unable to resolve shortfall.',
      })
    }
  }

  return (
    <div className="space-y-5 pb-10">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to="/inventory/transfers"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition shadow-2xs"
            aria-label="Back to stock transfers"
          >
            <ArrowLeftIcon className="h-4 w-4" />
          </Link>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-heading text-lg sm:text-xl font-bold text-ink truncate">
                {transfer.productName}
              </h1>
              <span
                className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusPill(
                  transfer.status,
                )}`}
              >
                {transfer.status}
              </span>
            </div>
            <p className="text-xs text-ink-muted mt-0.5 font-mono truncate">
              {transfer.id} · {transfer.fromBranch} → {transfer.toBranch}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {linkedProduct && (
            <Link
              to={`/catalogue/${linkedProduct.id}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-divider bg-surface px-3 text-xs sm:text-sm font-medium text-ink hover:border-primary/40 hover:text-primary transition"
            >
              <EyeIcon className="h-3.5 w-3.5 text-ink-muted" />
              <span>View Product</span>
            </Link>
          )}
          {transfer.status === 'Draft' && (
            <button
              type="button"
              onClick={handleDispatch}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer"
            >
              <ArrowRightIcon className="h-3.5 w-3.5" />
              <span>Dispatch Transfer</span>
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <Alert variant={feedback.variant} onDismiss={() => setFeedback(null)} className="text-sm">
          {feedback.message}
        </Alert>
      )}

      {/* Visual Status Stages */}
      <div className="rounded-xl border border-divider bg-surface px-4 py-3 flex flex-wrap items-center justify-between gap-2">
        <ol className="flex flex-wrap items-center gap-2 text-xs font-semibold">
          {stages.map((stage) => {
            const isCurrent = stage.key === transfer.status
            return (
              <li
                key={stage.key}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 ${
                  isCurrent
                    ? transfer.status === 'Shortfall'
                      ? 'bg-rose-600 text-white'
                      : transfer.status === 'Received'
                        ? 'bg-emerald-600 text-white'
                        : 'bg-primary text-on-primary'
                    : stage.reached
                      ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                      : 'bg-app text-ink-muted border border-divider'
                }`}
              >
                <span>{stage.label}</span>
              </li>
            )
          })}
        </ol>
        <span className="text-xs text-ink-muted">
          Updated {formatTimestamp(transfer.updatedAt)} · By {transfer.actor}
        </span>
      </div>

      {/* 4 Compact Uniform White KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5">
          <p className="text-xs sm:text-sm font-bold text-black">Dispatched</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-ink tabular-nums">
            {transfer.dispatchedQty} {unitLabel}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted truncate">From {transfer.fromBranch}</p>
        </div>

        <div className="rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5">
          <p className="text-xs sm:text-sm font-bold text-black">Received</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-emerald-700 tabular-nums">
            {transfer.receivedQty !== null ? `${received} ${unitLabel}` : 'Pending'}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted truncate">At {transfer.toBranch}</p>
        </div>

        <div className="rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5">
          <p className="text-xs sm:text-sm font-bold text-black">Returned / Written Off</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-indigo-700 tabular-nums">
            {returned + writtenOff} {unitLabel}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted tabular-nums">
            {returned} returned · {writtenOff} written off
          </p>
        </div>

        <div className="rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5">
          <p className="text-xs sm:text-sm font-bold text-black">Unresolved</p>
          <p
            className={`mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight tabular-nums ${
              unresolvedCount > 0 ? 'text-rose-700' : 'text-emerald-700'
            }`}
          >
            {unresolvedCount} {unitLabel}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">
            {unresolvedCount > 0 ? 'Open shortfall balance' : 'No open discrepancy'}
          </p>
        </div>
      </div>

      {/* Main 12-Column Detail Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left Column: Transfer Overview */}
        <section className="lg:col-span-4 overflow-hidden rounded-xl border border-divider bg-surface shadow-2xs">
          <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
            <h2 className="text-sm font-bold text-ink">Transfer Overview</h2>
          </div>
          <div className="p-5 space-y-4">
            <div className="overflow-hidden rounded-xl border border-divider bg-app aspect-[4/3]">
              <img
                src={transfer.image}
                alt={transfer.productName}
                className="h-full w-full object-cover"
              />
            </div>

            <dl className="divide-y divide-divider/60 text-xs">
              <div className="flex items-center justify-between gap-2 py-2.5">
                <dt className="text-ink-muted">Transfer ID</dt>
                <dd className="font-mono font-semibold text-ink">{transfer.id}</dd>
              </div>
              <div className="flex items-center justify-between gap-2 py-2.5">
                <dt className="text-ink-muted">SKU</dt>
                <dd className="font-mono font-semibold text-ink">{transfer.sku}</dd>
              </div>
              <div className="flex items-center justify-between gap-2 py-2.5">
                <dt className="text-ink-muted">Source Shop</dt>
                <dd className="inline-flex items-center gap-1 font-semibold text-ink">
                  <StoreIcon className="h-3.5 w-3.5 text-ink-muted" />
                  <span>{transfer.fromBranch}</span>
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2 py-2.5">
                <dt className="text-ink-muted">Destination Shop</dt>
                <dd className="inline-flex items-center gap-1 font-semibold text-ink">
                  <StoreIcon className="h-3.5 w-3.5 text-ink-muted" />
                  <span>{transfer.toBranch}</span>
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2 py-2.5">
                <dt className="text-ink-muted">Handled By</dt>
                <dd className="font-semibold text-ink">{transfer.actor}</dd>
              </div>
              <div className="flex items-center justify-between gap-2 py-2.5">
                <dt className="text-ink-muted">Last Updated</dt>
                <dd className="font-semibold text-ink tabular-nums">
                  {formatTimestamp(transfer.updatedAt)}
                </dd>
              </div>
            </dl>
          </div>
        </section>

        {/* Right Column: Active Action Panel + Resolutions + Movements */}
        <div className="lg:col-span-8 space-y-4">
          {/* Receive Form when Dispatched */}
          {transfer.status === 'Dispatched' && (
            <section className="overflow-hidden rounded-xl border border-emerald-200 bg-surface shadow-2xs">
              <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
                <h2 className="text-sm font-bold text-ink">Confirm Receipt at {transfer.toBranch}</h2>
                <p className="text-xs text-ink-muted">
                  Enter the quantity physically received. Any difference opens a shortfall for follow-up.
                </p>
              </div>
              <form onSubmit={handleReceive} className="p-5 flex flex-wrap items-end gap-3">
                <div className="w-full sm:w-56">
                  <label htmlFor="detail-accept-qty" className="block text-xs font-semibold text-ink mb-1.5">
                    Accepted Quantity (max {transfer.dispatchedQty})
                  </label>
                  <input
                    id="detail-accept-qty"
                    type="number"
                    min="0"
                    max={transfer.dispatchedQty}
                    step="1"
                    required
                    value={effectiveAccepted}
                    onChange={(e) => setAcceptedQty(e.target.value)}
                    className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm font-bold text-ink tabular-nums focus:border-primary focus:outline-none"
                  />
                </div>
                <button
                  type="submit"
                  className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700 transition cursor-pointer"
                >
                  <CheckCircleIcon className="h-4 w-4" />
                  <span>Confirm Receipt</span>
                </button>
              </form>
            </section>
          )}

          {/* Resolve Shortfall Form when Shortfall Open */}
          {transfer.status === 'Shortfall' && (transfer.productId || canApprove) && (
            <section className="overflow-hidden rounded-xl border border-rose-200 bg-surface shadow-2xs">
              <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
                <h2 className="text-sm font-bold text-ink">Resolve Open Shortfall ({unresolvedCount} {unitLabel})</h2>
                <p className="text-xs text-ink-muted">
                  Record late arrivals, units returned to source, or transit write-offs.
                </p>
              </div>
              <form onSubmit={handleResolve} className="p-5 space-y-4">
                {!transfer.productId && (
                  <Alert variant="info" className="text-xs">
                    Historical sample without a stock-ledger link. Only write-off is available on this record.
                  </Alert>
                )}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                  <div className="sm:col-span-2">
                    <label htmlFor="detail-res-action" className="block text-xs font-semibold text-ink mb-1.5">
                      Resolution Type
                    </label>
                    <select
                      id="detail-res-action"
                      value={effectiveResolutionAction}
                      onChange={(e) => setResolutionAction(e.target.value as typeof resolutionAction)}
                      className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
                    >
                      <option value="additional" disabled={!transfer.productId}>
                        Additional receipt at destination
                      </option>
                      {canApprove && (
                        <option value="return" disabled={!transfer.productId}>
                          Return missing units to source
                        </option>
                      )}
                      {canApprove && <option value="writeoff">Write off missing units</option>}
                    </select>
                  </div>
                  <div>
                    <label htmlFor="detail-res-qty" className="block text-xs font-semibold text-ink mb-1.5">
                      Quantity (1–{unresolvedCount})
                    </label>
                    <input
                      id="detail-res-qty"
                      type="number"
                      min="1"
                      max={unresolvedCount}
                      step="1"
                      required
                      value={effectiveResolutionQty}
                      onChange={(e) => setResolutionQty(e.target.value)}
                      className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm font-bold text-ink tabular-nums focus:border-primary focus:outline-none"
                    />
                  </div>
                </div>
                <div>
                  <label htmlFor="detail-res-reason" className="block text-xs font-semibold text-ink mb-1.5">
                    Reason / Evidence
                  </label>
                  <textarea
                    id="detail-res-reason"
                    rows={2}
                    required
                    placeholder="Explain what happened to the missing units..."
                    value={resolutionReason}
                    onChange={(e) => setResolutionReason(e.target.value)}
                    className="w-full rounded-lg border border-divider bg-surface px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none resize-none"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="inline-flex h-9.5 items-center gap-1.5 rounded-lg bg-rose-600 px-4 text-xs sm:text-sm font-semibold text-white hover:bg-rose-700 transition cursor-pointer"
                  >
                    <CheckCircleIcon className="h-4 w-4" />
                    <span>Record Resolution</span>
                  </button>
                </div>
              </form>
            </section>
          )}

          {/* Resolution Audit Log */}
          <section className="overflow-hidden rounded-xl border border-divider bg-surface shadow-2xs">
            <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <h2 className="text-sm font-bold text-ink">Shortfall Resolutions</h2>
            </div>
            <div className="p-5">
              {!transfer.resolutions || transfer.resolutions.length === 0 ? (
                <p className="text-xs text-ink-muted">No shortfall resolutions recorded for this transfer.</p>
              ) : (
                <div className="rounded-xl border border-divider divide-y divide-divider/60">
                  {transfer.resolutions.map((res, idx) => (
                    <div
                      key={`${res.at}-${idx}`}
                      className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-ink">
                          {res.action === 'additional'
                            ? 'Additional receipt'
                            : res.action === 'return'
                              ? 'Returned to source'
                              : 'Written off'}{' '}
                          · {res.reason}
                        </p>
                        <p className="text-[11px] text-ink-muted">
                          {res.actor} · {formatTimestamp(res.at)}
                        </p>
                      </div>
                      <span className="rounded-full bg-app border border-divider px-2.5 py-0.5 text-xs font-bold text-ink tabular-nums shrink-0">
                        {res.quantity} {unitLabel}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          {/* Linked Stock Movements */}
          <section className="overflow-hidden rounded-xl border border-divider bg-surface shadow-2xs">
            <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <h2 className="text-sm font-bold text-ink">Ledger Movements</h2>
            </div>
            <div className="p-5">
              {relatedMovements.length === 0 ? (
                <p className="text-xs text-ink-muted">
                  Stock movements appear here once this transfer is dispatched and received.
                </p>
              ) : (
                <div className="rounded-xl border border-divider divide-y divide-divider/60">
                  {relatedMovements.map((m) => (
                    <div
                      key={m.ref}
                      className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-ink truncate">
                          {m.branchName} · <span className="font-mono font-normal text-ink-muted">{m.ref}</span>
                        </p>
                        <p className="text-[11px] text-ink-muted truncate">
                          {m.actor} · {formatTimestamp(m.time)}
                          {m.note ? ` · ${m.note}` : ''}
                        </p>
                      </div>
                      <div className="text-right shrink-0 tabular-nums">
                        <p className={`font-bold ${m.qtyChange > 0 ? 'text-emerald-700' : 'text-rose-700'}`}>
                          {m.qtyChange > 0 ? `+${m.qtyChange}` : m.qtyChange} {unitLabel}
                        </p>
                        <p className="text-[11px] text-ink-muted">Bal: {m.balanceAfter}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      </div>
    </div>
  )
}

export default TransferDetailPage
