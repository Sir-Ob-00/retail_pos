import { useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import { downloadCsvFile } from '../../../shared/lib/exportUtils'
import { Alert } from '../../../shared/ui/Alert'
import { TablePagination } from '../../../shared/ui/TablePagination'
import { DownloadIcon, PlusIcon, SearchIcon } from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { formatMoney } from '../../sales/data/mockSales'

export function SuppliersPage() {
  const location = useLocation()
  const navNotice = (location.state as { notice?: string } | null)?.notice || null

  const { session } = useAuth()
  const { suppliers, deliveries } = useWorkspaceData()
  const currency = session?.activeBusiness.currency || 'GHS'

  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(8)
  const [feedback, setFeedback] = useState<string | null>(navNotice)

  const enriched = useMemo(() => {
    return suppliers.map((sup) => {
      const matchingDeliveries = deliveries.filter(
        (d) => d.supplier.toLowerCase() === sup.name.toLowerCase(),
      )
      const totalSupplied = matchingDeliveries.reduce((sum, d) => sum + d.totalCost, 0)
      return {
        ...sup,
        deliveriesCount: matchingDeliveries.length,
        totalSupplied,
      }
    })
  }, [suppliers, deliveries])

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return enriched
    return enriched.filter((s) =>
      [s.name, s.contactName || '', s.phone || '', s.email || ''].join(' ').toLowerCase().includes(q),
    )
  }, [enriched, searchQuery])

  const totalSuppliedAll = enriched.reduce((sum, s) => sum + s.totalSupplied, 0)
  const totalPayable = enriched.reduce((sum, s) => sum + s.outstandingBalance, 0)
  const safePage = Math.min(currentPage, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paginated = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  const handleExportCsv = () => {
    downloadCsvFile(`suppliers_${new Date().toISOString().slice(0, 10)}.csv`, [
      ['Supplier', 'Contact', 'Phone', 'Email', 'Terms', 'Deliveries', `Total Supplied (${currency})`, `Payable (${currency})`],
      ...filtered.map((s) => [
        s.name,
        s.contactName || '',
        s.phone || '',
        s.email || '',
        s.paymentTerms,
        s.deliveriesCount,
        s.totalSupplied,
        s.outstandingBalance,
      ]),
    ])
    setFeedback(`Exported ${filtered.length} suppliers to CSV.`)
  }

  return (
    <div className="space-y-5 pb-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
          Suppliers &amp; Payables
        </h1>
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3.5 text-xs sm:text-sm font-medium text-ink hover:bg-app transition cursor-pointer"
          >
            <DownloadIcon className="h-3.5 w-3.5 text-ink-muted" />
            <span>Export CSV</span>
          </button>
          <Link
            to="/suppliers/new"
            className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-primary px-3.5 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition whitespace-nowrap"
          >
            <PlusIcon className="h-4 w-4" />
            <span>Add Supplier</span>
          </Link>
        </div>
      </div>

      {feedback && (
        <Alert variant="success" onDismiss={() => setFeedback(null)} className="text-sm">
          {feedback}
        </Alert>
      )}

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm sm:text-base font-bold text-black">Suppliers</p>
          <p className="mt-2 font-heading text-xl sm:text-2xl font-extrabold text-ink tabular-nums">
            {suppliers.length}
          </p>
          <p className="mt-1 text-xs text-ink-muted">Active hardware vendors</p>
        </div>
        <div className="rounded-xl border border-primary/25 bg-selected/30 p-4 sm:p-5">
          <p className="text-sm sm:text-base font-bold text-black">Total Supplied</p>
          <p className="mt-2 font-heading text-xl sm:text-2xl font-extrabold text-primary tabular-nums truncate">
            {currency} {formatMoney(totalSuppliedAll)}
          </p>
          <p className="mt-1 text-xs text-ink-muted">Posted GRN deliveries</p>
        </div>
        <div
          className={`rounded-xl border p-4 sm:p-5 ${
            totalPayable > 0
              ? 'border-amber-200/80 bg-amber-50/35'
              : 'border-emerald-200/80 bg-emerald-50/35'
          }`}
        >
          <p className="text-sm sm:text-base font-bold text-black">Accounts Payable</p>
          <p
            className={`mt-2 font-heading text-xl sm:text-2xl font-extrabold tabular-nums truncate ${
              totalPayable > 0 ? 'text-amber-800' : 'text-emerald-700'
            }`}
          >
            {currency} {formatMoney(totalPayable)}
          </p>
          <p className="mt-1 text-xs text-ink-muted">Outstanding balance</p>
        </div>
        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm sm:text-base font-bold text-black">Deliveries</p>
          <p className="mt-2 font-heading text-xl sm:text-2xl font-extrabold text-ink tabular-nums">
            {deliveries.length}
          </p>
          <p className="mt-1 text-xs text-ink-muted">Goods received notes</p>
        </div>
      </div>

      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between border-b border-divider px-4 py-3">
          <h2 className="font-heading text-sm sm:text-base font-bold text-black">
            Supplier Directory ({filtered.length})
          </h2>
          <div className="relative w-full sm:w-64">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted" />
            <input
              type="text"
              placeholder="Search supplier or contact..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setCurrentPage(1)
              }}
              className="h-8.5 w-full rounded-lg border border-divider bg-surface pl-8.5 pr-3 text-xs text-ink focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                <th className="px-4 py-2.5">Supplier</th>
                <th className="px-3 py-2.5">Contact</th>
                <th className="px-3 py-2.5">Terms</th>
                <th className="px-3 py-2.5 text-right">Total Supplied</th>
                <th className="px-3 py-2.5 text-right">Payable</th>
                <th className="px-4 py-2.5 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/60">
              {paginated.map((s) => (
                <tr key={s.id} className="hover:bg-app/40 transition-colors">
                  <td className="px-4 py-3">
                    <Link
                      to={`/suppliers/${s.id}`}
                      className="font-semibold text-ink hover:text-primary hover:underline"
                    >
                      {s.name}
                    </Link>
                    <div className="text-xs text-ink-muted">{s.deliveriesCount} GRN deliveries</div>
                  </td>
                  <td className="px-3 py-3">
                    <div className="text-ink font-medium">{s.contactName || '—'}</div>
                    <div className="text-xs text-ink-muted tabular-nums">{s.phone || s.email || '—'}</div>
                  </td>
                  <td className="px-3 py-3 text-xs text-ink-muted whitespace-nowrap">
                    {s.paymentTerms}
                  </td>
                  <td className="px-3 py-3 text-right font-semibold text-ink tabular-nums whitespace-nowrap">
                    {currency} {formatMoney(s.totalSupplied)}
                  </td>
                  <td className="px-3 py-3 text-right whitespace-nowrap">
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                        s.outstandingBalance > 0
                          ? 'bg-amber-50 text-amber-900 border border-amber-200/80'
                          : 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                      }`}
                    >
                      {s.outstandingBalance > 0
                        ? `${currency} ${formatMoney(s.outstandingBalance)}`
                        : 'Settled'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <Link
                        to={`/suppliers/${s.id}`}
                        className="inline-flex h-8 items-center rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-primary hover:bg-selected/50 transition"
                      >
                        View
                      </Link>
                      <Link
                        to={`/suppliers/${s.id}/edit`}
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
            itemLabel="suppliers"
          />
        )}
      </section>
    </div>
  )
}

export default SuppliersPage
