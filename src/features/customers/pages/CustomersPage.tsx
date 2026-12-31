import { useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { downloadCsvFile } from '../../../shared/lib/exportUtils'
import { Alert } from '../../../shared/ui/Alert'
import { TablePagination } from '../../../shared/ui/TablePagination'
import {
  DownloadIcon,
  EyeIcon,
  PlusIcon,
  SearchIcon,
  ShoppingCartIcon,
  XIcon,
} from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { can } from '../../auth/lib/permissions'
import { formatDateTime, formatMoney, fromMinor } from '../../../shared/lib/money'
import { useAllPages, useDebouncedValue } from '../../../shared/hooks/useAllPages'
import { listCustomers } from '../api/customersApi'

type CustomerTypeFilter = 'all' | 'business' | 'individual'
type BuyerActivityFilter = 'all' | 'active' | 'inactive'
type CustomerSortBy = 'spend' | 'orders' | 'name' | 'newest'

function PencilSvg({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={1.75}
      stroke="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0 1 15.75 21H5.25A2.25 2.25 0 0 1 3 18.75V8.25A2.25 2.25 0 0 1 5.25 6H10"
      />
    </svg>
  )
}

export function CustomersPage() {
  const location = useLocation()
  const navNotice = (location.state as { notice?: string } | null)?.notice || null

  const { session } = useAuth()
  const currency = session?.activeBusiness.currency || 'GHS'
  const canExport = can(session?.activeBusiness.role, 'export')

  const [typeFilter, setTypeFilter] = useState<CustomerTypeFilter>('all')
  const [activityFilter, setActivityFilter] = useState<BuyerActivityFilter>('all')
  const [sortBy, setSortBy] = useState<CustomerSortBy>('spend')
  const [searchQuery, setSearchQuery] = useState('')
  const debouncedSearch = useDebouncedValue(searchQuery, 350)
  const token = session?.token || ''
  const businessId = session?.activeBusiness.businessId || ''
  const {
    items: customers,
    loading,
    error: loadError,
    truncated,
    reload,
  } = useAllPages(
    token && businessId ? `${businessId}:customers:${debouncedSearch.trim()}` : null,
    (cursor, signal) => listCustomers(token, businessId, {
        status: 'active',
        search: debouncedSearch,
        cursor,
        limit: 100,
        signal,
      }),
    'Unable to load customers.',
  )
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(8)
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'danger'
    message: string
  } | null>(navNotice ? { variant: 'success', message: navNotice } : null)

  // Spend and order counts come from the server (completed sales net of refunds).
  const enriched = useMemo(
    () =>
      customers.map((customer) => ({
        ...customer,
        isBusiness: customer.type === 'business' || Boolean(customer.company?.trim()),
        orderCount: customer.orderCount ?? 0,
        totalSpent: fromMinor(customer.netSpendMinor),
        lastPurchase: customer.lastPurchaseAt ? formatDateTime(customer.lastPurchaseAt) : '—',
      })),
    [customers],
  )

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const matches = enriched.filter((c) => {
      if (typeFilter === 'business' && !c.isBusiness) return false
      if (typeFilter === 'individual' && c.isBusiness) return false
      if (activityFilter === 'active' && c.orderCount === 0) return false
      if (activityFilter === 'inactive' && c.orderCount > 0) return false
      if (!q) return true
      return [c.name, c.phone || '', c.email || '', c.company || '']
        .join(' ')
        .toLowerCase()
        .includes(q)
    })

    return [...matches].sort((a, b) => {
      if (sortBy === 'spend') return b.totalSpent - a.totalSpent || b.orderCount - a.orderCount
      if (sortBy === 'orders') return b.orderCount - a.orderCount || b.totalSpent - a.totalSpent
      if (sortBy === 'name') return a.name.localeCompare(b.name)
      return b.createdAt.localeCompare(a.createdAt)
    })
  }, [enriched, typeFilter, activityFilter, sortBy, searchQuery])

  const hasFilters =
    typeFilter !== 'all' ||
    activityFilter !== 'all' ||
    sortBy !== 'spend' ||
    searchQuery.trim() !== ''

  const resetFilters = () => {
    setTypeFilter('all')
    setActivityFilter('all')
    setSortBy('spend')
    setSearchQuery('')
    setCurrentPage(1)
  }

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const safePage = Math.min(currentPage, totalPages)
  const paginated = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  const totalSpend = enriched.reduce((sum, c) => sum + c.totalSpent, 0)
  const businessCount = enriched.filter((c) => c.isBusiness).length
  const activeBuyers = enriched.filter((c) => c.orderCount > 0).length

  const handleExportCsv = () => {
    if (!canExport) {
      setFeedback({
        variant: 'danger',
        message: 'Customer directory exports require a manager or owner role.',
      })
      return
    }
    downloadCsvFile(`customers_${new Date().toISOString().slice(0, 10)}.csv`, [
      [
        'Name',
        'Type',
        'Company',
        'Phone',
        'Email',
        'Orders',
        `Total Spent (${currency})`,
        'Last Purchase',
      ],
      ...filtered.map((c) => [
        c.name,
        c.isBusiness ? 'Business' : 'Individual',
        c.company || '',
        c.phone || '',
        c.email || '',
        c.orderCount,
        c.totalSpent,
        c.lastPurchase,
      ]),
    ])
    setFeedback({
      variant: 'success',
      message: `Exported ${filtered.length} customer record${filtered.length === 1 ? '' : 's'} to CSV.`,
    })
  }

  return (
    <div className="space-y-5 pb-10">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            Customers
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Track buyer profiles, repeat spend, and start pre-filled sales from your directory
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {canExport && (
            <button
              type="button"
              disabled={filtered.length === 0}
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3.5 text-xs sm:text-sm font-medium text-ink hover:bg-app disabled:opacity-45 transition cursor-pointer whitespace-nowrap"
            >
              <DownloadIcon className="h-3.5 w-3.5 text-ink-muted" />
              <span>Export CSV</span>
            </button>
          )}
          <Link
            to="/customers/new"
            className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-primary px-3.5 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition whitespace-nowrap"
          >
            <PlusIcon className="h-4 w-4" />
            <span>Add Customer</span>
          </Link>
        </div>
      </div>

      {feedback && (
        <Alert variant={feedback.variant} onDismiss={() => setFeedback(null)} className="text-sm">
          {feedback.message}
        </Alert>
      )}

      {loadError && (
        <Alert variant="danger" className="text-sm">
          <span>{loadError}</span>{' '}
          <button type="button" onClick={reload} className="font-semibold underline cursor-pointer">
            Retry
          </button>
        </Alert>
      )}

      {truncated && (
        <Alert variant="warning" className="text-sm">
          Showing the first {customers.length} matching customers. Search by name, phone or company to narrow the list.
        </Alert>
      )}

      {/* 4 Uniform White Clickable KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={resetFilters}
          className="text-left rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 hover:border-primary/40 transition cursor-pointer"
        >
          <p className="text-xs sm:text-sm font-bold text-black">Total Customers</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-ink tabular-nums">
            {customers.length}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">Saved directory profiles</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setTypeFilter((cur) => (cur === 'business' ? 'all' : 'business'))
            setCurrentPage(1)
          }}
          className="text-left rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 hover:border-primary/40 transition cursor-pointer"
        >
          <p className="text-xs sm:text-sm font-bold text-black">Business Clients</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-ink tabular-nums">
            {businessCount}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">Corporate &amp; institutional</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setSortBy('spend')
            setCurrentPage(1)
          }}
          className="text-left rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 hover:border-primary/40 transition cursor-pointer"
        >
          <p className="text-xs sm:text-sm font-bold text-black">Tracked Spend</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-primary tabular-nums truncate">
            {currency} {formatMoney(totalSpend)}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">Linked POS receipts</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setActivityFilter((cur) => (cur === 'active' ? 'all' : 'active'))
            setCurrentPage(1)
          }}
          className="text-left rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 hover:border-primary/40 transition cursor-pointer"
        >
          <p className="text-xs sm:text-sm font-bold text-black">Active Buyers</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-emerald-700 tabular-nums">
            {activeBuyers}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">With completed orders</p>
        </button>
      </div>

      {/* Customers Directory Table */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        {/* Filters + Search Toolbar */}
        <div className="px-4 py-3.5 border-b border-divider flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter customers by type"
              value={typeFilter}
              onChange={(e) => {
                setTypeFilter(e.target.value as CustomerTypeFilter)
                setCurrentPage(1)
              }}
              className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
            >
              <option value="all">All Types</option>
              <option value="business">Business</option>
              <option value="individual">Individual</option>
            </select>

            <select
              aria-label="Filter customers by activity"
              value={activityFilter}
              onChange={(e) => {
                setActivityFilter(e.target.value as BuyerActivityFilter)
                setCurrentPage(1)
              }}
              className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
            >
              <option value="all">All Activity</option>
              <option value="active">Active Buyers</option>
              <option value="inactive">No Orders Yet</option>
            </select>

            <select
              aria-label="Sort customers"
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value as CustomerSortBy)
                setCurrentPage(1)
              }}
              className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
            >
              <option value="spend">Sort: Highest Spend</option>
              <option value="orders">Sort: Most Orders</option>
              <option value="name">Sort: Name A–Z</option>
              <option value="newest">Sort: Newest</option>
            </select>

            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="h-8.5 rounded-lg px-2.5 text-xs font-semibold text-primary hover:bg-selected/40 transition cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          <div className="relative w-full xl:w-64">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted" />
            <input
              type="text"
              placeholder="Search name, phone, company..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setCurrentPage(1)
              }}
              className="h-8.5 w-full rounded-lg border border-divider bg-surface pl-8.5 pr-8 text-xs text-ink placeholder:text-ink-muted/70 focus:border-primary focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('')
                  setCurrentPage(1)
                }}
                aria-label="Clear search"
                className="absolute right-2 top-1/2 -translate-y-1/2 flex h-5 w-5 items-center justify-center rounded text-ink-muted hover:text-ink cursor-pointer"
              >
                <XIcon className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Mobile Cards */}
        <div className="divide-y divide-divider/60 md:hidden">
          {paginated.length === 0 ? (
            <div className="px-4 py-10 text-center space-y-2">
              <p className="text-sm font-semibold text-ink">
                {loading
                  ? 'Loading customers…'
                  : customers.length === 0
                    ? 'No customers yet'
                    : 'No customers match your filters'}
              </p>
              {hasFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center h-8 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-primary hover:bg-app cursor-pointer"
                >
                  Reset Filters
                </button>
              )}
            </div>
          ) : (
            paginated.map((c) => (
              <div key={c.id} className="p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Link
                        to={`/customers/${c.id}`}
                        className="font-semibold text-ink text-sm hover:text-primary hover:underline truncate"
                      >
                        {c.name}
                      </Link>
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          c.isBusiness
                            ? 'bg-selected/60 text-primary border border-primary/20'
                            : 'bg-app text-ink-muted border border-divider'
                        }`}
                      >
                        {c.isBusiness ? 'Business' : 'Individual'}
                      </span>
                    </div>
                    <p className="text-xs text-ink-muted truncate mt-0.5">
                      {c.company || c.phone || c.email || '—'}
                    </p>
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    <div className="font-bold text-ink text-sm">
                      {currency} {formatMoney(c.totalSpent)}
                    </div>
                    <div className="text-[11px] text-ink-muted">
                      {c.orderCount} {c.orderCount === 1 ? 'order' : 'orders'}
                    </div>
                  </div>
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  <span className="text-[11px] text-ink-muted truncate">
                    Last: {c.lastPurchase}
                  </span>
                  <div className="inline-flex items-center gap-1">
                    <Link
                      to={`/customers/${c.id}`}
                      title={`View ${c.name}`}
                      aria-label={`View ${c.name}`}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-sky-200/80 bg-sky-50 text-sky-700 hover:bg-sky-100 hover:border-sky-300 transition"
                    >
                      <EyeIcon className="h-4 w-4" />
                    </Link>
                    <Link
                      to={`/customers/${c.id}/edit`}
                      title={`Edit ${c.name}`}
                      aria-label={`Edit ${c.name}`}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-indigo-200/80 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 hover:border-indigo-300 transition"
                    >
                      <PencilSvg className="h-4 w-4" />
                    </Link>
                    <Link
                      to={`/pos?customer=${encodeURIComponent(c.id)}`}
                      title={`Start POS sale for ${c.name}`}
                      aria-label={`New sale for ${c.name}`}
                      className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-200/80 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 hover:border-emerald-300 transition"
                    >
                      <ShoppingCartIcon className="h-4 w-4" />
                    </Link>
                  </div>
                </div>
              </div>
            ))
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          {paginated.length === 0 ? (
            <div className="px-4 py-10 text-center space-y-2">
              <p className="text-sm font-semibold text-ink">
                {loading
                  ? 'Loading customers…'
                  : customers.length === 0
                    ? 'No customers yet'
                    : 'No customers match your filters'}
              </p>
              {hasFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center h-8 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-primary hover:bg-app cursor-pointer"
                >
                  Reset Filters
                </button>
              )}
            </div>
          ) : (
            <table className="w-full min-w-[720px] text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  <th className="px-4 py-2.5">Customer</th>
                  <th className="px-3 py-2.5">Type</th>
                  <th className="px-3 py-2.5">Contact</th>
                  <th className="px-3 py-2.5 text-center">Orders</th>
                  <th className="px-3 py-2.5 text-right">Total Spent</th>
                  <th className="px-3 py-2.5">Last Purchase</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider/60">
                {paginated.map((c) => (
                  <tr key={c.id} className="hover:bg-app/40 transition-colors">
                    <td className="px-4 py-3">
                      <Link
                        to={`/customers/${c.id}`}
                        className="font-semibold text-ink hover:text-primary hover:underline"
                      >
                        {c.name}
                      </Link>
                      {c.company && <div className="text-xs text-ink-muted">{c.company}</div>}
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          c.isBusiness
                            ? 'bg-selected/60 text-primary border border-primary/20'
                            : 'bg-app text-ink-muted border border-divider'
                        }`}
                      >
                        {c.isBusiness ? 'Business' : 'Individual'}
                      </span>
                    </td>
                    <td className="px-3 py-3">
                      <div className="text-ink tabular-nums">{c.phone || '—'}</div>
                      {c.email && <div className="text-xs text-ink-muted">{c.email}</div>}
                    </td>
                    <td className="px-3 py-3 text-center font-semibold text-ink tabular-nums">
                      {c.orderCount}
                    </td>
                    <td className="px-3 py-3 text-right font-semibold text-ink tabular-nums whitespace-nowrap">
                      {currency} {formatMoney(c.totalSpent)}
                    </td>
                    <td className="px-3 py-3 text-xs text-ink-muted whitespace-nowrap">
                      {c.lastPurchase}
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <Link
                          to={`/customers/${c.id}`}
                          title={`View profile for ${c.name}`}
                          aria-label={`View ${c.name}`}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-sky-200/80 bg-sky-50 text-sky-700 hover:bg-sky-100 hover:border-sky-300 transition"
                        >
                          <EyeIcon className="h-4 w-4" />
                        </Link>
                        <Link
                          to={`/customers/${c.id}/edit`}
                          title={`Edit ${c.name}`}
                          aria-label={`Edit ${c.name}`}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-indigo-200/80 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 hover:border-indigo-300 transition"
                        >
                          <PencilSvg className="h-4 w-4" />
                        </Link>
                        <Link
                          to={`/pos?customer=${encodeURIComponent(c.id)}`}
                          title={`Start POS sale for ${c.name}`}
                          aria-label={`New sale for ${c.name}`}
                          className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-200/80 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 hover:border-emerald-300 transition"
                        >
                          <ShoppingCartIcon className="h-4 w-4" />
                        </Link>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {filtered.length > pageSize && (
          <TablePagination
            currentPage={safePage}
            totalItems={filtered.length}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={(s) => {
              setPageSize(s)
              setCurrentPage(1)
            }}
            itemLabel="customers"
          />
        )}
      </section>
    </div>
  )
}

export default CustomersPage
