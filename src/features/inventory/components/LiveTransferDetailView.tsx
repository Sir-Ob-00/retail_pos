import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { useAuth } from '../../auth/context/useAuth'
import {
  listInventoryBalances,
  type LiveStockBalance,
} from '../api/inventoryApi'
import {
  cancelTransfer,
  dispatchTransfer,
  generateTransferIdempotencyKey,
  getTransfer,
  receiveTransferDelivery,
  resolveTransferShortfall,
  updateTransfer,
  type LiveShortfallResolution,
  type LiveTransfer,
  type LiveTransferStatus,
} from '../api/transfersApi'
import { ApiError, extractErrorMessage } from '../../../shared/api/httpClient'
import { Alert } from '../../../shared/ui/Alert'
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckCircleIcon,
  PlusIcon,
  TrashIcon,
  XIcon,
} from '../../../shared/ui/icons'

interface EditLine {
  uid: string
  productId: string
  quantity: string
}

function statusTone(status: LiveTransferStatus): string {
  switch (status) {
    case 'received':
      return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
    case 'dispatched':
      return 'bg-indigo-50 text-indigo-800 border border-indigo-200/80'
    case 'shortfall':
      return 'bg-rose-50 text-rose-800 border border-rose-200/80'
    case 'cancelled':
      return 'bg-app text-ink-muted border border-divider'
    default:
      return 'bg-amber-50 text-amber-900 border border-amber-200/80'
  }
}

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

