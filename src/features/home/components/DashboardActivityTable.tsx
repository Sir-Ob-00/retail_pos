import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { extractErrorMessage } from '../../../shared/api/httpClient'
import { useDebouncedValue } from '../../../shared/hooks/useAllPages'
import { formatDateTime, formatMinor } from '../../../shared/lib/money'
import { Alert } from '../../../shared/ui/Alert'
import { SearchIcon } from '../../../shared/ui/icons'
import type { LiveCustomer } from '../../customers/api/customersApi'
import type { LiveStockBalance, LiveStockMovement } from '../../inventory/api/inventoryApi'
import type { LiveShiftSummary } from '../../pos/api/tillsAndShiftsApi'
import type { LiveSale } from '../../sales/api/posSalesApi'
import {
  getBusinessDashboardActivity,
  type DashboardActivityItem,
  type DashboardActivityTab,
} from '../api/dashboardApi'

const TABS: { key: DashboardActivityTab; label: string; search: string }[] = [
  { key: 'sales', label: 'Recent Sales', search: 'Receipt, customer, product…' },
  { key: 'low_stock', label: 'Low Stock', search: 'Name, SKU or barcode…' },
  { key: 'movements', label: 'Stock Movements', search: 'Reference, product or SKU…' },
  { key: 'shifts', label: 'Shifts', search: 'Cashier or till…' },
  { key: 'customers', label: 'Customers', search: 'Name, phone or email…' },
]

interface Column {
  header: string
  align?: 'right'
  cell: (item: DashboardActivityItem) => ReactNode
}

function columnsFor(tab: DashboardActivityTab, currency: string): Column[] {
  const money = (minor: number | null | undefined) => formatMinor(minor ?? 0, currency)
  switch (tab) {
    case 'sales':
      return [
        {
          header: 'Receipt',
          cell: (i) => {
            const s = i as unknown as LiveSale
            return (
              <Link to={`/sales?search=${encodeURIComponent(s.receiptNumber)}`} className="font-mono font-semibold text-primary hover:underline">
                {s.receiptNumber}
              </Link>
            )
          },
        },
        { header: 'Branch', cell: (i) => (i as unknown as LiveSale).branch?.name },
        { header: 'Cashier', cell: (i) => (i as unknown as LiveSale).cashier?.name },
        { header: 'When', cell: (i) => formatDateTime((i as unknown as LiveSale).completedAt) },
        { header: 'Total', align: 'right', cell: (i) => money((i as unknown as LiveSale).totalMinor) },
      ]
    case 'low_stock':
      return [
        { header: 'Product', cell: (i) => (i as unknown as LiveStockBalance).product?.name },
        { header: 'SKU', cell: (i) => (i as unknown as LiveStockBalance).product?.sku },
        { header: 'Branch', cell: (i) => (i as unknown as LiveStockBalance).branch?.name },
        { header: 'Reorder At', align: 'right', cell: (i) => (i as unknown as LiveStockBalance).reorderThreshold },
        {
          header: 'On Hand',
          align: 'right',
          cell: (i) => {
            const b = i as unknown as LiveStockBalance
            return <span className={b.onHand <= 0 ? 'font-semibold text-rose-700' : 'font-semibold text-amber-800'}>{b.onHand}</span>
          },
        },
      ]
    case 'movements':
      return [
        { header: 'Product', cell: (i) => (i as unknown as LiveStockMovement).product?.name },
        { header: 'Type', cell: (i) => (i as unknown as LiveStockMovement).type.replace(/_/g, ' ') },
        { header: 'Branch', cell: (i) => (i as unknown as LiveStockMovement).branch?.name },
        { header: 'When', cell: (i) => formatDateTime((i as unknown as LiveStockMovement).occurredAt) },
        {
          header: 'Qty',
          align: 'right',
          cell: (i) => {
            const q = (i as unknown as LiveStockMovement).quantity
            return <span className={q < 0 ? 'text-rose-700' : 'text-emerald-700'}>{q > 0 ? `+${q}` : q}</span>
          },
        },
      ]
    case 'shifts':
      return [
        { header: 'Cashier', cell: (i) => (i as unknown as LiveShiftSummary).cashier?.name },
        { header: 'Till', cell: (i) => (i as unknown as LiveShiftSummary).till?.name },
        { header: 'Opened', cell: (i) => formatDateTime((i as unknown as LiveShiftSummary).openedAt) },
        { header: 'Status', cell: (i) => <span className="capitalize">{(i as unknown as LiveShiftSummary).status}</span> },
        { header: 'Net Sales', align: 'right', cell: (i) => money((i as unknown as LiveShiftSummary).netSalesMinor) },
      ]
    case 'customers':
      return [
        {
          header: 'Customer',
          cell: (i) => {
            const c = i as unknown as LiveCustomer
            return (
              <Link to={`/customers/${c.id}`} className="font-semibold text-ink hover:text-primary hover:underline">
                {c.name}
              </Link>
            )
          },
        },
        { header: 'Phone', cell: (i) => (i as unknown as LiveCustomer).phone || '—' },
        { header: 'Orders', align: 'right', cell: (i) => (i as unknown as LiveCustomer).orderCount },
        { header: 'Spent', align: 'right', cell: (i) => money((i as unknown as LiveCustomer).netSpendMinor) },
      ]
  }
}

