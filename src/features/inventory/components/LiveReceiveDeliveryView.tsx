import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { useAuth } from '../../auth/context/useAuth'
import {
  formatMinorMoney,
  listProducts,
  toMinorUnits,
  type LiveProduct,
} from '../../catalogue/api/catalogueApi'
import { createGoodsReceipt } from '../api/inventoryApi'
import { ApiError, extractErrorMessage } from '../../../shared/api/httpClient'
import { Alert } from '../../../shared/ui/Alert'
import { ArrowLeftIcon, PlusIcon, TrashIcon } from '../../../shared/ui/icons'

interface DraftLine {
  uid: string
  productId: string
  quantity: string
  unitCost: string
}

function nowLocalDateTimeInput(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

function extractLineErrors(err: unknown): string[] {
  if (!(err instanceof ApiError) || !err.details || typeof err.details !== 'object') return []
  const details = err.details as Record<string, unknown>
  if (!Array.isArray(details.lines)) return []
  return details.lines
    .map((entry) => {
      if (!entry || typeof entry !== 'object') return null
      const rec = entry as Record<string, unknown>
      const lineNum = typeof rec.line === 'number' ? `Line ${rec.line}` : 'Line'
      const msg = typeof rec.message === 'string' ? rec.message : JSON.stringify(rec)
      return `${lineNum}: ${msg}`
    })
    .filter((v): v is string => Boolean(v))
}

export function LiveReceiveDeliveryView() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { session } = useAuth()

  const token = session?.token || ''
  const businessId = session?.activeBusiness.businessId || ''
  const currency = session?.activeBusiness.currency || 'GHS'
  const currencyExponent = session?.activeBusiness.currencyExponent ?? 2
  const branches = useMemo(
    () => session?.activeBusiness.branches ?? [],
    [session?.activeBusiness.branches],
  )
  const restricted = Boolean(session?.subscription?.restricted)

  const preselectedBranchId =
    searchParams.get('branchId') || session?.activeBranch?.id || branches[0]?.id || ''
  const preselectedProductId = searchParams.get('productId') || ''

  const [products, setProducts] = useState<LiveProduct[]>([])
  const [productsLoading, setProductsLoading] = useState(true)
  const [productsError, setProductsError] = useState<string | null>(null)

  const [branchId, setBranchId] = useState(preselectedBranchId)
  const [supplierName, setSupplierName] = useState('')
  const [supplierReference, setSupplierReference] = useState('')
  const [deliveryReference, setDeliveryReference] = useState('')
  const [receivedAt, setReceivedAt] = useState(nowLocalDateTimeInput)
  const [note, setNote] = useState('')
  const [lines, setLines] = useState<DraftLine[]>([
    { uid: 'ln-1', productId: preselectedProductId, quantity: '1', unitCost: '0.00' },
  ])

  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [lineErrors, setLineErrors] = useState<string[]>([])

  useEffect(() => {
    if (!token || !businessId) return
    const controller = new AbortController()
    void (async () => {
      try {
        const res = await listProducts(token, businessId, {
          status: 'active',
          limit: 100,
          signal: controller.signal,
        })
        if (controller.signal.aborted) return
        const tracked = res.products.filter((p) => p.trackStock)
        setProducts(tracked)
        setProductsError(null)
        if (!preselectedProductId && tracked.length > 0) {
          setLines((prev) =>
            prev.map((ln, idx) =>
              idx === 0 && !ln.productId ? { ...ln, productId: tracked[0].id } : ln,
            ),
          )
        }
      } catch (err) {
        if (!controller.signal.aborted) {
          setProductsError(extractErrorMessage(err, 'Unable to load active products.'))
        }
      } finally {
        if (!controller.signal.aborted) setProductsLoading(false)
      }
    })()
    return () => controller.abort()
  }, [token, businessId, preselectedProductId])

  const addLine = () => {
    const usedIds = new Set(lines.map((l) => l.productId))
    const nextProduct = products.find((p) => !usedIds.has(p.id)) || products[0]
    setLines((prev) => [
      ...prev,
      {
        uid: `ln-${Date.now()}-${prev.length + 1}`,
        productId: nextProduct?.id || '',
        quantity: '1',
        unitCost: '0.00',
      },
    ])
  }

  const updateLine = (uid: string, patch: Partial<DraftLine>) => {
    setLines((prev) => prev.map((l) => (l.uid === uid ? { ...l, ...patch } : l)))
  }

  const removeLine = (uid: string) => {
    setLines((prev) => (prev.length > 1 ? prev.filter((l) => l.uid !== uid) : prev))
  }

  const estimatedTotalMinor = useMemo(() => {
    return lines.reduce((sum, ln) => {
      const qty = Number.parseInt(ln.quantity, 10)
      const costMinor = toMinorUnits(ln.unitCost, currencyExponent)
      if (!Number.isFinite(qty) || qty <= 0 || costMinor === null || costMinor < 0) return sum
      return sum + qty * costMinor
    }, 0)
  }, [lines, currencyExponent])

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (restricted) return
    setError(null)
    setLineErrors([])

    if (!branchId) {
      setError('Select a destination branch.')
      return
    }
    if (!supplierName.trim()) {
      setError('Enter the supplier name.')
      return
    }
    const parsedReceived = new Date(receivedAt)
    if (!Number.isFinite(parsedReceived.getTime())) {
      setError('Enter a valid received date and time.')
      return
    }
    if (parsedReceived.getTime() > Date.now() + 60_000) {
      setError('Received date/time cannot be in the future.')
      return
    }

    const builtLines: Array<{ productId: string; quantity: number; unitCostMinor: number }> = []
    const seenProducts = new Set<string>()
    for (let i = 0; i < lines.length; i += 1) {
      const ln = lines[i]
      if (!ln.productId) {
        setError(`Line ${i + 1}: Select a product.`)
        return
      }
      if (seenProducts.has(ln.productId)) {
        setError(`Line ${i + 1}: Each product can only appear once in a receipt.`)
        return
      }
      seenProducts.add(ln.productId)

      const qty = Number.parseInt(ln.quantity, 10)
      if (!Number.isFinite(qty) || qty < 1) {
        setError(`Line ${i + 1}: Quantity must be a whole number of at least 1.`)
        return
      }
      const unitCostMinor = toMinorUnits(ln.unitCost, currencyExponent)
      if (unitCostMinor === null || unitCostMinor < 0) {
        setError(`Line ${i + 1}: Unit cost must be 0 or greater.`)
        return
      }
      builtLines.push({ productId: ln.productId, quantity: qty, unitCostMinor })
    }

    setSubmitting(true)
    try {
      const created = await createGoodsReceipt(token, businessId, {
        branchId,
        supplierName: supplierName.trim(),
        supplierReference: supplierReference.trim() || null,
        deliveryReference: deliveryReference.trim() || null,
        receivedAt: parsedReceived.toISOString(),
        note: note.trim() || null,
        lines: builtLines,
      })
      navigate(`/inventory/deliveries/${encodeURIComponent(created.id)}`, {
        state: {
          notice: `Draft goods receipt ${created.reference} created. Review and post it to stock when ready.`,
        },
      })
    } catch (err) {
      setError(extractErrorMessage(err, 'Unable to create draft goods receipt.'))
      setLineErrors(extractLineErrors(err))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-5 pb-10 max-w-5xl">
      <div>
        <Link
          to="/inventory?tab=receipts"
          className="inline-flex items-center gap-1 text-xs font-medium text-ink-muted hover:text-primary"
        >
          <ArrowLeftIcon className="h-3.5 w-3.5" />
          <span>Back to Goods Received</span>
        </Link>
        <h1 className="mt-1 text-xl font-semibold text-ink tracking-tight">
          Receive Delivery (Draft GRN)
        </h1>
        <p className="mt-0.5 text-sm text-ink-muted">
          Create a draft goods received note. Stock balances do not change until you post the draft on the next screen.
        </p>
      </div>

      {restricted && (
        <Alert variant="warning">
          This business is read-only due to subscription status. You cannot create new goods receipts.
        </Alert>
      )}
      {productsError && <Alert variant="danger">{productsError}</Alert>}
      {error && <Alert variant="danger">{error}</Alert>}
      {lineErrors.length > 0 && (
        <Alert variant="danger">
          <ul className="list-disc pl-4 space-y-0.5 text-xs">
            {lineErrors.map((msg) => (
              <li key={msg}>{msg}</li>
            ))}
          </ul>
        </Alert>
      )}

      <form onSubmit={handleSubmit} className="space-y-5">
        {/* Header Metadata */}
        <div className="rounded-xl border border-divider bg-surface p-5 space-y-4">
          <h2 className="text-sm font-semibold text-ink">Delivery Details</h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="grn-branch" className="block text-xs font-medium text-ink-muted mb-1">
                Branch *
              </label>
              <select
                id="grn-branch"
                required
                value={branchId}
                onChange={(e) => setBranchId(e.target.value)}
                className="h-10 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink focus:border-primary focus:outline-none"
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
              <label htmlFor="grn-received-at" className="block text-xs font-medium text-ink-muted mb-1">
                Received Date & Time *
              </label>
              <input
                id="grn-received-at"
                type="datetime-local"
                required
                max={nowLocalDateTimeInput()}
                value={receivedAt}
                onChange={(e) => setReceivedAt(e.target.value)}
                className="h-10 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink focus:border-primary focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="grn-supplier" className="block text-xs font-medium text-ink-muted mb-1">
                Supplier Name *
              </label>
              <input
                id="grn-supplier"
                type="text"
                required
                maxLength={160}
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                placeholder="e.g. Accra Wholesale Ltd"
                className="h-10 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink focus:border-primary focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="grn-supplier-ref" className="block text-xs font-medium text-ink-muted mb-1">
                Supplier Invoice / Reference
              </label>
              <input
                id="grn-supplier-ref"
                type="text"
                maxLength={120}
                value={supplierReference}
                onChange={(e) => setSupplierReference(e.target.value)}
                placeholder="e.g. INV-8841"
                className="h-10 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink focus:border-primary focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="grn-delivery-ref" className="block text-xs font-medium text-ink-muted mb-1">
                Waybill / Delivery Reference
              </label>
              <input
                id="grn-delivery-ref"
                type="text"
                maxLength={120}
                value={deliveryReference}
                onChange={(e) => setDeliveryReference(e.target.value)}
                placeholder="e.g. WB-2026-041"
                className="h-10 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink focus:border-primary focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="grn-note" className="block text-xs font-medium text-ink-muted mb-1">
                Note
              </label>
              <input
                id="grn-note"
                type="text"
                maxLength={1000}
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Optional delivery remarks"
                className="h-10 w-full rounded-lg border border-divider bg-app px-3 text-sm text-ink focus:border-primary focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Receipt Lines */}
        <div className="rounded-xl border border-divider bg-surface p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-ink">Received Items ({lines.length})</h2>
              <p className="text-xs text-ink-muted">
                Active stock-tracked products only. Each product can appear once.
              </p>
            </div>
            <button
              type="button"
              disabled={productsLoading || lines.length >= 200}
              onClick={addLine}
              className="inline-flex items-center gap-1 rounded-lg border border-divider bg-app px-3 py-1.5 text-xs font-semibold text-ink hover:border-primary cursor-pointer disabled:opacity-50"
            >
              <PlusIcon className="h-3.5 w-3.5" />
              <span>Add Line</span>
            </button>
          </div>

          {productsLoading ? (
            <div className="py-6 text-center text-sm text-ink-muted">Loading products...</div>
          ) : products.length === 0 ? (
            <Alert variant="warning">
              No active stock-tracked products found. Add a product in the Catalogue first.
            </Alert>
          ) : (
            <div className="space-y-3">
              {lines.map((ln, idx) => {
                const qty = Number.parseInt(ln.quantity, 10)
                const costMinor = toMinorUnits(ln.unitCost, currencyExponent)
                const lineTotalMinor =
                  Number.isFinite(qty) && qty > 0 && costMinor !== null && costMinor >= 0
                    ? qty * costMinor
                    : 0
                return (
                  <div
                    key={ln.uid}
                    className="grid grid-cols-1 gap-3 sm:grid-cols-12 items-end rounded-lg border border-divider bg-app/50 p-3"
                  >
                    <div className="sm:col-span-5">
                      <label className="block text-[11px] font-medium text-ink-muted mb-1">
                        Product #{idx + 1}
                      </label>
                      <select
                        required
                        value={ln.productId}
                        onChange={(e) => updateLine(ln.uid, { productId: e.target.value })}
                        className="h-9.5 w-full rounded-lg border border-divider bg-surface px-2.5 text-sm text-ink focus:border-primary focus:outline-none"
                      >
                        <option value="">Select product...</option>
                        {products.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}{p.sku ? ` (${p.sku})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-medium text-ink-muted mb-1">
                        Quantity
                      </label>
                      <input
                        type="number"
                        min={1}
                        step={1}
                        required
                        value={ln.quantity}
                        onChange={(e) => updateLine(ln.uid, { quantity: e.target.value })}
                        className="h-9.5 w-full rounded-lg border border-divider bg-surface px-2.5 text-sm tabular-nums text-ink focus:border-primary focus:outline-none"
                      />
                    </div>

                    <div className="sm:col-span-2">
                      <label className="block text-[11px] font-medium text-ink-muted mb-1">
                        Unit Cost ({currency})
                      </label>
                      <input
                        type="number"
                        min={0}
                        step={currencyExponent === 0 ? 1 : 0.01}
                        required
                        value={ln.unitCost}
                        onChange={(e) => updateLine(ln.uid, { unitCost: e.target.value })}
                        className="h-9.5 w-full rounded-lg border border-divider bg-surface px-2.5 text-sm tabular-nums text-ink focus:border-primary focus:outline-none"
                      />
                    </div>

                    <div className="sm:col-span-2 text-right">
                      <div className="text-[11px] font-medium text-ink-muted mb-1">Line Total</div>
                      <div className="h-9.5 flex items-center justify-end text-sm font-semibold tabular-nums text-ink">
                        {formatMinorMoney(lineTotalMinor, currency, currencyExponent)}
                      </div>
                    </div>

                    <div className="sm:col-span-1 flex justify-end">
                      <button
                        type="button"
                        disabled={lines.length === 1}
                        onClick={() => removeLine(ln.uid)}
                        aria-label={`Remove line ${idx + 1}`}
                        className="h-9.5 w-9.5 inline-flex items-center justify-center rounded-lg border border-divider bg-surface text-ink-muted hover:text-rose-700 hover:border-rose-300 disabled:opacity-40 cursor-pointer"
                      >
                        <TrashIcon className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          <div className="flex items-center justify-between border-t border-divider pt-3">
            <span className="text-sm font-medium text-ink-muted">Estimated Receipt Total</span>
            <span className="text-lg font-bold tabular-nums text-ink">
              {formatMinorMoney(estimatedTotalMinor, currency, currencyExponent)}
            </span>
          </div>
        </div>

        {/* Actions */}
        <div className="flex items-center justify-end gap-3">
          <Link
            to="/inventory?tab=receipts"
            className="inline-flex items-center h-10 rounded-lg border border-divider bg-surface px-4 text-sm font-medium text-ink hover:bg-app"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={submitting || restricted || products.length === 0}
            className="inline-flex items-center h-10 rounded-lg bg-primary px-5 text-sm font-semibold text-on-primary shadow-sm hover:opacity-95 disabled:opacity-50 cursor-pointer"
          >
            {submitting ? 'Saving draft...' : 'Save Draft GRN'}
          </button>
        </div>
      </form>
    </div>
  )
}
