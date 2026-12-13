import { useContext, useMemo, useState } from 'react'
import { Link, useParams } from 'react-router'
import { AuthContext } from '../../auth/context/authContextDef'
import { LiveStockBalanceDetailView } from '../components/LiveStockBalanceDetailView'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import type { StockMovementRow } from '../../../app/context/workspaceDataDef'
import { Alert } from '../../../shared/ui/Alert'
import { TablePagination } from '../../../shared/ui/TablePagination'
import {
  ArrowLeftIcon,
  ArrowRightLeftIcon,
  EyeIcon,
  PlusIcon,
  SlidersIcon,
  StoreIcon,
  TagIcon,
} from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { can } from '../../auth/lib/permissions'
import { canonicalBranchId } from '../../branches/lib/archive'
import { formatMoney } from '../../sales/data/mockSales'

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

function movementTypeTone(type: StockMovementRow['type']) {
  switch (type) {
    case 'Received':
    case 'Opening Stock':
      return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
    case 'Sale':
      return 'bg-sky-50 text-sky-800 border border-sky-200/80'
    case 'Refund':
      return 'bg-indigo-50 text-indigo-800 border border-indigo-200/80'
    case 'Transfer':
      return 'bg-violet-50 text-violet-800 border border-violet-200/80'
    case 'Damaged':
      return 'bg-rose-50 text-rose-700 border border-rose-200/80'
    default:
      return 'bg-amber-50 text-amber-800 border border-amber-200/80'
  }
}

export function StockBalanceDetailPage() {
  const auth = useContext(AuthContext)
  const token = auth?.session?.token
  const businessId = auth?.session?.activeBusiness?.businessId
  if (token && businessId && businessId !== 'unassigned') {
    return <LiveStockBalanceDetailView />
  }
  return <LegacyStockBalanceDetailPage />
}

