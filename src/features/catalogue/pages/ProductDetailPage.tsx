import { useContext, useEffect, useMemo, useState } from 'react'
import { AuthContext } from '../../auth/context/authContextDef'
import { LiveProductDetailView } from '../components/LiveProductDetailView'
import { Link, useNavigate, useParams } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import { Alert } from '../../../shared/ui/Alert'
import {
  ArrowLeftIcon,
  PlusIcon,
  RefreshCwIcon,
  StoreIcon,
  TagIcon,
  TrashIcon,
  XIcon,
} from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { can } from '../../auth/lib/permissions'
import { formatMoney } from '../../sales/data/mockSales'

function PencilSvg({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" aria-hidden="true" className={className}>
      <path strokeLinecap="round" strokeLinejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0 1 15.75 21H5.25A2.25 2.25 0 0 1 3 18.75V8.25A2.25 2.25 0 0 1 5.25 6H10" />
    </svg>
  )
}

function ArchiveSvg({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" aria-hidden="true" className={className}>
      <path strokeLinecap="round" strokeLinejoin="round" d="m20.25 7.5-.625 10.632a2.25 2.25 0 0 1-2.247 2.118H6.622a2.25 2.25 0 0 1-2.247-2.118L3.75 7.5M10 11.25h4M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125Z" />
    </svg>
  )
}