/** Dashboard activity table (`GET /businesses/{id}/dashboard/activity`), one tab at a time. */
export function DashboardActivityTable({
  token,
  businessId,
  branchId,
  currency,
}: {
  token: string
  businessId: string
  branchId?: string
  currency: string
}) {
  const [tab, setTab] = useState<DashboardActivityTab>('sales')
  const [searchInput, setSearchInput] = useState('')
  const search = useDebouncedValue(searchInput.trim(), 300)
  const [items, setItems] = useState<DashboardActivityItem[]>([])
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!token || !businessId) return
    const controller = new AbortController()
    void (async () => {
      setLoading(true)
      setError(null)
      await getBusinessDashboardActivity(token, businessId, {
        tab,
        branchId,
        search: search || undefined,
        limit: 10,
        signal: controller.signal,
      })
        .then((page) => {
          setItems(page.items)
          setNextCursor(page.hasMore ? page.nextCursor : null)
        })
        .catch((cause) => {
          if (controller.signal.aborted) return
          setItems([])
          setNextCursor(null)
          setError(extractErrorMessage(cause, 'Unable to load activity.'))
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false)
        })
    })()
    return () => controller.abort()
  }, [token, businessId, branchId, tab, search])

  const loadMore = async () => {
    if (!nextCursor) return
    setLoadingMore(true)
    try {
      const page = await getBusinessDashboardActivity(token, businessId, {
        tab,
        branchId,
        search: search || undefined,
        cursor: nextCursor,
        limit: 10,
      })
      setItems((prev) => [...prev, ...page.items])
      setNextCursor(page.hasMore ? page.nextCursor : null)
    } catch (cause) {
      setError(extractErrorMessage(cause, 'Unable to load more activity.'))
    } finally {
      setLoadingMore(false)
    }
  }

  const columns = columnsFor(tab, currency)
  const activeTab = TABS.find((t) => t.key === tab) ?? TABS[0]

  return (
    <section className="rounded-xl border border-divider bg-surface overflow-hidden">
      <div className="px-4 sm:px-5 py-3 border-b border-divider flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div role="tablist" aria-label="Activity" className="flex flex-wrap gap-1">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              aria-selected={tab === t.key}
              onClick={() => {
                setTab(t.key)
                setSearchInput('')
              }}
              className={`h-8 rounded-lg px-3 text-xs font-semibold transition cursor-pointer ${
                tab === t.key ? 'bg-primary text-on-primary' : 'text-ink-muted hover:bg-app hover:text-ink'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        <div className="relative w-full lg:w-64">
          <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted" />
          <input
            type="text"
            aria-label="Search activity"
            placeholder={activeTab.search}
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            className="h-8.5 w-full rounded-lg border border-divider bg-surface pl-8 pr-3 text-xs text-ink focus:border-primary focus:outline-none"
          />
        </div>
      </div>

      {error && (
        <div className="px-4 pt-3">
          <Alert variant="danger" className="text-xs">
            {error}
          </Alert>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full min-w-[560px] text-left text-xs sm:text-sm">
          <thead>
            <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              {columns.map((c) => (
                <th key={c.header} className={`py-2.5 px-4 ${c.align === 'right' ? 'text-right' : ''}`}>
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-divider/60">
            {items.length === 0 ? (
              <tr>
                <td colSpan={columns.length} className="py-8 text-center text-xs text-ink-muted">
                  {loading ? 'Loading…' : 'Nothing to show yet.'}
                </td>
              </tr>
            ) : (
              items.map((item) => (
                <tr key={item.id} className="hover:bg-app/40">
                  {columns.map((c) => (
                    <td
                      key={c.header}
                      className={`py-2.5 px-4 text-ink whitespace-nowrap tabular-nums ${c.align === 'right' ? 'text-right' : ''}`}
                    >
                      {c.cell(item)}
                    </td>
                  ))}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {nextCursor && (
        <div className="px-4 py-3 border-t border-divider/80 flex justify-center">
          <button
            type="button"
            disabled={loadingMore}
            onClick={() => void loadMore()}
            className="h-8.5 rounded-lg border border-divider bg-surface px-4 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer disabled:opacity-50"
          >
            {loadingMore ? 'Loading…' : 'Load more'}
          </button>
        </div>
      )}
    </section>
  )
}
