import { useContext, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { AuthContext } from '../../auth/context/authContextDef'
import { LiveReceiveDeliveryView } from '../components/LiveReceiveDeliveryView'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import { Alert } from '../../../shared/ui/Alert'
import { ThumbnailImage } from '../../../shared/ui/ThumbnailImage'
import {
  ArrowLeftIcon,
  BoxesIcon,
  CheckCircleIcon,
  PlusIcon,
  StoreIcon,
  TrashIcon,
} from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { formatMoney } from '../../sales/data/mockSales'

interface LineDraft {
  uid: string
  productId: string
  quantity: string
  unitCost: string
}

export function ReceiveDeliveryPage() {
  const auth = useContext(AuthContext)
  const token = auth?.session?.token
  const businessId = auth?.session?.activeBusiness?.businessId
  if (token && businessId && businessId !== 'unassigned') {
    return <LiveReceiveDeliveryView />
  }
  return <LegacyReceiveDeliveryPage />
}

function LegacyReceiveDeliveryPage() {
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { session, user } = useAuth()
  const { catalogue, balances, suppliers, receiveDelivery } = useWorkspaceData()

  const branches = session?.activeBusiness.branches || []
  const currency = session?.activeBusiness.currency || 'GHS'
  const activeProducts = catalogue.filter((p) => p.status === 'Active')

  const preselectedBalanceId = searchParams.get('item')
  const preselectedBalance = preselectedBalanceId
    ? balances.find((b) => b.id === preselectedBalanceId)
    : undefined

  const preselectedSupplierParam = searchParams.get('supplier')?.trim() || ''
  const preselectedSupplierName = preselectedSupplierParam
    ? suppliers.find((s) => s.id === preselectedSupplierParam)?.name || preselectedSupplierParam
    : ''

  const [branchId, setBranchId] = useState(
    preselectedBalance?.branchId || session?.activeBranch?.id || branches[0]?.id || '',
  )
  const [supplier, setSupplier] = useState(preselectedSupplierName)
  const [deliveryReference, setDeliveryReference] = useState('')
  const [notes, setNotes] = useState('')
  const [lines, setLines] = useState<LineDraft[]>(() => {
    const firstProd =
      (preselectedBalance?.productId
        ? activeProducts.find((p) => p.id === preselectedBalance.productId)
        : activeProducts[0]) || activeProducts[0]
    return [
      {
        uid: 'ln-1',
        productId: firstProd?.id || '',
        quantity: '5',
        unitCost: firstProd ? String(Math.round(firstProd.price * 0.78)) : '0',
      },
    ]
  })
  const [error, setError] = useState<string | null>(null)

  const selectedBranch = branches.find((b) => b.id === branchId) || branches[0]

  const addLine = () => {
    const usedIds = new Set(lines.map((l) => l.productId))
    const nextProd = activeProducts.find((p) => !usedIds.has(p.id)) || activeProducts[0]
    setLines((prev) => [
      ...prev,
      {
        uid: `ln-${Date.now()}-${prev.length}`,
        productId: nextProd?.id || '',
        quantity: '1',
        unitCost: nextProd ? String(Math.round(nextProd.price * 0.78)) : '0',
      },
    ])
  }

  const removeLine = (uid: string) => {
    setLines((prev) => (prev.length > 1 ? prev.filter((l) => l.uid !== uid) : prev))
  }

  const updateLine = (uid: string, patch: Partial<LineDraft>) => {
    setLines((prev) =>
      prev.map((l) => {
        if (l.uid !== uid) return l
        const updated = { ...l, ...patch }
        if (patch.productId && patch.productId !== l.productId) {
          const prod = activeProducts.find((p) => p.id === patch.productId)
          if (prod) updated.unitCost = String(Math.round(prod.price * 0.78))
        }
        return updated
      }),
    )
  }

  const parsedLines = lines.map((l) => {
    const qty = Number(l.quantity)
    const cost = Number(l.unitCost)
    const prod = activeProducts.find((p) => p.id === l.productId)
    return {
      ...l,
      prod,
      qty: Number.isFinite(qty) ? qty : 0,
      cost: Number.isFinite(cost) ? cost : 0,
      lineTotal: Number(((Number.isFinite(qty) ? qty : 0) * (Number.isFinite(cost) ? cost : 0)).toFixed(2)),
    }
  })

  const totalUnits = parsedLines.reduce((s, l) => s + Math.max(0, l.qty), 0)
  const grandTotal = parsedLines.reduce((s, l) => s + Math.max(0, l.lineTotal), 0)

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    setError(null)

    if (!selectedBranch) {
      setError('Select a receiving shop / branch.')
      return
    }
    if (!supplier.trim()) {
      setError('Supplier name is required.')
      return
    }
    if (parsedLines.length === 0) {
      setError('Add at least one product line to receive.')
      return
    }

    for (let i = 0; i < parsedLines.length; i += 1) {
      const line = parsedLines[i]
      if (!line.productId || !line.prod) {
        setError(`Row ${i + 1}: select a valid product.`)
        return
      }
      if (!Number.isInteger(line.qty) || line.qty <= 0) {
        setError(`Row ${i + 1} (${line.prod.name}): quantity must be a whole number greater than 0.`)
        return
      }
      if (line.cost < 0) {
        setError(`Row ${i + 1} (${line.prod.name}): unit cost cannot be negative.`)
        return
      }
    }

    const delivery = receiveDelivery({
      supplier,
      deliveryReference: deliveryReference.trim(),
      branchId: selectedBranch.id,
      branchName: selectedBranch.name,
      notes,
      actor: user?.fullName || 'Store Manager',
      lines: parsedLines.map((line) => ({
        productId: line.productId,
        quantity: line.qty,
        unitCost: line.cost,
      })),
    })

    navigate(`/inventory/deliveries/${delivery.id}`, {
      state: { justPosted: true },
    })
  }

  return (
    <div className="space-y-4 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link
            to="/inventory"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-divider/90 bg-surface text-ink-muted hover:text-ink hover:border-primary/40 transition shadow-2xs"
            aria-label="Back to Inventory"
          >
            <ArrowLeftIcon className="h-4.5 w-4.5" />
          </Link>
          <div>
            <h1 className="font-heading text-lg sm:text-xl font-bold text-ink">
              Receive Goods (Delivery / GRN)
            </h1>
            <p className="text-xs text-ink-muted">
              Record a multi-item supplier delivery with unit costs and post a Goods Received Note
            </p>
          </div>
        </div>

        <Link
          to="/catalogue/new"
          className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider/90 bg-surface px-3 text-xs font-semibold text-ink hover:border-primary/40 hover:text-primary transition"
        >
          <PlusIcon className="h-3.5 w-3.5" />
          <span>New Product</span>
        </Link>
      </div>

      {error && (
        <Alert variant="danger" onDismiss={() => setError(null)} className="text-sm">
          {error}
        </Alert>
      )}

      {activeProducts.length === 0 ? (
        <div className="rounded-xl border border-divider bg-surface p-8 text-center space-y-3">
          <p className="text-sm font-semibold text-ink">No active products in catalogue</p>
          <p className="text-xs text-ink-muted">Create a product first before receiving stock.</p>
          <Link
            to="/catalogue/new"
            className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-primary px-4 text-xs font-semibold text-on-primary"
          >
            <PlusIcon className="h-4 w-4" />
            <span>Add Product</span>
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left: Delivery Header + Line Items */}
          <div className="lg:col-span-8 space-y-4">
            {/* Delivery Metadata Card */}
            <div className="rounded-xl border border-divider/90 bg-surface p-4 sm:p-5 shadow-2xs space-y-4">
              <div className="flex items-center gap-2 pb-2 border-b border-divider/60">
                <BoxesIcon className="h-4.5 w-4.5 text-primary" />
                <h2 className="font-heading text-sm font-bold text-ink">Delivery Details</h2>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-ink" htmlFor="grn-supplier">
                    Supplier Name *
                  </label>
                  <input
                    id="grn-supplier"
                    type="text"
                    list="grn-saved-suppliers"
                    required
                    value={supplier}
                    onChange={(e) => setSupplier(e.target.value)}
                    placeholder="Select or type supplier name..."
                    className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
                  />
                  <datalist id="grn-saved-suppliers">
                    {suppliers.map((sup) => (
                      <option key={sup.id} value={sup.name} />
                    ))}
                  </datalist>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-ink" htmlFor="grn-ref">
                    Delivery Note / Invoice Ref
                  </label>
                  <input
                    id="grn-ref"
                    type="text"
                    value={deliveryReference}
                    onChange={(e) => setDeliveryReference(e.target.value)}
                    placeholder="e.g. DN-ATD-9042"
                    className="h-10 w-full rounded-lg border border-divider bg-surface px-3 font-mono text-sm text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-ink" htmlFor="grn-branch">
                    Receiving Shop *
                  </label>
                  <div className="relative">
                    <StoreIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-ink-muted" />
                    <select
                      id="grn-branch"
                      value={branchId}
                      onChange={(e) => setBranchId(e.target.value)}
                      className="h-10 w-full rounded-lg border border-divider bg-surface pl-9 pr-3 text-sm text-ink focus:border-primary focus:outline-none cursor-pointer"
                    >
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-ink" htmlFor="grn-notes">
                    Delivery Notes (Optional)
                  </label>
                  <input
                    id="grn-notes"
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="e.g. All boxes sealed, warranty cards verified"
                    className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
                  />
                </div>
              </div>
            </div>

            {/* Multi-Product Lines Card */}
            <div className="rounded-xl border border-divider/90 bg-surface p-4 sm:p-5 shadow-2xs space-y-3.5">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-divider/60">
                <div>
                  <h2 className="font-heading text-sm font-bold text-ink">
                    Received Products ({lines.length})
                  </h2>
                  <p className="text-xs text-ink-muted">
                    Add all products included in this shipment
                  </p>
                </div>
                <button
                  type="button"
                  onClick={addLine}
                  className="inline-flex items-center gap-1.5 h-8.5 rounded-lg bg-primary/10 px-3 text-xs font-semibold text-primary hover:bg-primary/15 transition cursor-pointer"
                >
                  <PlusIcon className="h-3.5 w-3.5" />
                  <span>Add Line</span>
                </button>
              </div>

              <div className="space-y-3">
                {parsedLines.map((line, index) => (
                  <div
                    key={line.uid}
                    className="rounded-xl border border-divider/80 bg-app/35 p-3 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2.5 min-w-0">
                        {line.prod && (
                          <ThumbnailImage
                            src={line.prod.image}
                            alt={line.prod.name}
                            className="h-9 w-9 rounded-lg border border-divider/70 shrink-0"
                          />
                        )}
                        <span className="text-xs font-bold text-ink-muted">Line #{index + 1}</span>
                      </div>
                      <button
                        type="button"
                        disabled={lines.length <= 1}
                        onClick={() => removeLine(line.uid)}
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg text-ink-muted hover:bg-rose-50 hover:text-rose-700 disabled:opacity-30 transition cursor-pointer"
                        aria-label={`Remove line ${index + 1}`}
                      >
                        <TrashIcon className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end">
                      <div className="sm:col-span-6 space-y-1">
                        <label className="text-[11px] font-semibold text-ink-muted">Product</label>
                        <select
                          value={line.productId}
                          onChange={(e) => updateLine(line.uid, { productId: e.target.value })}
                          className="h-9.5 w-full rounded-lg border border-divider bg-surface px-2.5 text-xs sm:text-sm text-ink focus:border-primary focus:outline-none cursor-pointer"
                        >
                          {activeProducts.map((p) => (
                            <option key={p.id} value={p.id}>
                              {p.name} ({p.sku})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="sm:col-span-2 space-y-1">
                        <label className="text-[11px] font-semibold text-ink-muted">Qty ({line.prod?.unit || 'Each'})</label>
                        <input
                          type="number"
                          min="1"
                          step="1"
                          required
                          value={line.quantity}
                          onChange={(e) => updateLine(line.uid, { quantity: e.target.value })}
                          className="h-9.5 w-full rounded-lg border border-divider bg-surface px-2.5 text-sm font-semibold tabular-nums text-ink focus:border-primary focus:outline-none"
                        />
                      </div>

                      <div className="sm:col-span-2 space-y-1">
                        <label className="text-[11px] font-semibold text-ink-muted">
                          Unit Cost ({currency})
                        </label>
                        <input
                          type="number"
                          min="0"
                          step="0.01"
                          required
                          value={line.unitCost}
                          onChange={(e) => updateLine(line.uid, { unitCost: e.target.value })}
                          className="h-9.5 w-full rounded-lg border border-divider bg-surface px-2.5 text-sm tabular-nums text-ink focus:border-primary focus:outline-none"
                        />
                      </div>

                      <div className="sm:col-span-2 text-right">
                        <p className="text-[11px] text-ink-muted">Line Total</p>
                        <p className="text-sm font-bold tabular-nums text-ink mt-1">
                          {currency} {formatMoney(Math.max(0, line.lineTotal))}
                        </p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Right: Live Summary & Post Action */}
          <div className="lg:col-span-4 rounded-xl border border-primary/20 bg-surface p-4 sm:p-5 shadow-2xs space-y-4 lg:sticky lg:top-4">
            <h2 className="font-heading text-sm font-bold text-ink">Delivery Summary</h2>

            <div className="space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-ink-muted">Receiving Shop</span>
                <span className="font-semibold text-ink">{selectedBranch?.name || '—'}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">Supplier</span>
                <span className="font-semibold text-ink truncate max-w-[180px]">
                  {supplier.trim() || '—'}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">Distinct Products</span>
                <span className="font-semibold tabular-nums text-ink">{new Set(lines.map((line) => line.productId).filter(Boolean)).size}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-ink-muted">Total Units</span>
                <span className="font-bold tabular-nums text-emerald-700">+{totalUnits}</span>
              </div>
              <div className="flex justify-between pt-2.5 border-t border-divider/70 text-sm">
                <span className="font-bold text-ink">Total Cost Value</span>
                <span className="font-heading font-extrabold tabular-nums text-primary">
                  {currency} {formatMoney(grandTotal)}
                </span>
              </div>
            </div>

            <div className="rounded-lg bg-emerald-50/70 border border-emerald-200/80 p-3 text-xs text-emerald-900">
              Posting immediately increments branch stock balances, makes products sellable at POS,
              and generates a printable GRN receipt.
            </div>

            <div className="flex flex-col gap-2 pt-1">
              <button
                type="submit"
                className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer shadow-2xs"
              >
                <CheckCircleIcon className="h-4 w-4" />
                <span>Post Delivery &amp; View Receipt</span>
              </button>
              <Link
                to="/inventory"
                className="inline-flex h-9.5 w-full items-center justify-center rounded-lg border border-divider bg-surface px-4 text-xs font-semibold text-ink hover:bg-app transition"
              >
                Cancel
              </Link>
            </div>
          </div>
        </form>
      )}
    </div>
  )
}

export default ReceiveDeliveryPage