function formatMovementTime(raw: string): string {
  const parsed = Date.parse(raw)
  if (!Number.isFinite(parsed)) return raw
  return new Date(parsed).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function ProductDetailPage() {
  const auth = useContext(AuthContext)
  const token = auth?.session?.token
  const businessId = auth?.session?.activeBusiness.businessId
  if (token && businessId && businessId !== 'unassigned') {
    return <LiveProductDetailView />
  }
  return <LegacyProductDetailPage />
}

function LegacyProductDetailPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { session } = useAuth()
  const {
    catalogue = [],
    catalogueCategories = [],
    balances = [],
    movements = [],
    toggleProductStatus,
    deleteProduct,
  } = useWorkspaceData()

  const currency = session?.activeBusiness.currency || 'GHS'
  const branches = session?.activeBusiness.branches || []
  const canWrite = can(session?.activeBusiness.role, 'catalogue.write')

  const product = id ? catalogue.find((c) => c.id === id) : undefined
  const categoryRecord = product
    ? catalogueCategories.find((c) => c.name === product.category)
    : undefined

  const [confirmDelete, setConfirmDelete] = useState(false)
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'info' | 'warning'
    message: string
  } | null>(null)

  useEffect(() => {
    if (!confirmDelete) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setConfirmDelete(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [confirmDelete])

  const productBalances = useMemo(() => {
    if (!product) return []
    return balances.filter((b) => b.productId === product.id)
  }, [product, balances])

  const productMovements = useMemo(() => {
    if (!product) return []
    return movements.filter((m) => m.sku === product.sku).slice(0, 10)
  }, [product, movements])

  if (!product) {
    return (
      <div className="space-y-4 pb-10">
        <Alert variant="warning">Product not found.</Alert>
        <Link
          to="/catalogue"
          className="inline-flex items-center gap-1.5 h-9.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover transition"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          <span>Back to Catalogue</span>
        </Link>
      </div>
    )
  }

  const unitLabel = product.unit || 'Each'
  const inventoryValue = product.trackStock
    ? product.price * Math.max(0, product.stock)
    : 0
  const hasCost = product.costPrice !== undefined
  const unitProfit = hasCost ? product.price - product.costPrice! : null
  const marginPct =
    unitProfit !== null && product.price > 0 ? (unitProfit / product.price) * 100 : null

  const stockTone = !product.trackStock
    ? 'text-sky-700'
    : product.stock <= 0
      ? 'text-rose-700'
      : product.stock <= product.reorderThreshold
        ? 'text-amber-700'
        : 'text-emerald-700'

  const handleToggleStatus = () => {
    try {
      const next = toggleProductStatus(product.id)
      setFeedback({
        variant: next === 'Active' ? 'success' : 'info',
        message:
          next === 'Active'
            ? `Restored "${product.name}" to Active.`
            : `Retired "${product.name}". It is now hidden from POS checkout.`,
      })
    } catch (cause) {
      setFeedback({
        variant: 'warning',
        message: cause instanceof Error ? cause.message : 'Unable to update product status.',
      })
    }
  }

  const handleConfirmDelete = () => {
    try {
      deleteProduct(product.id)
      navigate('/catalogue', { state: { notice: `Deleted "${product.name}" from catalogue.` } })
    } catch (cause) {
      setFeedback({
        variant: 'warning',
        message: cause instanceof Error ? cause.message : 'Unable to delete product.',
      })
      setConfirmDelete(false)
    }
  }

  return (
    <div className="space-y-5 pb-10">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to="/catalogue"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition shadow-2xs"
            aria-label="Back to catalogue"
          >
            <ArrowLeftIcon className="h-4 w-4" />
          </Link>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-heading text-lg sm:text-xl font-bold text-ink truncate">
                {product.name}
              </h1>
              <span
                className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  product.status === 'Active'
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                    : 'bg-slate-100 text-slate-600 border border-slate-200'
                }`}
              >
                {product.status}
              </span>
            </div>
            <p className="text-xs text-ink-muted mt-0.5">
              {product.category} / {unitLabel} · SKU {product.sku}
            </p>
          </div>
        </div>

        {canWrite && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleToggleStatus}
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg border px-3 text-xs sm:text-sm font-semibold transition cursor-pointer ${
                product.status === 'Active'
                  ? 'border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100'
                  : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
              }`}
            >
              {product.status === 'Active' ? (
                <>
                  <ArchiveSvg className="h-3.5 w-3.5" />
                  <span>Retire</span>
                </>
              ) : (
                <>
                  <RefreshCwIcon className="h-3.5 w-3.5" />
                  <span>Restore</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-3 text-xs sm:text-sm font-semibold text-rose-700 hover:bg-rose-100 transition cursor-pointer"
            >
              <TrashIcon className="h-3.5 w-3.5" />
              <span>Delete</span>
            </button>
            <Link
              to={`/catalogue/${product.id}/edit`}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition"
            >
              <PencilSvg className="h-3.5 w-3.5" />
              <span>Edit Product</span>
            </Link>
          </div>
        )}
      </div>

      {feedback && (
        <Alert variant={feedback.variant} onDismiss={() => setFeedback(null)} className="text-sm">
          {feedback.message}
        </Alert>
      )}

      {/* 4 Compact Uniform White KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5">
          <p className="text-xs sm:text-sm font-bold text-black">Default Price</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-primary tabular-nums">
            {currency} {formatMoney(product.price)}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">Per {unitLabel.toLowerCase()}</p>
        </div>

        <div className="rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5">
          <p className="text-xs sm:text-sm font-bold text-black">Total Stock</p>
          <p className={`mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight tabular-nums ${stockTone}`}>
            {product.trackStock ? `${product.stock} ${unitLabel}` : 'Service'}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">
            {product.trackStock
              ? `Reorder alert ≤ ${product.reorderThreshold}`
              : 'Stock not tracked'}
          </p>
        </div>

        <div className="rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5">
          <p className="text-xs sm:text-sm font-bold text-black">Inventory Value</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-ink tabular-nums">
            {product.trackStock ? `${currency} ${formatMoney(inventoryValue)}` : '—'}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">At default selling price</p>
        </div>

        <div className="rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5">
          <p className="text-xs sm:text-sm font-bold text-black">
            {hasCost ? 'Unit Margin' : 'Shop Overrides'}
          </p>
          {hasCost && marginPct !== null && unitProfit !== null ? (
            <>
              <p
                className={`mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight tabular-nums ${
                  unitProfit < 0 ? 'text-rose-700' : 'text-emerald-700'
                }`}
              >
                {marginPct.toFixed(1)}%
              </p>
              <p className="mt-1 text-[11px] text-ink-muted tabular-nums">
                {unitProfit < 0 ? '-' : '+'}
                {currency} {formatMoney(Math.abs(unitProfit))} profit / unit
              </p>
            </>
          ) : (
            <>
              <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-indigo-700 tabular-nums">
                {Object.keys(product.branchPrices || {}).length}
              </p>
              <p className="mt-1 text-[11px] text-ink-muted">Custom shop prices</p>
            </>
          )}
        </div>
      </div>

      {/* Main 12-Column Detail Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left Column: Photo & Specifications */}
        <section className="lg:col-span-4 overflow-hidden rounded-xl border border-divider bg-surface shadow-2xs">
          <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
            <h2 className="text-sm font-bold text-ink">Product Overview</h2>
          </div>
          <div className="p-5 space-y-4">
            <div className="overflow-hidden rounded-xl border border-divider bg-app aspect-[4/3]">
              <img
                src={product.image}
                alt={product.name}
                className="h-full w-full object-cover"
              />
            </div>

            <dl className="divide-y divide-divider/60 text-xs">
              <div className="flex items-center justify-between gap-2 py-2.5">
                <dt className="text-ink-muted">SKU</dt>
                <dd className="font-mono font-semibold text-ink">{product.sku}</dd>
              </div>
              <div className="flex items-center justify-between gap-2 py-2.5">
                <dt className="text-ink-muted">Barcode</dt>
                <dd className="font-mono font-semibold text-ink">{product.barcode}</dd>
              </div>
              <div className="flex items-center justify-between gap-2 py-2.5">
                <dt className="text-ink-muted">Category</dt>
                <dd>
                  {categoryRecord ? (
                    <Link
                      to={`/catalogue/categories/${encodeURIComponent(categoryRecord.id)}`}
                      className="inline-flex items-center gap-1 font-semibold text-primary hover:underline"
                    >
                      <TagIcon className="h-3 w-3" />
                      <span>{product.category}</span>
                    </Link>
                  ) : (
                    <span className="font-semibold text-ink">{product.category}</span>
                  )}
                </dd>
              </div>
              <div className="flex items-center justify-between gap-2 py-2.5">
                <dt className="text-ink-muted">Selling Unit</dt>
                <dd className="font-semibold text-ink">{unitLabel}</dd>
              </div>
              <div className="flex items-center justify-between gap-2 py-2.5">
                <dt className="text-ink-muted">Inventory Tracking</dt>
                <dd className="font-semibold text-ink">
                  {product.trackStock ? 'Tracked' : 'Service (untracked)'}
                </dd>
              </div>
              {product.trackStock && (
                <div className="flex items-center justify-between gap-2 py-2.5">
                  <dt className="text-ink-muted">Low-Stock Alert</dt>
                  <dd className="font-semibold text-ink tabular-nums">
                    ≤ {product.reorderThreshold} {unitLabel}
                  </dd>
                </div>
              )}
              {hasCost && (
                <div className="flex items-center justify-between gap-2 py-2.5">
                  <dt className="text-ink-muted">Cost Price</dt>
                  <dd className="font-semibold text-ink tabular-nums">
                    {currency} {formatMoney(product.costPrice!)}
                  </dd>
                </div>
              )}
            </dl>
          </div>
        </section>

        {/* Right Column: Pricing, Stock by Shop & Movements */}
        <div className="lg:col-span-8 space-y-4">
          {/* Pricing & Branch Overrides */}
          <section className="overflow-hidden rounded-xl border border-divider bg-surface shadow-2xs">
            <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <h2 className="text-sm font-bold text-ink">Pricing &amp; Shop Overrides</h2>
            </div>
            <div className="p-5 space-y-3">
              {branches.length > 0 ? (
                <div className="rounded-xl border border-divider divide-y divide-divider/60">
                  {branches.map((branch) => {
                    const customPrice = product.branchPrices?.[branch.id]
                    const effectivePrice = customPrice ?? product.price
                    return (
                      <div
                        key={branch.id}
                        className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs sm:text-sm"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <StoreIcon className="h-4 w-4 text-ink-muted shrink-0" />
                          <span className="font-medium text-ink truncate">{branch.name}</span>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                              customPrice !== undefined
                                ? 'bg-indigo-50 text-indigo-700 border border-indigo-200/80'
                                : 'bg-app text-ink-muted border border-divider'
                            }`}
                          >
                            {customPrice !== undefined ? 'Custom' : 'Default'}
                          </span>
                          <span className="font-bold text-ink tabular-nums">
                            {currency} {formatMoney(effectivePrice)}
                          </span>
                        </div>
                      </div>
                    )
                  })}
                </div>
              ) : (
                <p className="text-xs text-ink-muted">
                  Default selling price: <strong className="text-ink">{currency} {formatMoney(product.price)}</strong>
                </p>
              )}
            </div>
          </section>

          {/* Stock by Shop */}
          {product.trackStock && (
            <section className="overflow-hidden rounded-xl border border-divider bg-surface shadow-2xs">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-gray-200/80 px-5 py-3.5 border-b border-divider">
                <h2 className="text-sm font-bold text-ink">Stock by Shop</h2>
                <div className="flex items-center gap-2">
                  <Link
                    to="/inventory/receive"
                    className="inline-flex h-7.5 items-center gap-1 rounded-lg bg-emerald-50 border border-emerald-200/80 px-2.5 text-[11px] font-semibold text-emerald-700 hover:bg-emerald-100 transition"
                  >
                    <PlusIcon className="h-3 w-3" />
                    <span>Receive Stock</span>
                  </Link>
                  <Link
                    to="/inventory/adjust"
                    className="inline-flex h-7.5 items-center rounded-lg bg-amber-50 border border-amber-200/80 px-2.5 text-[11px] font-semibold text-amber-800 hover:bg-amber-100 transition"
                  >
                    Adjust Stock
                  </Link>
                </div>
              </div>

              <div className="p-5">
                {productBalances.length === 0 ? (
                  <p className="text-xs text-ink-muted">No shop stock records found yet.</p>
                ) : (
                  <div className="rounded-xl border border-divider divide-y divide-divider/60">
                    {productBalances.map((bal) => {
                      const isOut = bal.onHand <= 0
                      const isLow = !isOut && bal.onHand <= bal.reorder
                      return (
                        <div
                          key={bal.id}
                          className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs sm:text-sm"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <StoreIcon className="h-4 w-4 text-ink-muted shrink-0" />
                            <span className="font-medium text-ink truncate">{bal.branchName}</span>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            {isOut ? (
                              <span className="rounded-full bg-rose-50 border border-rose-200/80 px-2 py-0.5 text-[10px] font-semibold text-rose-700">
                                Out of stock
                              </span>
                            ) : isLow ? (
                              <span className="rounded-full bg-amber-50 border border-amber-200/80 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                                Low stock
                              </span>
                            ) : (
                              <span className="rounded-full bg-emerald-50 border border-emerald-200/80 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">
                                Healthy
                              </span>
                            )}
                            <span className="font-bold text-ink tabular-nums">
                              {bal.onHand} {unitLabel}
                            </span>
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Recent Stock Movements */}
          <section className="overflow-hidden rounded-xl border border-divider bg-surface shadow-2xs">
            <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <h2 className="text-sm font-bold text-ink">Recent Stock Movements</h2>
            </div>

            <div className="p-5">
              {productMovements.length === 0 ? (
                <p className="text-xs text-ink-muted">No stock movements recorded for this product yet.</p>
              ) : (
                <div className="rounded-xl border border-divider divide-y divide-divider/60">
                  {productMovements.map((m) => (
                    <div
                      key={m.ref}
                      className="flex items-center justify-between gap-3 px-4 py-2.5 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-ink truncate">
                          {m.type} · {m.branchName}
                        </p>
                        <p className="text-[11px] text-ink-muted truncate">
                          {m.actor} · {formatMovementTime(m.time)}
                        </p>
                      </div>
                      <div className="text-right shrink-0">
                        <p
                          className={`font-bold tabular-nums ${
                            m.qtyChange > 0 ? 'text-emerald-700' : 'text-rose-700'
                          }`}
                        >
                          {m.qtyChange > 0 ? `+${m.qtyChange}` : m.qtyChange} {unitLabel}
                        </p>
                        <p className="text-[11px] text-ink-muted tabular-nums">
                          Bal: {m.balanceAfter}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>
        </div>
      </div>

      {/* Delete Confirmation Dialog */}
      {confirmDelete && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
          onClick={() => setConfirmDelete(false)}
        >
          <div
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="delete-product-detail-title"
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-xl border border-divider bg-surface shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3 border-b border-divider bg-gray-200/80 px-5 py-3.5">
              <h2 id="delete-product-detail-title" className="font-heading text-sm font-bold text-ink">
                Delete Product
              </h2>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                aria-label="Close dialog"
                className="flex h-7 w-7 items-center justify-center rounded-lg bg-surface border border-divider text-ink-muted hover:text-ink cursor-pointer"
              >
                <XIcon className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="p-5 space-y-2 text-xs sm:text-sm text-ink">
              <p>
                Permanently remove <strong>{product.name}</strong> ({product.sku}) from your catalogue?
              </p>
              <p className="text-xs text-ink-muted">
                Past receipts and historical sales reports remain intact.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-divider bg-app/40 px-5 py-3">
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="h-9 rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 text-xs font-semibold text-white hover:bg-rose-700 transition cursor-pointer"
              >
                <TrashIcon className="h-3.5 w-3.5" />
                <span>Delete Product</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default ProductDetailPage
