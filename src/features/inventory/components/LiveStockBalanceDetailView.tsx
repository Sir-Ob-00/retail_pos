import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router'
import { useAuth } from '../../auth/context/useAuth'
import { formatMinorMoney } from '../../catalogue/api/catalogueApi'
import {
  getInventoryBalance,
  type LiveMovementType,
  type LiveStockBalanceDetail,
  type LiveStockState,
} from '../api/inventoryApi'
import { extractErrorMessage } from '../../../shared/api/httpClient'
import { Alert } from '../../../shared/ui/Alert'
import { ArrowLeftIcon, PlusIcon } from '../../../shared/ui/icons'

function stockStateTone(state: LiveStockState): string {
  switch (state) {
    case 'negative':
      return 'bg-rose-50 text-rose-800 border border-rose-200/80'
    case 'low':
      return 'bg-amber-50 text-amber-900 border border-amber-200/80'
    case 'uninitialized':
      return 'bg-sky-50 text-sky-800 border border-sky-200/80'
    case 'ok':
      return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
    default:
      return 'bg-app text-ink-muted border border-divider'
  }
}

function stockStateLabel(state: LiveStockState): string {
  switch (state) {
    case 'negative':
      return 'Negative'
    case 'low':
      return 'Low stock'
    case 'uninitialized':
      return 'Uninitialized'
    case 'ok':
      return 'Healthy'
    default:
      return 'Untracked'
  }
}

