import { useEffect, useState, type FormEvent } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { useAuth } from '../../auth/context/useAuth'
import {
  formatMinorMoney,
  fromMinorUnits,
  listProducts,
  toMinorUnits,
  type LiveProduct,
} from '../../catalogue/api/catalogueApi'
import {
  cancelGoodsReceipt,
  generateReceiptIdempotencyKey,
  getGoodsReceipt,
  postGoodsReceipt,
  updateGoodsReceipt,
  type LiveGoodsReceipt,
  type LiveReceiptStatus,
} from '../api/inventoryApi'
import { ApiError, extractErrorMessage } from '../../../shared/api/httpClient'
import { escapeHtml, printHtmlDocument } from '../../../shared/lib/exportUtils'
import { Alert } from '../../../shared/ui/Alert'
import {
  ArrowLeftIcon,
  CheckCircleIcon,
  PlusIcon,
  PrinterIcon,
  TrashIcon,
  XIcon,
} from '../../../shared/ui/icons'

interface EditLine {
  uid: string
  productId: string
  quantity: string
  unitCost: string
}

function receiptStatusTone(status: LiveReceiptStatus): string {
  if (status === 'posted') return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
  if (status === 'cancelled') return 'bg-rose-50 text-rose-800 border border-rose-200/80'
  return 'bg-amber-50 text-amber-900 border border-amber-200/80'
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

function isoToLocalInput(iso: string): string {
  const d = new Date(iso)
  if (!Number.isFinite(d.getTime())) return ''
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

export function LiveDeliveryDetailView() {
  const { id } = useParams<{ id: string }>()
  const receiptId = id ? decodeURIComponent(id) : ''
  const location = useLocation()
  const navNotice = (location.state as { notice?: string } | null)?.notice || null
  const { session } = useAuth()

  const token = session?.token || ''
  const businessId = session?.activeBusiness.businessId || ''
  const currency = session?.activeBusiness.currency || 'GHS'
  const currencyExponent = session?.activeBusiness.currencyExponent ?? 2
  const restricted = Boolean(session?.subscription?.restricted)
  const role = session?.activeBusiness.role
  const capabilities = session?.activeBusiness.capabilities ?? []
  const canManageReceipt =
    !restricted &&
    (capabilities.includes('inventory.receive') ||
      capabilities.includes('inventory.write') ||
      role === 'business_owner' ||
      role === 'branch_manager' ||
      role === 'sales_person' ||
      role === 'stockkeeper' ||
      role === 'platform_operator')

  const [receipt, setReceipt] = useState<LiveGoodsReceipt | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(navNotice)
  const [refreshTick, setRefreshTick] = useState(0)

  // Stable idempotency key for posting this draft
  const [postIdemKey, setPostIdemKey] = useState<string>(() => generateReceiptIdempotencyKey())
  const [posting, setPosting] = useState(false)

  // Cancel modal
  const [cancelOpen, setCancelOpen] = useState(false)
  const [cancelReason, setCancelReason] = useState('')
  const [cancelling, setCancelling] = useState(false)

  // Edit draft mode
  const [editing, setEditing] = useState(false)
  const [products, setProducts] = useState<LiveProduct[]>([])
  const [editSupplierName, setEditSupplierName] = useState('')
  const [editSupplierRef, setEditSupplierRef] = useState('')
  const [editDeliveryRef, setEditDeliveryRef] = useState('')
  const [editReceivedAt, setEditReceivedAt] = useState('')
  const [editNote, setEditNote] = useState('')
  const [editLines, setEditLines] = useState<EditLine[]>([])
  const [savingEdit, setSavingEdit] = useState(false)

  useEffect(() => {
    if (!token || !businessId || !receiptId) return
    const controller = new AbortController()
    void (async () => {
      try {
        const res = await getGoodsReceipt(token, businessId, receiptId, controller.signal)
        if (controller.signal.aborted) return
        setReceipt(res)
        setError(null)
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(extractErrorMessage(err, 'Unable to load goods received note.'))
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    })()
    return () => controller.abort()
  }, [token, businessId, receiptId, refreshTick])

  const openEditMode = async () => {
    if (!receipt) return
    setEditSupplierName(receipt.supplierName)
    setEditSupplierRef(receipt.supplierReference || '')
    setEditDeliveryRef(receipt.deliveryReference || '')
    setEditReceivedAt(isoToLocalInput(receipt.receivedAt))
    setEditNote(receipt.note || '')
    setEditLines(
      (receipt.lines || []).map((ln) => ({
        uid: ln.id,
        productId: ln.productId,
        quantity: String(ln.quantity),
        unitCost: fromMinorUnits(ln.unitCostMinor, currencyExponent),
      })),
    )
    setEditing(true)
    if (products.length === 0) {
      try {
        const res = await listProducts(token, businessId, { status: 'active', limit: 100 })
        setProducts(res.products.filter((p) => p.trackStock))
      } catch {
        // Non-blocking
      }
    }
  }

  const handleSaveEdit = async (e: FormEvent) => {
    e.preventDefault()
    if (!receipt || savingEdit) return
    setError(null)

    const builtLines: Array<{ productId: string; quantity: number; unitCostMinor: number }> = []
    for (let i = 0; i < editLines.length; i += 1) {
      const ln = editLines[i]
      const qty = Number.parseInt(ln.quantity, 10)
      const costMinor = toMinorUnits(ln.unitCost, currencyExponent)
      if (!ln.productId || !Number.isFinite(qty) || qty < 1 || costMinor === null || costMinor < 0) {
        setError(`Line ${i + 1}: Check product, quantity (≥ 1), and unit cost (≥ 0).`)
        return
      }
      builtLines.push({ productId: ln.productId, quantity: qty, unitCostMinor: costMinor })
    }

    const parsedDate = new Date(editReceivedAt)
    if (!Number.isFinite(parsedDate.getTime())) {
      setError('Enter a valid received date/time.')
      return
    }

    setSavingEdit(true)
    try {
      const updated = await updateGoodsReceipt(token, businessId, receipt.id, receipt.version, {
        supplierName: editSupplierName.trim(),
        supplierReference: editSupplierRef.trim() || null,
        deliveryReference: editDeliveryRef.trim() || null,
        receivedAt: parsedDate.toISOString(),
        note: editNote.trim() || null,
        lines: builtLines,
      })
      setReceipt(updated)
      setEditing(false)
      setPostIdemKey(generateReceiptIdempotencyKey())
      setNotice(`Draft ${updated.reference} updated (v${updated.version}).`)
    } catch (err) {
      if (err instanceof ApiError && err.status === 412) {
        setError('This draft was modified elsewhere. Reloading the latest version...')
        setEditing(false)
        setLoading(true)
        setRefreshTick((n) => n + 1)
      } else {
        setError(extractErrorMessage(err, 'Unable to update draft goods receipt.'))
      }
    } finally {
      setSavingEdit(false)
    }
  }

  const handlePostReceipt = async () => {
    if (!receipt || receipt.status !== 'draft' || posting) return
    setError(null)
    setPosting(true)
    try {
      const posted = await postGoodsReceipt(
        token,
        businessId,
        receipt.id,
        receipt.version,
        postIdemKey,
      )
      setReceipt(posted)
      setEditing(false)
      setNotice(
        `Goods receipt ${posted.reference} posted to stock. All ${posted.lineCount} line(s) added to ${posted.branch.name}.`,
      )
    } catch (err) {
      if (err instanceof ApiError && err.code === 'IDEMPOTENCY_CONFLICT') {
        setPostIdemKey(generateReceiptIdempotencyKey())
        setError('Idempotency key conflict detected. Please click Post to Stock again.')
      } else if (err instanceof ApiError && err.status === 412) {
        setError('This draft changed before posting. Reloading latest version...')
        setLoading(true)
        setRefreshTick((n) => n + 1)
      } else {
        setError(extractErrorMessage(err, 'Unable to post goods receipt to stock.'))
      }
    } finally {
      setPosting(false)
    }
  }

  const handleCancelReceipt = async (e: FormEvent) => {
    e.preventDefault()
    if (!receipt || cancelling) return
    const reason = cancelReason.trim()
    if (!reason) return
    setError(null)
    setCancelling(true)
    try {
      const cancelled = await cancelGoodsReceipt(token, businessId, receipt.id, reason)
      setReceipt(cancelled)
      setCancelOpen(false)
      setCancelReason('')
      setEditing(false)
      setNotice(`Draft ${cancelled.reference} was cancelled.`)
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to cancel draft goods receipt.'))
    } finally {
      setCancelling(false)
    }
  }

  const handlePrint = () => {
    if (!receipt) return
    const rowsHtml = (receipt.lines || [])
      .map(
        (l) => `
        <tr>
          <td><strong>${escapeHtml(l.productName)}</strong><br/><span class="muted">${escapeHtml(l.sku ?? '')}</span></td>
          <td class="right">+${l.quantity} ${escapeHtml(l.unitName || 'Each')}</td>
          <td class="right">${escapeHtml(formatMinorMoney(l.unitCostMinor, currency, currencyExponent))}</td>
          <td class="right bold">${escapeHtml(formatMinorMoney(l.lineTotalMinor, currency, currencyExponent))}</td>
        </tr>`,
      )
      .join('')

    printHtmlDocument(
      `Goods Received Note ${receipt.reference}`,
      `
      <div class="doc">
        <h1>Goods Received Note — ${escapeHtml(receipt.reference)}</h1>
        <p><strong>Status:</strong> ${escapeHtml(receipt.status.toUpperCase())} | <strong>Branch:</strong> ${escapeHtml(receipt.branch.name)}</p>
        <p><strong>Supplier:</strong> ${escapeHtml(receipt.supplierName)} ${receipt.supplierReference ? `(Ref: ${escapeHtml(receipt.supplierReference)})` : ''}</p>
        <p><strong>Received At:</strong> ${escapeHtml(formatDateTime(receipt.receivedAt))}</p>
        <table>
          <thead>
            <tr><th>Product</th><th class="right">Qty</th><th class="right">Unit Cost</th><th class="right">Line Total</th></tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
        <p class="right bold">Total Cost: ${escapeHtml(formatMinorMoney(receipt.totalCostMinor, currency, currencyExponent))}</p>
      </div>`,
    )
  }

  if (loading) {
    return (
      <div className="rounded-xl border border-divider bg-surface p-10 text-center text-sm text-ink-muted">
        Loading goods received note...
      </div>
    )
  }

  if (!receipt) {
    return (
      <div className="space-y-4 pb-10">
        <Alert variant="danger">{error || 'Goods received note not found.'}</Alert>
        <Link
          to="/inventory?tab=receipts"
          className="inline-flex items-center gap-1.5 h-9.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          <span>Back to Goods Received</span>
        </Link>
      </div>
    )
  }

  const isDraft = receipt.status === 'draft'

  return (
    <div className="space-y-5 pb-10">
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <Link
            to="/inventory?tab=receipts"
            className="inline-flex items-center gap-1 text-xs font-medium text-ink-muted hover:text-primary"
          >
            <ArrowLeftIcon className="h-3.5 w-3.5" />
            <span>Back to Goods Received</span>
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-semibold text-ink tracking-tight">
              {receipt.reference}
            </h1>
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${receiptStatusTone(receipt.status)}`}
            >
              {receipt.status}
            </span>
            <span className="text-xs text-ink-muted">v{receipt.version}</span>
          </div>
          <p className="text-sm text-ink-muted">
            {receipt.supplierName} · {receipt.branch.name} · Received {formatDateTime(receipt.receivedAt)}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-1.5 h-9.5 rounded-lg border border-divider bg-surface px-3.5 text-sm font-medium text-ink hover:bg-app cursor-pointer"
          >
            <PrinterIcon className="h-4 w-4" />
            <span>Print</span>
          </button>

          {isDraft && canManageReceipt && !editing && (
            <>
              <button
                type="button"
                onClick={() => void openEditMode()}
                className="inline-flex items-center h-9.5 rounded-lg border border-divider bg-surface px-3.5 text-sm font-medium text-ink hover:bg-app cursor-pointer"
              >
                Edit Draft
              </button>
              <button
                type="button"
                onClick={() => setCancelOpen(true)}
                className="inline-flex items-center h-9.5 rounded-lg border border-rose-300 bg-rose-50 px-3.5 text-sm font-medium text-rose-800 hover:bg-rose-100 cursor-pointer"
              >
                Cancel Draft
              </button>
              <button
                type="button"
                disabled={posting}
                onClick={() => void handlePostReceipt()}
                className="inline-flex items-center gap-1.5 h-9.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary shadow-sm hover:opacity-95 disabled:opacity-50 cursor-pointer"
              >
                <CheckCircleIcon className="h-4 w-4" />
                <span>{posting ? 'Posting to Stock...' : 'Post to Stock'}</span>
              </button>
            </>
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

      {receipt.status === 'cancelled' && receipt.cancelReason && (
        <Alert variant="warning">
          <strong>Cancelled:</strong> {receipt.cancelReason}
          {receipt.cancelledBy ? ` (by ${receipt.cancelledBy.name})` : ''}
        </Alert>
      )}

      {/* Edit Draft Form */}
      {editing && isDraft ? (
        <form
          onSubmit={handleSaveEdit}
          className="rounded-xl border border-primary/40 bg-surface p-5 space-y-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-ink">Edit Draft Receipt</h2>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="text-xs font-medium text-ink-muted hover:text-ink cursor-pointer"
            >
              Discard changes
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-ink-muted mb-1">Supplier Name *</label>
              <input
                type="text"
                required
                value={editSupplierName}
                onChange={(e) => setEditSupplierName(e.target.value)}
                className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-muted mb-1">Received Date & Time *</label>
              <input
                type="datetime-local"
                required
                value={editReceivedAt}
                onChange={(e) => setEditReceivedAt(e.target.value)}
                className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-muted mb-1">Supplier Reference</label>
              <input
                type="text"
                value={editSupplierRef}
                onChange={(e) => setEditSupplierRef(e.target.value)}
                className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-ink-muted mb-1">Waybill / Delivery Ref</label>
              <input
                type="text"
                value={editDeliveryRef}
                onChange={(e) => setEditDeliveryRef(e.target.value)}
                className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-ink-muted mb-1">Note</label>
              <input
                type="text"
                value={editNote}
                onChange={(e) => setEditNote(e.target.value)}
                className="h-9.5 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink"
              />
            </div>
          </div>

          <div className="space-y-2.5 pt-2">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-ink-muted">
                Lines ({editLines.length})
              </h3>
              <button
                type="button"
                onClick={() =>
                  setEditLines((prev) => [
                    ...prev,
                    {
                      uid: `new-${Date.now()}`,
                      productId: products[0]?.id || '',
                      quantity: '1',
                      unitCost: '0.00',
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
              <div
                key={ln.uid}
                className="grid grid-cols-1 gap-2 sm:grid-cols-12 items-center rounded-lg border border-divider bg-app/50 p-2.5"
              >
                <select
                  value={ln.productId}
                  onChange={(e) =>
                    setEditLines((prev) =>
                      prev.map((row) =>
                        row.uid === ln.uid ? { ...row, productId: e.target.value } : row,
                      ),
                    )
                  }
                  className="sm:col-span-6 h-9 rounded-lg border border-divider bg-surface px-2.5 text-sm text-ink"
                >
                  <option value="">Select product...</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}{p.sku ? ` (${p.sku})` : ''}
                    </option>
                  ))}
                  {!products.some((p) => p.id === ln.productId) && ln.productId && (
                    <option value={ln.productId}>
                      {receipt.lines?.find((rl) => rl.productId === ln.productId)?.productName ||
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
                      prev.map((row) =>
                        row.uid === ln.uid ? { ...row, quantity: e.target.value } : row,
                      ),
                    )
                  }
                  className="sm:col-span-2 h-9 rounded-lg border border-divider bg-surface px-2.5 text-sm tabular-nums text-ink"
                />
                <input
                  type="number"
                  min={0}
                  step={currencyExponent === 0 ? 1 : 0.01}
                  value={ln.unitCost}
                  onChange={(e) =>
                    setEditLines((prev) =>
                      prev.map((row) =>
                        row.uid === ln.uid ? { ...row, unitCost: e.target.value } : row,
                      ),
                    )
                  }
                  className="sm:col-span-3 h-9 rounded-lg border border-divider bg-surface px-2.5 text-sm tabular-nums text-ink"
                />
                <div className="sm:col-span-1 flex justify-end">
                  <button
                    type="button"
                    disabled={editLines.length === 1}
                    onClick={() =>
                      setEditLines((prev) =>
                        prev.length > 1 ? prev.filter((row) => row.uid !== ln.uid) : prev,
                      )
                    }
                    className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-divider bg-surface text-ink-muted hover:text-rose-700 disabled:opacity-40 cursor-pointer"
                  >
                    <TrashIcon className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="h-9.5 rounded-lg border border-divider bg-app px-4 text-sm font-medium text-ink cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingEdit}
              className="h-9.5 rounded-lg bg-primary px-5 text-sm font-semibold text-on-primary disabled:opacity-50 cursor-pointer"
            >
              {savingEdit ? 'Saving...' : 'Save Draft Changes'}
            </button>
          </div>
        </form>
      ) : (
        <>
          {/* Summary Cards */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-divider bg-surface p-4">
              <div className="text-xs font-medium text-ink-muted">Total Cost</div>
              <div className="mt-1 text-xl font-bold tabular-nums text-ink">
                {formatMinorMoney(receipt.totalCostMinor, currency, currencyExponent)}
              </div>
              <div className="text-xs text-ink-muted">{receipt.lineCount} item line(s)</div>
            </div>
            <div className="rounded-xl border border-divider bg-surface p-4">
              <div className="text-xs font-medium text-ink-muted">References</div>
              <div className="mt-1 text-sm font-semibold text-ink">
                Inv: {receipt.supplierReference || '—'}
              </div>
              <div className="text-xs text-ink-muted">
                Waybill: {receipt.deliveryReference || '—'}
              </div>
            </div>
            <div className="rounded-xl border border-divider bg-surface p-4">
              <div className="text-xs font-medium text-ink-muted">Created By</div>
              <div className="mt-1 text-sm font-semibold text-ink">
                {receipt.createdBy?.name || '—'}
              </div>
              <div className="text-xs text-ink-muted">{formatDateTime(receipt.createdAt)}</div>
            </div>
            <div className="rounded-xl border border-divider bg-surface p-4">
              <div className="text-xs font-medium text-ink-muted">
                {receipt.status === 'posted'
                  ? 'Posted By'
                  : receipt.status === 'cancelled'
                    ? 'Cancelled By'
                    : 'Next Step'}
              </div>
              <div className="mt-1 text-sm font-semibold text-ink">
                {receipt.status === 'posted'
                  ? receipt.postedBy?.name || '—'
                  : receipt.status === 'cancelled'
                    ? receipt.cancelledBy?.name || '—'
                    : 'Ready to post to stock'}
              </div>
              <div className="text-xs text-ink-muted">
                {receipt.status === 'posted'
                  ? formatDateTime(receipt.postedAt)
                  : receipt.status === 'cancelled'
                    ? formatDateTime(receipt.cancelledAt)
                    : 'Not yet in inventory'}
              </div>
            </div>
          </div>

          {receipt.note && (
            <div className="rounded-xl border border-divider bg-surface p-4 text-sm text-ink">
              <span className="font-semibold text-ink-muted mr-2">Note:</span>
              {receipt.note}
            </div>
          )}

          {/* Line Items Table */}
          <div className="rounded-xl border border-divider bg-surface overflow-hidden">
            <div className="border-b border-divider px-4 py-3">
              <h2 className="text-sm font-semibold text-ink">Received Line Items</h2>
            </div>
            <div className="overflow-x-auto">
              <table className="min-w-full divide-y divide-divider text-sm">
                <thead className="bg-app/70 text-left text-xs font-semibold uppercase tracking-wider text-ink-muted">
                  <tr>
                    <th className="px-4 py-3">#</th>
                    <th className="px-4 py-3">Product</th>
                    <th className="px-4 py-3 text-right">Quantity</th>
                    <th className="px-4 py-3 text-right">Unit Cost</th>
                    <th className="px-4 py-3 text-right">Line Total</th>
                    <th className="px-4 py-3">Stock Movement</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider">
                  {(receipt.lines || []).map((ln) => (
                    <tr key={ln.id} className="hover:bg-app/40">
                      <td className="px-4 py-3 text-xs text-ink-muted">{ln.lineNumber}</td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-ink">{ln.productName}</div>
                        <div className="text-xs text-ink-muted">
                          {ln.sku ? `${ln.sku} · ` : ''}{ln.unitName}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums text-emerald-700">
                        +{ln.quantity}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-ink-muted">
                        {formatMinorMoney(ln.unitCostMinor, currency, currencyExponent)}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold tabular-nums text-ink">
                        {formatMinorMoney(ln.lineTotalMinor, currency, currencyExponent)}
                      </td>
                      <td className="px-4 py-3 text-xs font-mono text-ink-muted">
                        {ln.movementId || 'Pending post'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {/* Cancel Draft Modal */}
      {cancelOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Cancel draft goods receipt"
        >
          <form
            onSubmit={handleCancelReceipt}
            className="w-full max-w-md rounded-2xl border border-divider bg-surface p-5 shadow-xl space-y-4"
          >
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-semibold text-ink">Cancel Draft GRN</h3>
                <p className="text-xs text-ink-muted">
                  Cancelling {receipt.reference} is permanent and cannot be undone.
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
              <label htmlFor="cancel-grn-reason" className="block text-xs font-medium text-ink-muted mb-1">
                Reason for cancelling *
              </label>
              <textarea
                id="cancel-grn-reason"
                required
                rows={3}
                maxLength={500}
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="e.g. Duplicate draft created in error"
                className="w-full rounded-lg border border-divider bg-app p-2.5 text-sm text-ink focus:border-primary focus:outline-none"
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
                disabled={cancelling || !cancelReason.trim()}
                className="h-9 rounded-lg bg-rose-600 px-4 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
              >
                {cancelling ? 'Cancelling...' : 'Confirm Cancel'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