function LegacyStockBalanceDetailPage() {
  const { id } = useParams<{ id: string }>()
  const decodedId = id ? decodeURIComponent(id) : undefined
  const { session } = useAuth()
  const {
    balances = [],
    catalogue = [],
    catalogueCategories = [],
    movements = [],
    deliveries = [],
  } = useWorkspaceData()

  const currency = session?.activeBusiness.currency || 'GHS'
  const role = session?.activeBusiness.role
  const canReceive = can(role, 'stock.receive')
  const canPrepare = can(role, 'stock.prepare')
  const canTransfer = can(role, 'transfer')

  const [movPage, setMovPage] = useState(1)
  const [movPageSize, setMovPageSize] = useState(8)

  const balance = decodedId ? balances.find((b) => b.id === decodedId) : undefined

  const product = useMemo(() => {
    if (!balance) return undefined
    return catalogue.find(
      (p) => (balance.productId && p.id === balance.productId) || p.sku === balance.sku,
    )
  }, [balance, catalogue])

  const categoryRecord = product
    ? catalogueCategories.find((c) => c.name === product.category)
    : undefined

  const siblingBalances = useMemo(() => {
    if (!balance) return []
    return balances.filter(
      (b) =>
        (balance.productId && b.productId === balance.productId) || b.sku === balance.sku,
    )
  }, [balance, balances])

  const shopMovements = useMemo(() => {
    if (!balance) return []
    const targetBranch = canonicalBranchId(balance.branchId)
    return movements.filter(
      (m) => m.sku === balance.sku && canonicalBranchId(m.branchId) === targetBranch,
    )
  }, [balance, movements])

  const shopDeliveries = useMemo(() => {
    if (!balance) return []
    const targetBranch = canonicalBranchId(balance.branchId)
    return deliveries
      .filter((d) => canonicalBranchId(d.branchId) === targetBranch)
      .map((d) => {
        const line = d.lines.find(
          (l) =>
            (balance.productId && l.productId === balance.productId) || l.sku === balance.sku,
        )
        return line ? { delivery: d, line } : null
      })
      .filter((entry): entry is NonNullable<typeof entry> => entry !== null)
  }, [balance, deliveries])

  if (!balance) {
    return (
      <div className="space-y-4 pb-10">
        <Alert variant="warning">Stock balance record was not found.</Alert>
        <Link
          to="/inventory"
          className="inline-flex items-center gap-1.5 h-9.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover transition"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          <span>Back to Stock Counts</span>
        </Link>
      </div>
    )
  }

  const unitLabel = balance.unit || product?.unit || 'Each'
  const effectivePrice = product
    ? product.branchPrices?.[balance.branchId] ?? product.price
    : undefined
  const shopStockValue =
    effectivePrice !== undefined ? effectivePrice * Math.max(0, balance.onHand) : undefined
  const allShopTotal = siblingBalances.reduce((sum, b) => sum + Math.max(0, b.onHand), 0)
  const otherShops = siblingBalances.filter((b) => b.id !== balance.id)

  const statusMeta =
    balance.onHand < 0
      ? { label: 'Negative', pill: 'bg-rose-100 text-rose-800 border border-rose-200', valueTone: 'text-rose-700' }
      : balance.onHand === 0
        ? { label: 'Out of Stock', pill: 'bg-rose-50 text-rose-700 border border-rose-200/80', valueTone: 'text-rose-700' }
        : balance.onHand <= balance.reorder
          ? { label: 'Low Stock', pill: 'bg-amber-50 text-amber-800 border border-amber-200/80', valueTone: 'text-amber-700' }
          : { label: 'Healthy', pill: 'bg-emerald-50 text-emerald-800 border border-emerald-200/80', valueTone: 'text-emerald-700' }

  const movTotalPages = Math.max(1, Math.ceil(shopMovements.length / movPageSize))
  const safeMovPage = Math.min(movPage, movTotalPages)
  const paginatedMovements = shopMovements.slice(
    (safeMovPage - 1) * movPageSize,
    safeMovPage * movPageSize,
  )

  return (
    <div className="space-y-5 pb-10">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to="/inventory"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition shadow-2xs"
            aria-label="Back to stock counts"
          >
            <ArrowLeftIcon className="h-4 w-4" />
          </Link>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-heading text-lg sm:text-xl font-bold text-ink truncate">
                {balance.productName}
              </h1>
              <span
                className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusMeta.pill}`}
              >
                {statusMeta.label}
              </span>
            </div>
            <p className="text-xs text-ink-muted mt-0.5">
              {balance.branchName} · SKU {balance.sku}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {product && (
            <Link
              to={`/catalogue/${product.id}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-divider bg-surface px-3 text-xs sm:text-sm font-medium text-ink hover:border-primary/40 hover:text-primary transition"
            >
              <EyeIcon className="h-3.5 w-3.5 text-ink-muted" />
              <span>View Product</span>
            </Link>
          )}
          {canTransfer && otherShops.length > 0 && (
            <Link
              to="/inventory/transfers/new"
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-violet-200 bg-violet-50 px-3 text-xs sm:text-sm font-semibold text-violet-700 hover:bg-violet-100 transition"
            >
              <ArrowRightLeftIcon className="h-3.5 w-3.5" />
              <span>Transfer</span>
            </Link>
          )}
          {canPrepare && (
            <Link
              to={`/inventory/adjust?item=${encodeURIComponent(balance.id)}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-amber-200 bg-amber-50 px-3 text-xs sm:text-sm font-semibold text-amber-800 hover:bg-amber-100 transition"
            >
              <SlidersIcon className="h-3.5 w-3.5" />
              <span>Adjust Stock</span>
            </Link>
          )}
          {canReceive && (
            <Link
              to={`/inventory/receive?item=${encodeURIComponent(balance.id)}`}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition"
            >
              <PlusIcon className="h-4 w-4" />
              <span>Receive Goods</span>
            </Link>
          )}
        </div>
      </div>

      {/* 4 Compact Uniform White KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5">
          <p className="text-xs sm:text-sm font-bold text-black">On Hand</p>
          <p
            className={`mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight tabular-nums ${statusMeta.valueTone}`}
          >
            {balance.onHand} {unitLabel}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted truncate">{balance.branchName}</p>
        </div>

        <div className="rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5">
          <p className="text-xs sm:text-sm font-bold text-black">Reorder Point</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-ink tabular-nums">
            ≤ {balance.reorder} {unitLabel}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">Low-stock alert level</p>
        </div>

        <div className="rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5">
          <p className="text-xs sm:text-sm font-bold text-black">Shop Stock Value</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-primary tabular-nums">
            {shopStockValue !== undefined ? `${currency} ${formatMoney(shopStockValue)}` : '—'}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">
            {effectivePrice !== undefined
              ? `At ${currency} ${formatMoney(effectivePrice)} / ${unitLabel.toLowerCase()}`
              : 'Valuation unavailable'}
          </p>
        </div>

        <div className="rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5">
          <p className="text-xs sm:text-sm font-bold text-black">All-Shop Total</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-indigo-700 tabular-nums">
            {allShopTotal} {unitLabel}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">
            Across {siblingBalances.length} shop{siblingBalances.length === 1 ? '' : 's'}
          </p>
        </div>
      </div>

      {/* Main 12-Column Detail Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left Column: Stock Details + Other Shops */}
        <div className="lg:col-span-4 space-y-4">
          <section className="overflow-hidden rounded-xl border border-divider bg-surface shadow-2xs">
            <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <h2 className="text-sm font-bold text-ink">Balance Details</h2>
            </div>
            <div className="p-5 space-y-4">
              <div className="overflow-hidden rounded-xl border border-divider bg-app aspect-[4/3]">
                <img
                  src={balance.image}
                  alt={balance.productName}
                  className="h-full w-full object-cover"
                />
              </div>

              <dl className="divide-y divide-divider/60 text-xs">
                <div className="flex items-center justify-between gap-2 py-2.5">
                  <dt className="text-ink-muted">Shop</dt>
                  <dd className="font-semibold text-ink">{balance.branchName}</dd>
                </div>
                <div className="flex items-center justify-between gap-2 py-2.5">
                  <dt className="text-ink-muted">SKU</dt>
                  <dd className="font-mono font-semibold text-ink">{balance.sku}</dd>
                </div>
                {product?.barcode && (
                  <div className="flex items-center justify-between gap-2 py-2.5">
                    <dt className="text-ink-muted">Barcode</dt>
                    <dd className="font-mono font-semibold text-ink">{product.barcode}</dd>
                  </div>
                )}
                {product?.category && (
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
                )}
                <div className="flex items-center justify-between gap-2 py-2.5">
                  <dt className="text-ink-muted">Selling Unit</dt>
                  <dd className="font-semibold text-ink">{unitLabel}</dd>
                </div>
                {effectivePrice !== undefined && (
                  <div className="flex items-center justify-between gap-2 py-2.5">
                    <dt className="text-ink-muted">Shop Price</dt>
                    <dd className="font-semibold text-ink tabular-nums">
                      {currency} {formatMoney(effectivePrice)}
                    </dd>
                  </div>
                )}
                <div className="flex items-center justify-between gap-2 py-2.5">
                  <dt className="text-ink-muted">Ledger Revision</dt>
                  <dd className="font-mono font-semibold text-ink-muted">Rev #{balance.revision}</dd>
                </div>
              </dl>
            </div>
          </section>

          {otherShops.length > 0 && (
            <section className="overflow-hidden rounded-xl border border-divider bg-surface shadow-2xs">
              <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
                <h2 className="text-sm font-bold text-ink">Other Shops</h2>
              </div>
              <div className="p-4">
                <div className="rounded-xl border border-divider divide-y divide-divider/60">
                  {otherShops.map((other) => (
                    <Link
                      key={other.id}
                      to={`/inventory/balances/${encodeURIComponent(other.id)}`}
                      className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs hover:bg-app/50 transition"
                    >
                      <span className="inline-flex items-center gap-2 font-medium text-ink truncate">
                        <StoreIcon className="h-3.5 w-3.5 text-ink-muted shrink-0" />
                        <span className="truncate">{other.branchName}</span>
                      </span>
                      <span
                        className={`font-bold tabular-nums shrink-0 ${
                          other.onHand <= 0
                            ? 'text-rose-700'
                            : other.onHand <= other.reorder
                              ? 'text-amber-700'
                              : 'text-emerald-700'
                        }`}
                      >
                        {other.onHand} {unitLabel}
                      </span>
                    </Link>
                  ))}
                </div>
              </div>
            </section>
          )}
        </div>

        {/* Right Column: Shop Movement Ledger + Related Deliveries */}
        <div className="lg:col-span-8 space-y-4">
          <section className="overflow-hidden rounded-xl border border-divider bg-surface shadow-2xs">
            <div className="flex items-center justify-between gap-2 bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <div>
                <h2 className="text-sm font-bold text-ink">Shop Movement History</h2>
                <p className="text-xs text-ink-muted">
                  Every recorded stock change for this item at {balance.branchName}
                </p>
              </div>
              <span className="rounded-full bg-surface border border-divider px-2.5 py-0.5 text-[11px] font-bold text-ink tabular-nums">
                {shopMovements.length}
              </span>
            </div>

            {paginatedMovements.length === 0 ? (
              <div className="p-8 text-center text-xs text-ink-muted">
                No movements recorded at {balance.branchName} for this item yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[560px] text-left text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                      <th className="py-2.5 px-4">Reference &amp; Note</th>
                      <th className="py-2.5 px-3">Type</th>
                      <th className="py-2.5 px-3">Actor / When</th>
                      <th className="py-2.5 px-3 text-right">Change</th>
                      <th className="py-2.5 px-4 text-right">Balance</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-divider/60">
                    {paginatedMovements.map((m) => (
                      <tr key={m.ref} className="hover:bg-app/40 transition-colors">
                        <td className="py-3 px-4">
                          <div className="font-mono text-xs font-semibold text-ink">{m.ref}</div>
                          {m.note && (
                            <div className="text-[11px] text-ink-muted truncate max-w-[220px]">
                              {m.note}
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${movementTypeTone(
                              m.type,
                            )}`}
                          >
                            {m.type}
                          </span>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <div className="text-xs font-medium text-ink">{m.actor}</div>
                          <div className="text-[11px] text-ink-muted tabular-nums">
                            {formatMovementTime(m.time)}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-right font-heading font-extrabold tabular-nums whitespace-nowrap">
                          <span className={m.qtyChange > 0 ? 'text-emerald-700' : 'text-rose-700'}>
                            {m.qtyChange > 0 ? `+${m.qtyChange}` : m.qtyChange}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-semibold text-ink tabular-nums whitespace-nowrap">
                          {m.balanceAfter} {unitLabel}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {shopMovements.length > movPageSize && (
              <TablePagination
                currentPage={safeMovPage}
                totalItems={shopMovements.length}
                pageSize={movPageSize}
                onPageChange={setMovPage}
                onPageSizeChange={(next) => {
                  setMovPageSize(next)
                  setMovPage(1)
                }}
                itemLabel="movements"
                pageSizeOptions={[8, 16, 32]}
              />
            )}
          </section>

          {/* Related Posted Deliveries */}
          <section className="overflow-hidden rounded-xl border border-divider bg-surface shadow-2xs">
            <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <h2 className="text-sm font-bold text-ink">Posted Deliveries (GRN)</h2>
              <p className="text-xs text-ink-muted">
                Supplier deliveries that restocked this item at {balance.branchName}
              </p>
            </div>
            <div className="p-5">
              {shopDeliveries.length === 0 ? (
                <p className="text-xs text-ink-muted">
                  No posted supplier deliveries include this product at {balance.branchName}.
                </p>
              ) : (
                <div className="rounded-xl border border-divider divide-y divide-divider/60">
                  {shopDeliveries.map(({ delivery, line }) => (
                    <div
                      key={delivery.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-mono font-bold text-ink">{delivery.id}</p>
                        <p className="text-ink-muted truncate">
                          {delivery.supplier} · {formatMovementTime(delivery.receivedAt)}
                        </p>
                      </div>
                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-right tabular-nums">
                          <p className="font-bold text-emerald-700">
                            +{line.quantity} {line.unit || unitLabel}
                          </p>
                          <p className="text-[11px] text-ink-muted">
                            {delivery.currency || currency} {formatMoney(line.unitCost)} / unit
                          </p>
                        </div>
                        <Link
                          to={`/inventory/deliveries/${delivery.id}`}
                          title={`View ${delivery.id}`}
                          aria-label={`View ${delivery.id}`}
                          className="inline-flex h-7.5 w-7.5 items-center justify-center rounded-lg border border-sky-200/80 bg-sky-50 text-sky-700 hover:bg-sky-100 transition"
                        >
                          <EyeIcon className="h-3.5 w-3.5" />
                        </Link>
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

export default StockBalanceDetailPage