function movementTone(type: LiveMovementType): string {
  switch (type) {
    case 'receipt':
    case 'opening':
      return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
    case 'sale':
      return 'bg-sky-50 text-sky-800 border border-sky-200/80'
    case 'refund':
      return 'bg-indigo-50 text-indigo-800 border border-indigo-200/80'
    case 'transfer_in':
    case 'transfer_out':
      return 'bg-violet-50 text-violet-800 border border-violet-200/80'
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

export function LiveStockBalanceDetailView() {
  const { id } = useParams<{ id: string }>()
  const balanceId = id ? decodeURIComponent(id) : ''
  const { session } = useAuth()

  const token = session?.token || ''
  const businessId = session?.activeBusiness.businessId || ''
  const currency = session?.activeBusiness.currency || 'GHS'
  const currencyExponent = session?.activeBusiness.currencyExponent ?? 2
  const restricted = Boolean(session?.subscription?.restricted)
  const role = session?.activeBusiness.role
  const capabilities = session?.activeBusiness.capabilities ?? []
  const canReceive =
    !restricted &&
    (capabilities.includes('inventory.receive') ||
      capabilities.includes('inventory.write') ||
      role === 'business_owner' ||
      role === 'branch_manager' ||
      role === 'sales_person' ||
      role === 'stockkeeper' ||
      role === 'platform_operator')

  const [detail, setDetail] = useState<LiveStockBalanceDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [refreshTick, setRefreshTick] = useState(0)

  useEffect(() => {
    if (!token || !businessId || !balanceId) return
    const controller = new AbortController()
    void (async () => {
      try {
        const res = await getInventoryBalance(token, businessId, balanceId, controller.signal)
        if (controller.signal.aborted) return
        setDetail(res)
        setError(null)
      } catch (err) {
        if (!controller.signal.aborted) {
          setError(extractErrorMessage(err, 'Unable to load stock balance details.'))
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false)
      }
    })()
    return () => controller.abort()
  }, [token, businessId, balanceId, refreshTick])

  if (loading) {
    return (
      <div className="rounded-xl border border-divider bg-surface p-10 text-center text-sm text-ink-muted">
        Loading stock balance...
      </div>
    )
  }

  if (error || !detail) {
    return (
      <div className="space-y-4 pb-10">
        <Alert variant="danger">{error || 'Stock balance not found.'}</Alert>
        <Link
          to="/inventory"
          className="inline-flex items-center gap-1.5 h-9.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          <span>Back to Inventory</span>
        </Link>
      </div>
    )
  }

  return (
    <div className="space-y-5 pb-10">
      {/* Top Bar */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="space-y-1">
          <Link
            to="/inventory"
            className="inline-flex items-center gap-1 text-xs font-medium text-ink-muted hover:text-primary"
          >
            <ArrowLeftIcon className="h-3.5 w-3.5" />
            <span>Back to Inventory</span>
          </Link>
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-xl font-semibold text-ink tracking-tight">
              {detail.product.name}
            </h1>
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${stockStateTone(detail.stockState)}`}
            >
              {stockStateLabel(detail.stockState)}
            </span>
          </div>
          <p className="text-sm text-ink-muted">
            {detail.product.sku ? `SKU ${detail.product.sku} · ` : ''}{detail.branch.name} ·{' '}
            {detail.product.category?.name || 'Uncategorized'} · Unit: {detail.product.unitName}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setLoading(true)
              setRefreshTick((n) => n + 1)
            }}
            className="inline-flex items-center h-9.5 rounded-lg border border-divider bg-surface px-3.5 text-sm font-medium text-ink hover:bg-app cursor-pointer"
          >
            Refresh
          </button>
          <Link
            to={`/catalogue/${encodeURIComponent(detail.product.id)}`}
            className="inline-flex items-center h-9.5 rounded-lg border border-divider bg-surface px-3.5 text-sm font-medium text-ink hover:bg-app"
          >
            View Product
          </Link>
          {canReceive && detail.product.trackStock && detail.product.status === 'active' && (
            <Link
              to={`/inventory/receive?branchId=${encodeURIComponent(detail.branch.id)}&productId=${encodeURIComponent(detail.product.id)}`}
              className="inline-flex items-center gap-1.5 h-9.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary shadow-sm hover:opacity-95"
            >
              <PlusIcon className="h-4 w-4" />
              <span>Receive Stock</span>
            </Link>
          )}
        </div>
      </div>

      {/* Balance Snapshot */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-divider bg-surface p-4">
          <div className="text-xs font-medium text-ink-muted">On Hand</div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-ink">
            {detail.onHand}{' '}
            <span className="text-sm font-normal text-ink-muted">{detail.product.unitName}</span>
          </div>
        </div>
        <div className="rounded-xl border border-divider bg-surface p-4">
          <div className="text-xs font-medium text-ink-muted">Reorder Threshold</div>
          <div className="mt-1 text-2xl font-bold tabular-nums text-ink">
            {detail.reorderThreshold}
          </div>
        </div>
        <div className="rounded-xl border border-divider bg-surface p-4">
          <div className="text-xs font-medium text-ink-muted">Initialized</div>
          <div className="mt-1 text-base font-semibold text-ink">
            {detail.initialized ? 'Yes' : 'Not yet'}
          </div>
          <div className="text-xs text-ink-muted">Revision #{detail.revision}</div>
        </div>
        <div className="rounded-xl border border-divider bg-surface p-4">
          <div className="text-xs font-medium text-ink-muted">Last Updated</div>
          <div className="mt-1 text-sm font-semibold text-ink">
            {formatDateTime(detail.updatedAt)}
          </div>
          <div className="text-xs text-ink-muted capitalize">
            Product: {detail.product.status}
          </div>
        </div>
      </div>

      {/* Recent Movements (latest 20) */}
      <div className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-divider px-4 py-3">
          <div>
            <h2 className="text-sm font-semibold text-ink">Recent Movements (Latest 20)</h2>
            <p className="text-xs text-ink-muted">
              Balances only change through posted stock movements.
            </p>
          </div>
          <Link
            to={`/inventory?tab=movements&branchId=${encodeURIComponent(detail.branch.id)}&productId=${encodeURIComponent(detail.product.id)}`}
            className="rounded-lg border border-divider bg-app px-3 py-1.5 text-xs font-semibold text-ink hover:border-primary hover:text-primary"
          >
            View full movement ledger
          </Link>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full divide-y divide-divider text-sm">
            <thead className="bg-app/70 text-left text-xs font-semibold uppercase tracking-wider text-ink-muted">
              <tr>
                <th className="px-4 py-3">Occurred</th>
                <th className="px-4 py-3">Type</th>
                <th className="px-4 py-3 text-right">Qty</th>
                <th className="px-4 py-3 text-right">Balance After</th>
                <th className="px-4 py-3 text-right">Unit Cost</th>
                <th className="px-4 py-3">Reference</th>
                <th className="px-4 py-3">Actor</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider">
              {detail.recentMovements.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-ink-muted">
                    No stock movements recorded yet for this product at {detail.branch.name}.
                  </td>
                </tr>
              ) : (
                detail.recentMovements.map((mv) => (
                  <tr key={mv.id} className="hover:bg-app/40">
                    <td className="px-4 py-3 text-xs text-ink-muted whitespace-nowrap">
                      {formatDateTime(mv.occurredAt)}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${movementTone(mv.type)}`}
                      >
                        {mv.type.replace('_', ' ')}
                      </span>
                    </td>
                    <td
                      className={`px-4 py-3 text-right font-semibold tabular-nums ${
                        mv.quantity >= 0 ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {mv.quantity > 0 ? `+${mv.quantity}` : mv.quantity}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-ink">
                      {mv.balanceAfter}
                    </td>
                    <td className="px-4 py-3 text-right tabular-nums text-ink-muted">
                      {mv.unitCostMinor !== null
                        ? formatMinorMoney(mv.unitCostMinor, currency, currencyExponent)
                        : '—'}
                    </td>
                    <td className="px-4 py-3 text-xs">
                      {mv.source.type === 'goods_receipt' ? (
                        <Link
                          to={`/inventory/deliveries/${encodeURIComponent(mv.source.id)}`}
                          className="font-medium text-primary hover:underline"
                        >
                          {mv.reference || mv.source.id}
                        </Link>
                      ) : (
                        <span className="text-ink-muted">{mv.reference || '—'}</span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-ink-muted">
                      {mv.actor?.name || 'System'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}