function nowLocalDateTimeInput(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function LiveTransferDetailView() {
  const { id } = useParams<{ id: string }>()
  const transferId = id ? decodeURIComponent(id) : ''
  const location = useLocation()
  const navNotice = (location.state as { notice?: string } | null)?.notice || null
  const { session } = useAuth()

  const token = session?.token || ''
  const businessId = session?.activeBusiness.businessId || ''
  const restricted = Boolean(session?.subscription?.restricted)

  const [transfer, setTransfer] = useState<LiveTransfer | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(navNotice)
  const [refreshTick, setRefreshTick] = useState(0)
  const [busy, setBusy] = useState<string | null>(null)

  // Stable idempotency keys per operation
  const [dispatchKey, setDispatchKey] = useState(() => generateTransferIdempotencyKey('trf-disp'))
  const [receiveKey, setReceiveKey] = useState(() => generateTransferIdempotencyKey('trf-recv'))
  const [resolveKey, setResolveKey] = useState(() => generateTransferIdempotencyKey('trf-rslv'))

  // Edit draft state
  const [editing, setEditing] = useState(false)
  const [editRef, setEditRef] = useState('')
  const [editLines, setEditLines] = useState<EditLine[]>([])
  const [sourceBalances, setSourceBalances] = useState<LiveStockBalance[]>([])

  // Receive delivery state
  const [receiveOpen, setReceiveOpen] = useState(false)
  const [receivedAt, setReceivedAt] = useState(nowLocalDateTimeInput)
  const [receiveRef, setReceiveRef] = useState('')
  const [acceptedMap, setAcceptedMap] = useState<Record<string, string>>({})

  // Resolve shortfall state
  const [shortfallOpen, setShortfallOpen] = useState(false)
  const [resolution, setResolution] = useState<LiveShortfallResolution>('additional_receipt')
  const [shortfallReason, setShortfallReason] = useState('')
  const [shortfallRef, setShortfallRef] = useState('')
  const [shortfallQtyMap, setShortfallQtyMap] = useState<Record<string, string>>({})

  // Cancel modal
  const [cancelOpen, setCancelOpen] = useState(false)
  const [cancelReason, setCancelReason] = useState('')

  useEffect(() => {
    if (!token || !businessId || !transferId) return
    const controller = new AbortController()
    void (async () => {
      try {
        const res = await getTransfer(token, businessId, transferId, controller.signal)
        if (controller.signal.aborted) return
        setTransfer(res)
        setError(null)
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(extractErrorMessage(err, 'Unable to load transfer details.'))
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    })()
    return () => controller.abort()
  }, [token, businessId, transferId, refreshTick])

  const handleApiError = (err: unknown, fallback: string, keyKind?: 'dispatch' | 'receive' | 'resolve') => {
    if (err instanceof ApiError && err.status === 412) {
      setError('This transfer changed elsewhere. Reloading latest version...')
      setLoading(true)
      setRefreshTick((n) => n + 1)
      return
    }
    if (err instanceof ApiError && err.code === 'IDEMPOTENCY_CONFLICT') {
      if (keyKind === 'dispatch') setDispatchKey(generateTransferIdempotencyKey('trf-disp'))
      if (keyKind === 'receive') setReceiveKey(generateTransferIdempotencyKey('trf-recv'))
      if (keyKind === 'resolve') setResolveKey(generateTransferIdempotencyKey('trf-rslv'))
      setError('Idempotency key conflict. Please try that action again.')
      return
    }
    if (err instanceof ApiError && err.code === 'INSUFFICIENT_STOCK' && err.details && typeof err.details === 'object') {
      const details = err.details as Record<string, unknown>
      if (Array.isArray(details.lines)) {
        const summary = details.lines
          .map((l) => {
            const rec = l as Record<string, unknown>
            return `${String(rec.productId)}: requested ${String(rec.requested)}, available ${String(rec.available)}`
          })
          .join('; ')
        setError(`Insufficient stock at source branch: ${summary}`)
        return
      }
    }
    setError(extractErrorMessage(err, fallback))
  }

  const openEditMode = async () => {
    if (!transfer) return
    setEditRef(transfer.reference || '')
    setEditLines(
      (transfer.lines || []).map((ln) => ({
        uid: ln.id,
        productId: ln.productId,
        quantity: String(ln.quantity),
      })),
    )
    setEditing(true)
    if (sourceBalances.length === 0) {
      try {
        const res = await listInventoryBalances(token, businessId, {
          branchId: transfer.fromBranch.id,
          productStatus: 'active',
          limit: 100,
        })
        setSourceBalances(res.balances.filter((b) => b.product.trackStock))
      } catch {
        // Non-blocking
      }
    }
  }

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault()
    if (!transfer || busy) return
    setError(null)
    const built: Array<{ productId: string; quantity: number }> = []
    for (let i = 0; i < editLines.length; i += 1) {
      const qty = Number.parseInt(editLines[i].quantity, 10)
      if (!editLines[i].productId || !Number.isFinite(qty) || qty < 1) {
        setError(`Line ${i + 1}: Select a product and quantity ≥ 1.`)
        return
      }
      built.push({ productId: editLines[i].productId, quantity: qty })
    }
    setBusy('edit')
    try {
      const updated = await updateTransfer(token, businessId, transfer.id, transfer.version, {
        reference: editRef.trim() || null,
        lines: built,
      })
      setTransfer(updated)
      setEditing(false)
      setDispatchKey(generateTransferIdempotencyKey('trf-disp'))
      setNotice(`Draft ${updated.number} updated (v${updated.version}).`)
    } catch (err) {
      handleApiError(err, 'Unable to update draft transfer.')
    } finally {
      setBusy(null)
    }
  }

  const handleDispatch = async () => {
    if (!transfer || transfer.status !== 'draft' || busy) return
    setError(null)
    setBusy('dispatch')
    try {
      const updated = await dispatchTransfer(
        token,
        businessId,
        transfer.id,
        transfer.version,
        dispatchKey,
      )
      setTransfer(updated)
      setEditing(false)
      setReceiveKey(generateTransferIdempotencyKey('trf-recv'))
      setNotice(`${updated.number} dispatched from ${updated.fromBranch.name}.`)
    } catch (err) {
      handleApiError(err, 'Unable to dispatch transfer.', 'dispatch')
    } finally {
      setBusy(null)
    }
  }

  const openReceiveForm = () => {
    if (!transfer) return
    setReceivedAt(nowLocalDateTimeInput())
    setReceiveRef('')
    const map: Record<string, string> = {}
    for (const ln of transfer.lines || []) {
      map[ln.productId] = String(ln.outstandingQuantity)
    }
    setAcceptedMap(map)
    setReceiveKey(generateTransferIdempotencyKey('trf-recv'))
    setReceiveOpen(true)
  }

  const handleReceiveSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!transfer || busy) return
    setError(null)
    const parsedDate = new Date(receivedAt)
    if (!Number.isFinite(parsedDate.getTime())) {
      setError('Enter a valid received date/time.')
      return
    }
    const payloadLines: Array<{ productId: string; acceptedQuantity: number }> = []
    for (const ln of transfer.lines || []) {
      const qty = Number.parseInt(acceptedMap[ln.productId] ?? '0', 10)
      if (!Number.isFinite(qty) || qty < 0 || qty > ln.outstandingQuantity) {
        setError(
          `${ln.productName}: Accepted quantity must be between 0 and ${ln.outstandingQuantity}.`,
        )
        return
      }
      payloadLines.push({ productId: ln.productId, acceptedQuantity: qty })
    }
    setBusy('receive')
    try {
      const updated = await receiveTransferDelivery(
        token,
        businessId,
        transfer.id,
        transfer.version,
        receiveKey,
        {
          receivedAt: parsedDate.toISOString(),
          reference: receiveRef.trim() || null,
          lines: payloadLines,
        },
      )
      setTransfer(updated)
      setReceiveOpen(false)
      setResolveKey(generateTransferIdempotencyKey('trf-rslv'))
      setNotice(
        updated.status === 'received'
          ? `${updated.number} fully received at ${updated.toBranch.name}.`
          : `Delivery recorded. ${updated.number} is now in shortfall for remaining units.`,
      )
    } catch (err) {
      handleApiError(err, 'Unable to record delivery receipt.', 'receive')
    } finally {
      setBusy(null)
    }
  }

  const openShortfallForm = () => {
    if (!transfer) return
    setResolution('additional_receipt')
    setShortfallReason('')
    setShortfallRef('')
    const map: Record<string, string> = {}
    for (const ln of transfer.lines || []) {
      if (ln.outstandingQuantity > 0) {
        map[ln.productId] = String(ln.outstandingQuantity)
      }
    }
    setShortfallQtyMap(map)
    setResolveKey(generateTransferIdempotencyKey('trf-rslv'))
    setShortfallOpen(true)
  }

  const handleResolveSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!transfer || !shortfallReason.trim() || busy) return
    setError(null)
    const payloadLines: Array<{ productId: string; quantity: number }> = []
    for (const ln of transfer.lines || []) {
      if (ln.outstandingQuantity <= 0) continue
      const qty = Number.parseInt(shortfallQtyMap[ln.productId] ?? '0', 10)
      if (!Number.isFinite(qty) || qty < 0 || qty > ln.outstandingQuantity) {
        setError(`${ln.productName}: Quantity must be between 0 and ${ln.outstandingQuantity}.`)
        return
      }
      if (qty > 0) payloadLines.push({ productId: ln.productId, quantity: qty })
    }
    if (payloadLines.length === 0) {
      setError('Enter a quantity greater than 0 for at least one outstanding line.')
      return
    }
    setBusy('resolve')
    try {
      const updated = await resolveTransferShortfall(
        token,
        businessId,
        transfer.id,
        transfer.version,
        resolveKey,
        {
          resolution,
          reason: shortfallReason.trim(),
          reference: shortfallRef.trim() || null,
          lines: payloadLines,
        },
      )
      setTransfer(updated)
      setShortfallOpen(false)
      setResolveKey(generateTransferIdempotencyKey('trf-rslv'))
      setNotice(
        updated.status === 'received'
          ? `Shortfall settled — ${updated.number} is now complete.`
          : `Shortfall decision recorded (${resolution.replace(/_/g, ' ')}).`,
      )
    } catch (err) {
      handleApiError(err, 'Unable to resolve shortfall.', 'resolve')
    } finally {
      setBusy(null)
    }
  }

  const handleCancelSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!transfer || !cancelReason.trim() || busy) return
    setError(null)
    setBusy('cancel')
    try {
      const cancelled = await cancelTransfer(token, businessId, transfer.id, cancelReason.trim())
      setTransfer(cancelled)
      setCancelOpen(false)
      setCancelReason('')
      setEditing(false)
      setNotice(`Draft transfer ${cancelled.number} cancelled.`)
    } catch (err) {
      handleApiError(err, 'Unable to cancel draft transfer.')
    } finally {
      setBusy(null)
    }
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-divider bg-surface p-10 text-center text-sm text-ink-muted">
        Loading stock transfer...
      </div>
    )
  }

  if (!transfer) {
    return (
      <div className="space-y-4 pb-10">
        <Alert variant="danger">{error || 'Transfer not found.'}</Alert>
        <Link
          to="/inventory/transfers"
          className="inline-flex items-center gap-1.5 h-9.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          <span>Back to Transfers</span>
        </Link>
      </div>
    )
  }

  const isDraft = transfer.status === 'draft'

  return (
    <div className="space-y-5 pb-10">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <Link
            to="/inventory/transfers"
            className="inline-flex items-center gap-1 text-xs font-medium text-ink-muted hover:text-primary"
          >
            <ArrowLeftIcon className="h-3.5 w-3.5" />
            <span>Back to Transfers</span>
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-semibold text-ink tracking-tight">{transfer.number}</h1>
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${statusTone(transfer.status)}`}
            >
              {transfer.status}
            </span>
            <span className="text-xs text-ink-muted">v{transfer.version}</span>
          </div>
          <div className="inline-flex items-center gap-1.5 text-sm text-ink-muted">
            <span className="font-medium text-ink">{transfer.fromBranch.name}</span>
            <ArrowRightIcon className="h-3.5 w-3.5" />
            <span className="font-medium text-ink">{transfer.toBranch.name}</span>
            <span>· Ref: {transfer.reference}</span>
          </div>
        </div>

        {/* Actions */}
        {!restricted && (
          <div className="flex flex-wrap items-center gap-2">
            {isDraft && !editing && (
              <>
                <button
                  type="button"
                  onClick={() => void openEditMode()}
                  className="h-9.5 rounded-lg border border-divider bg-surface px-3.5 text-sm font-medium text-ink hover:bg-app cursor-pointer"
                >
                  Edit Draft
                </button>
                <button
                  type="button"
                  onClick={() => setCancelOpen(true)}
                  className="h-9.5 rounded-lg border border-rose-300 bg-rose-50 px-3.5 text-sm font-medium text-rose-800 hover:bg-rose-100 cursor-pointer"
                >
                  Cancel Draft
                </button>
                <button
                  type="button"
                  disabled={Boolean(busy)}
                  onClick={() => void handleDispatch()}
                  className="inline-flex items-center gap-1.5 h-9.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary shadow-sm hover:opacity-95 disabled:opacity-50 cursor-pointer"
                >
                  <CheckCircleIcon className="h-4 w-4" />
                  <span>{busy === 'dispatch' ? 'Dispatching...' : 'Dispatch Stock'}</span>
                </button>
              </>
            )}

            {transfer.status === 'dispatched' && !receiveOpen && (
              <button
                type="button"
                onClick={openReceiveForm}
                className="inline-flex items-center gap-1.5 h-9.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary shadow-sm hover:opacity-95 cursor-pointer"
              >
                <CheckCircleIcon className="h-4 w-4" />
                <span>Receive Delivery</span>
              </button>
            )}

            {transfer.status === 'shortfall' && !shortfallOpen && (
              <button
                type="button"
                onClick={openShortfallForm}
                className="inline-flex items-center gap-1.5 h-9.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary shadow-sm hover:opacity-95 cursor-pointer"
              >
                <span>Resolve Shortfall</span>
              </button>
            )}
          </div>
        )}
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
      {transfer.status === 'cancelled' && transfer.cancelReason && (
        <Alert variant="warning">
          <strong>Cancelled:</strong> {transfer.cancelReason}
          {transfer.cancelledBy ? ` (by ${transfer.cancelledBy.name})` : ''}
        </Alert>
      )}

      {/* Edit Draft Form */}
      {editing && isDraft && (
        <form
          onSubmit={handleSaveEdit}
          className="rounded-xl border border-primary/40 bg-surface p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-ink">Edit Draft Transfer</h2>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="text-xs text-ink-muted hover:text-ink cursor-pointer"
            >
              Discard
            </button>
          </div>
          <div>
            <label className="block text-xs font-medium text-ink-muted mb-1">Reference</label>
            <input
              type="text"
              maxLength={80}
              value={editRef}
              onChange={(e) => setEditRef(e.target.value)}
              className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
            />
          </div>
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-ink-muted">Lines</span>
              <button
                type="button"
                onClick={() =>
                  setEditLines((prev) => [
                    ...prev,
                    {
                      uid: `new-${Date.now()}`,
                      productId: sourceBalances[0]?.product.id || '',
                      quantity: '1',
                    },
                  ])
                }
                className="inline-flex items-center gap-1 rounded-lg border border-divider bg-app px-2.5 py-1 text-xs font-medium text-ink cursor-pointer"
              >
                <PlusIcon className="h-3.5 w-3.5" />
                <span>Add Line</span>
              </button>
            </div>
            {editLines.map((ln) => (
              <div key={ln.uid} className="grid grid-cols-12 gap-2 items-center">
                <select
                  value={ln.productId}
                  onChange={(e) =>
                    setEditLines((prev) =>
                      prev.map((r) => (r.uid === ln.uid ? { ...r, productId: e.target.value } : r)),
                    )
                  }
                  className="col-span-8 h-9 rounded-lg border border-divider bg-app px-2.5 text-sm text-ink"
                >
                  <option value="">Select product...</option>
                  {sourceBalances.map((b) => (
                    <option key={b.product.id} value={b.product.id}>
                      {b.product.name}{b.product.sku ? ` (${b.product.sku})` : ''} — On hand: {b.onHand}
                    </option>
                  ))}
                  {!sourceBalances.some((b) => b.product.id === ln.productId) && ln.productId && (
                    <option value={ln.productId}>
                      {transfer.lines?.find((tl) => tl.productId === ln.productId)?.productName ||
                        ln.productId}
                    </option>
                  )}
                </select>
                <input
                  type="number"
                  min={1}
                  step={1}
                  value={ln.quantity}
                  onChange={(e) =>
                    setEditLines((prev) =>
                      prev.map((r) => (r.uid === ln.uid ? { ...r, quantity: e.target.value } : r)),
                    )
                  }
                  className="col-span-3 h-9 rounded-lg border border-divider bg-app px-2.5 text-sm tabular-nums text-ink"
                />
                <div className="col-span-1 flex justify-end">
                  <button
                    type="button"
                    disabled={editLines.length === 1}
                    onClick={() =>
                      setEditLines((prev) =>
                        prev.length > 1 ? prev.filter((r) => r.uid !== ln.uid) : prev,
                      )
                    }
                    className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-divider bg-app text-ink-muted hover:text-rose-700 disabled:opacity-40 cursor-pointer"
                  >
                    <TrashIcon className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="h-9 rounded-lg border border-divider bg-app px-4 text-xs font-medium text-ink cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={Boolean(busy)}
              className="h-9 rounded-lg bg-primary px-5 text-xs font-semibold text-on-primary disabled:opacity-50 cursor-pointer"
            >
              {busy === 'edit' ? 'Saving...' : 'Save Draft'}
            </button>
          </div>
        </form>
      )}

      {/* Receive Delivery Form */}
      {receiveOpen && transfer.status === 'dispatched' && (
        <form
          onSubmit={handleReceiveSubmit}
          className="rounded-xl border border-primary/40 bg-surface p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-ink">
              Receive Delivery at {transfer.toBranch.name}
            </h2>
            <button
              type="button"
              onClick={() => setReceiveOpen(false)}
              className="text-xs text-ink-muted hover:text-ink cursor-pointer"
            >
              Close
            </button>
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-ink-muted mb-1">
                Received Date & Time *
              </label>
              <input
                type="datetime-local"
                required
                value={receivedAt}
                onChange={(e) => setReceivedAt(e.target.value)}
                className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-muted mb-1">
                Delivery Note / Reference
              </label>
              <input
                type="text"
                maxLength={80}
                value={receiveRef}
                onChange={(e) => setReceiveRef(e.target.value)}
                placeholder="e.g. DN-12"
                className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
              />
            </div>
          </div>

          <div className="space-y-2">
            {(transfer.lines || []).map((ln) => (
              <div
                key={ln.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-divider bg-app/50 px-3 py-2 text-sm"
              >
                <div>
                  <span className="font-medium text-ink">{ln.productName}</span>
                  <span className="ml-2 text-xs text-ink-muted">
                    Dispatched: {ln.dispatchedQuantity} · Outstanding: {ln.outstandingQuantity}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <label className="text-xs text-ink-muted">Accepted:</label>
                  <input
                    type="number"
                    min={0}
                    max={ln.outstandingQuantity}
                    step={1}
                    required
                    value={acceptedMap[ln.productId] ?? '0'}
                    onChange={(e) =>
                      setAcceptedMap((prev) => ({ ...prev, [ln.productId]: e.target.value }))
                    }
                    className="h-8.5 w-24 rounded-lg border border-divider bg-surface px-2.5 text-right text-sm tabular-nums text-ink"
                  />
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setReceiveOpen(false)}
              className="h-9 rounded-lg border border-divider bg-app px-4 text-xs font-medium text-ink cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={Boolean(busy)}
              className="h-9 rounded-lg bg-primary px-5 text-xs font-semibold text-on-primary disabled:opacity-50 cursor-pointer"
            >
              {busy === 'receive' ? 'Recording...' : 'Confirm Receipt'}
            </button>
          </div>
        </form>
      )}

      {/* Resolve Shortfall Form */}
      {shortfallOpen && transfer.status === 'shortfall' && (
        <form
          onSubmit={handleResolveSubmit}
          className="rounded-xl border border-rose-300 bg-surface p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-ink">Settle Missing Units (Shortfall)</h2>
            <button
              type="button"
              onClick={() => setShortfallOpen(false)}
              className="text-xs text-ink-muted hover:text-ink cursor-pointer"
            >
              Close
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-ink-muted mb-1">Resolution *</label>
              <select
                value={resolution}
                onChange={(e) => setResolution(e.target.value as LiveShortfallResolution)}
                className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
              >
                <option value="additional_receipt">
                  Additional Receipt (arrived late at destination)
                </option>
                <option value="return_to_source">
                  Return to Source (sent back to {transfer.fromBranch.name})
                </option>
                <option value="write_off">Write Off (lost / damaged in transit)</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-muted mb-1">
                Reference (optional)
              </label>
              <input
                type="text"
                maxLength={80}
                value={shortfallRef}
                onChange={(e) => setShortfallRef(e.target.value)}
                placeholder="e.g. DN-13"
                className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-ink-muted mb-1">Reason *</label>
              <input
                type="text"
                required
                maxLength={500}
                value={shortfallReason}
                onChange={(e) => setShortfallReason(e.target.value)}
                placeholder="e.g. Two tins broken in transit"
                className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
              />
            </div>
          </div>

          <div className="space-y-2">
            {(transfer.lines || [])
              .filter((ln) => ln.outstandingQuantity > 0)
              .map((ln) => (
                <div
                  key={ln.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-divider bg-app/50 px-3 py-2 text-sm"
                >
                  <div>
                    <span className="font-medium text-ink">{ln.productName}</span>
                    <span className="ml-2 text-xs text-rose-700 font-medium">
                      Outstanding: {ln.outstandingQuantity} {ln.unitName}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="text-xs text-ink-muted">Qty to settle:</label>
                    <input
                      type="number"
                      min={0}
                      max={ln.outstandingQuantity}
                      step={1}
                      value={shortfallQtyMap[ln.productId] ?? '0'}
                      onChange={(e) =>
                        setShortfallQtyMap((prev) => ({
                          ...prev,
                          [ln.productId]: e.target.value,
                        }))
                      }
                      className="h-8.5 w-24 rounded-lg border border-divider bg-surface px-2.5 text-right text-sm tabular-nums text-ink"
                    />
                  </div>
                </div>
              ))}
          </div>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShortfallOpen(false)}
              className="h-9 rounded-lg border border-divider bg-app px-4 text-xs font-medium text-ink cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={Boolean(busy) || !shortfallReason.trim()}
              className="h-9 rounded-lg bg-primary px-5 text-xs font-semibold text-on-primary disabled:opacity-50 cursor-pointer"
            >
              {busy === 'resolve' ? 'Settling...' : 'Confirm Resolution'}
            </button>
          </div>
        </form>
      )}

      {/* Lines Table */}
      <div className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="border-b border-divider px-4 py-3">
          <h2 className="text-sm font-semibold text-ink">
            Transfer Lines ({transfer.lines?.length ?? transfer.lineCount})
          </h2>
        </div>
        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-divider text-sm">
            <thead className="bg-app/70 text-left text-xs font-semibold uppercase tracking-wider text-ink-muted">
              <tr>
                <th className="px-4 py-3">Product</th>
                <th className="px-4 py-3 text-right">Planned</th>
                <th className="px-4 py-3 text-right">Dispatched</th>
                <th className="px-4 py-3 text-right">Accepted</th>
                <th className="px-4 py-3 text-right">Returned</th>
                <th className="px-4 py-3 text-right">Written Off</th>
                <th className="px-4 py-3 text-right">Outstanding</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider">
              {(transfer.lines || []).map((ln) => (
                <tr key={ln.id} className="hover:bg-app/40">
                  <td className="px-4 py-3">
                    <div className="font-medium text-ink">{ln.productName}</div>
                    <div className="text-xs text-ink-muted">
                      {ln.sku ? `${ln.sku} · ` : ''}{ln.unitName}
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-ink">{ln.quantity}</td>
                  <td className="px-4 py-3 text-right tabular-nums text-ink">
                    {ln.dispatchedQuantity}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-emerald-700 font-medium">
                    {ln.acceptedQuantity}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-ink-muted">
                    {ln.returnedQuantity}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-ink-muted">
                    {ln.writtenOffQuantity}
                  </td>
                  <td
                    className={`px-4 py-3 text-right tabular-nums font-semibold ${
                      ln.outstandingQuantity > 0 ? 'text-rose-700' : 'text-ink-muted'
                    }`}
                  >
                    {ln.outstandingQuantity}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Deliveries & Shortfall Events */}
      {transfer.events && transfer.events.length > 0 && (
        <div className="rounded-xl border border-divider bg-surface p-4 space-y-3">
          <h2 className="text-sm font-semibold text-ink">Deliveries & Resolution Events</h2>
          <div className="divide-y divide-divider">
            {transfer.events.map((ev) => (
              <div key={ev.id} className="py-2.5 text-xs space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-semibold capitalize text-ink">
                    {ev.type.replace(/_/g, ' ')}
                    {ev.reference ? ` · Ref: ${ev.reference}` : ''}
                  </span>
                  <span className="text-ink-muted">
                    {formatDateTime(ev.occurredAt)}
                    {ev.actor ? ` · ${ev.actor.name}` : ''}
                  </span>
                </div>
                {ev.reason && <div className="text-ink-muted">Reason: {ev.reason}</div>}
                <div className="text-ink-muted">
                  {ev.lines.map((l) => `${l.productId}: ${l.quantity}`).join(', ')}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Activity */}
      {transfer.activity && transfer.activity.length > 0 && (
        <div className="rounded-xl border border-divider bg-surface p-4 space-y-2">
          <h2 className="text-sm font-semibold text-ink">Activity</h2>
          <div className="divide-y divide-divider">
            {transfer.activity.map((act) => (
              <div key={act.id} className="flex justify-between gap-2 py-2 text-xs">
                <span>
                  <span className="font-mono font-medium text-ink">{act.action}</span>
                  {act.actor && <span className="ml-1.5 text-ink-muted">by {act.actor.name}</span>}
                </span>
                <span className="text-ink-muted">{formatDateTime(act.at)}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Cancel Draft Modal */}
      {cancelOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Cancel draft transfer"
        >
          <form
            onSubmit={handleCancelSubmit}
            className="w-full max-w-md rounded-2xl border border-divider bg-surface p-5 shadow-xl space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold text-ink">Cancel {transfer.number}</h3>
                <p className="text-xs text-ink-muted">
                  Only draft transfers can be cancelled. Dispatched transfers must be settled.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCancelOpen(false)}
                className="rounded-lg p-1 text-ink-muted hover:bg-app cursor-pointer"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>
            <div>
              <label htmlFor="cancel-trf-reason" className="block text-xs font-medium text-ink-muted mb-1">
                Reason *
              </label>
              <textarea
                id="cancel-trf-reason"
                required
                rows={3}
                maxLength={500}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="e.g. Started by mistake"
                className="w-full rounded-lg border border-divider bg-app p-2.5 text-sm text-ink"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCancelOpen(false)}
                className="h-9 rounded-lg border border-divider bg-app px-3.5 text-xs font-medium text-ink cursor-pointer"
              >
                Keep Draft
              </button>
              <button
                type="submit"
                disabled={Boolean(busy) || !cancelReason.trim()}
                className="h-9 rounded-lg bg-rose-600 px-4 text-xs font-semibold text-white disabled:opacity-50 cursor-pointer"
              >
                {busy === 'cancel' ? 'Cancelling...' : 'Confirm Cancel'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
