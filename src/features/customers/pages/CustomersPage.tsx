import { useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import { downloadCsvFile } from '../../../shared/lib/exportUtils'
import { Alert } from '../../../shared/ui/Alert'
import { TablePagination } from '../../../shared/ui/TablePagination'
import { DownloadIcon, PlusIcon, SearchIcon } from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { useSales } from '../../sales/context/useSales'
import { formatMoney } from '../../sales/data/mockSales'

export function CustomersPage() {
  const location = useLocation()
  const navNotice = (location.state as { notice?: string } | null)?.notice || null

  const { session } = useAuth()
  const { customers } = useWorkspaceData()
  const { sales } = useSales()
  const currency = session?.activeBusiness.currency || 'GHS'

  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(8)
  const [feedback, setFeedback] = useState<string | null>(navNotice)

  // Enrich each customer with live sales count & spend
  const enriched = useMemo(() => {
    return customers.map((customer) => {
      const cleanPhone = customer.phone?.replace(/\s+/g, '')
      const matchingSales = sales.filter((s) => {
        if (s.customerName && s.customerName.toLowerCase() === customer.name.toLowerCase()) {
          return true
        }
        if (cleanPhone && s.customerPhone && s.customerPhone.replace(/\s+/g, '') === cleanPhone) {
          return true
        }
        return false
      })
      const totalSpent = matchingSales.reduce(
        (sum, s) => sum + Math.max(0, s.totalAmount - s.refundedAmount),
        0,
      )
      const lastSale = matchingSales[0]
      return {
        ...customer,
        orderCount: matchingSales.length,
        totalSpent,
        lastPurchase: lastSale ? `${lastSale.dateLabel}, ${lastSale.time}` : '—',
      }
    })
  }, [customers, sales])

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return enriched
    return enriched.filter((c) =>
      [c.name, c.phone || '', c.email || '', c.company || ''].join(' ').toLowerCase().includes(q),
    )
  }, [enriched, searchQuery])

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const safePage = Math.min(currentPage, totalPages)
  const paginated = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  const totalSpend = enriched.reduce((sum, c) => sum + c.totalSpent, 0)
  const businessCount = enriched.filter((c) => Boolean(c.company)).length
  const activeBuyers = enriched.filter((c) => c.orderCount > 0).length

  const handleExportCsv = () => {
    downloadCsvFile(`customers_${new Date().toISOString().slice(0, 10)}.csv`, [
      ['Name', 'Company', 'Phone', 'Email', 'Orders', `Total Spent (${currency})`, 'Last Purchase'],
      ...filtered.map((c) => [
        c.name,
        c.company || '',
        c.phone || '',
        c.email || '',
        c.orderCount,
        c.totalSpent,
        c.lastPurchase,
      ]),
    ])
    setFeedback(`Exported ${filtered.length} customer records to CSV.`)
  }

  return (
    <div className="space-y-5 pb-10">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
          Customers
        </h1>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3.5 text-xs sm:text-sm font-medium text-ink hover:bg-app transition cursor-pointer"
          >
            <DownloadIcon className="h-3.5 w-3.5 text-ink-muted" />
            <span>Export CSV</span>
          </button>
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
        <Alert variant="success" onDismiss={() => setFeedback(null)} className="text-sm">
          {feedback}
        </Alert>
      )}

      {/* 4 Clean KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm sm:text-base font-bold text-black">Total Customers</p>
          <p className="mt-2 font-heading text-xl sm:text-2xl font-extrabold text-ink tabular-nums">
            {customers.length}
          </p>
          <p className="mt-1 text-xs text-ink-muted">Saved directory profiles</p>
        </div>
        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm sm:text-base font-bold text-black">Business Clients</p>
          <p className="mt-2 font-heading text-xl sm:text-2xl font-extrabold text-ink tabular-nums">
            {businessCount}
          </p>
          <p className="mt-1 text-xs text-ink-muted">Corporate &amp; institutional</p>
        </div>
        <div className="rounded-xl border border-primary/25 bg-selected/30 p-4 sm:p-5">
          <p className="text-sm sm:text-base font-bold text-black">Tracked Spend</p>
          <p className="mt-2 font-heading text-xl sm:text-2xl font-extrabold text-primary tabular-nums truncate">
            {currency} {formatMoney(totalSpend)}
          </p>
          <p className="mt-1 text-xs text-ink-muted">Linked POS receipts</p>
        </div>
        <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/35 p-4 sm:p-5">
          <p className="text-sm sm:text-base font-bold text-black">Active Buyers</p>
          <p className="mt-2 font-heading text-xl sm:text-2xl font-extrabold text-emerald-700 tabular-nums">
            {activeBuyers}
          </p>
          <p className="mt-1 text-xs text-emerald-800/80">With completed orders</p>
        </div>
      </div>

      {/* Customers Directory Table */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between border-b border-divider px-4 py-3">
          <h2 className="font-heading text-sm sm:text-base font-bold text-black">
            Customer Directory ({filtered.length})
          </h2>

          <div className="relative w-full sm:w-64">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted" />
            <input
              type="text"
              placeholder="Search name, phone, company..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setCurrentPage(1)
              }}
              className="h-9 w-full rounded-lg border border-divider bg-surface pl-8.5 pr-3 text-xs sm:text-sm text-ink placeholder:text-xs focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          {paginated.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-ink-muted">
              No customers match your search.
            </p>
          ) : (
            <table className="w-full min-w-[680px] text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  <th className="px-4 py-2.5">Customer</th>
                  <th className="px-3 py-2.5">Contact</th>
                  <th className="px-3 py-2.5 text-center">Orders</th>
                  <th className="px-3 py-2.5 text-right">Total Spent</th>
                  <th className="px-3 py-2.5">Last Purchase</th>
                  <th className="px-4 py-2.5 text-right">Action</th>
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
                      <div className="inline-flex items-center gap-1.5">
                        <Link
                          to={`/customers/${c.id}`}
                          className="inline-flex h-8 items-center rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-primary hover:bg-selected/50 transition"
                        >
                          View
                        </Link>
                        <Link
                          to={`/customers/${c.id}/edit`}
                          className="inline-flex h-8 items-center rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:border-primary/40 hover:text-primary transition"
                        >
                          Edit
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
