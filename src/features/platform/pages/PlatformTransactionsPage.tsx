import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import type {
  PlatformSettlementStatus,
  PlatformTxPaymentMethod,
  PlatformTxStatus,
} from '../data/platformOperations'
import { downloadCsvFile } from '../../../shared/lib/exportUtils'
import { Alert } from '../../../shared/ui/Alert'
import { TablePagination } from '../../../shared/ui/TablePagination'
import { DownloadIcon, SearchIcon } from '../../../shared/ui/icons'
import { formatMoney } from '../../sales/data/mockSales'

export function PlatformTransactionsPage() {
  const { platformTransactions, platformBusinesses, flagPlatformTransaction } = useWorkspaceData()

  const [merchantFilter, setMerchantFilter] = useState('All')
  const [methodFilter, setMethodFilter] = useState<'All' | PlatformTxPaymentMethod>('All')
  const [statusFilter, setStatusFilter] = useState<'All' | PlatformTxStatus>('All')
  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(8)
  const [notice, setNotice] = useState<string | null>(null)

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return platformTransactions.filter((tx) => {
      if (merchantFilter !== 'All' && tx.businessId !== merchantFilter) return false
      if (methodFilter !== 'All' && tx.paymentMethod !== methodFilter) return false
      if (statusFilter !== 'All' && tx.status !== statusFilter) return false
      if (!q) return true
      return (
        tx.reference.toLowerCase().includes(q) ||
        tx.businessName.toLowerCase().includes(q) ||
        tx.branchName.toLowerCase().includes(q) ||
        tx.terminalCode.toLowerCase().includes(q) ||
        tx.cashierName.toLowerCase().includes(q)
      )
    })
  }, [platformTransactions, merchantFilter, methodFilter, statusFilter, searchQuery])

  const safePage = Math.min(currentPage, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paginated = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  const totalVolume = filtered
    .filter((t) => t.status === 'Completed' || t.status === 'Flagged')
    .reduce((s, t) => s + t.amount, 0)
  const completedCount = filtered.filter((t) => t.status === 'Completed').length
  const failedOrRefunded = filtered.filter((t) => t.status === 'Failed' || t.status === 'Refunded')
  const flaggedCount = filtered.filter((t) => t.status === 'Flagged').length
  const successRate =
    filtered.length > 0
      ? Math.round(((filtered.length - filtered.filter((t) => t.status === 'Failed').length) / filtered.length) * 100)
      : 100

  const statusPill = (st: PlatformTxStatus) => {
    if (st === 'Completed') return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
    if (st === 'Refunded') return 'bg-sky-50 text-sky-800 border border-sky-200/80'
    if (st === 'Flagged') return 'bg-amber-50 text-amber-900 border border-amber-200/80'
    return 'bg-rose-50 text-rose-800 border border-rose-200/80'
  }

  const settlePill = (st: PlatformSettlementStatus) => {
    if (st === 'Settled') return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
    if (st === 'Pending') return 'bg-amber-50 text-amber-900 border border-amber-200/80'
    return 'bg-rose-50 text-rose-800 border border-rose-200/80'
  }

  const handleExport = () => {
    downloadCsvFile(`platform_transactions_${new Date().toISOString().slice(0, 10)}.csv`, [
      ['Reference', 'Company', 'Branch', 'Terminal', 'Cashier', 'Method', 'Amount', 'Status', 'Settlement', 'Timestamp'],
      ...filtered.map((t) => [
        t.reference,
        t.businessName,
        t.branchName,
        t.terminalCode,
        t.cashierName,
        t.paymentMethod,
        t.amount,
        t.status,
        t.settlementStatus,
        t.timestamp,
      ]),
    ])
    setNotice(`Exported ${filtered.length} platform transactions to CSV.`)
  }

  return (
    <div className="space-y-5 pb-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            Global Transactions
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Monitor POS sales, refunds, payment settlements, and suspicious activity across all merchants
          </p>
        </div>

        <button
          type="button"
          onClick={handleExport}
          className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer self-start sm:self-auto"
        >
          <DownloadIcon className="h-3.5 w-3.5 text-ink-muted" />
          <span>Export CSV</span>
        </button>
      </div>

      {notice && (
        <Alert variant="info" onDismiss={() => setNotice(null)} className="text-sm">
          {notice}
        </Alert>
      )}

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-primary/25 bg-selected/30 p-4 sm:p-5">
          <p className="text-sm font-bold text-black">Gross Sales Volume</p>
          <p className="mt-2 font-heading text-xl font-extrabold text-primary tabular-nums truncate">
            GHS {formatMoney(totalVolume)}
          </p>
          <p className="mt-1 text-xs text-ink-muted tabular-nums">
            {filtered.length} matching transactions
          </p>
        </div>

        <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/35 p-4 sm:p-5">
          <p className="text-sm font-bold text-black">Success Rate</p>
          <p className="mt-2 font-heading text-xl font-extrabold text-emerald-700 tabular-nums">
            {successRate}%
          </p>
          <p className="mt-1 text-xs text-ink-muted tabular-nums">
            {completedCount} completed checkouts
          </p>
        </div>

        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm font-bold text-black">Refunds &amp; Failures</p>
          <p className="mt-2 font-heading text-xl font-extrabold text-ink tabular-nums">
            {failedOrRefunded.length}
          </p>
          <p className="mt-1 text-xs text-ink-muted tabular-nums">
            GHS {formatMoney(failedOrRefunded.reduce((s, t) => s + t.amount, 0))} impacted
          </p>
        </div>

        <div
          className={`rounded-xl border p-4 sm:p-5 ${
            flaggedCount > 0 ? 'border-amber-200/80 bg-amber-50/35' : 'border-divider bg-surface'
          }`}
        >
          <p className="text-sm font-bold text-black">Flagged for Review</p>
          <p
            className={`mt-2 font-heading text-xl font-extrabold tabular-nums ${
              flaggedCount > 0 ? 'text-amber-800' : 'text-ink'
            }`}
          >
            {flaggedCount}
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            {flaggedCount > 0 ? 'Requires compliance check' : 'No active fraud flags'}
          </p>
        </div>
      </div>

      {/* Transactions Table */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-divider/80 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by merchant"
              value={merchantFilter}
              onChange={(e) => {
                setMerchantFilter(e.target.value)
                setCurrentPage(1)
              }}
              className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
            >
              <option value="All">All Companies</option>
              {platformBusinesses.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by payment method"
              value={methodFilter}
              onChange={(e) => {
                setMethodFilter(e.target.value as 'All' | PlatformTxPaymentMethod)
                setCurrentPage(1)
              }}
              className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
            >
              <option value="All">All Payment Methods</option>
              <option value="Cash">Cash</option>
              <option value="Mobile Money">Mobile Money</option>
              <option value="Card">Card</option>
              <option value="Bank Transfer">Bank Transfer</option>
            </select>

            <select
              aria-label="Filter by status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as 'All' | PlatformTxStatus)
                setCurrentPage(1)
              }}
              className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
            >
              <option value="All">All Statuses</option>
              <option value="Completed">Completed</option>
              <option value="Refunded">Refunded</option>
              <option value="Failed">Failed</option>
              <option value="Flagged">Flagged</option>
            </select>
          </div>

          <div className="relative w-full lg:w-64">
            <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted" />
            <input
              type="text"
              placeholder="Search ref, terminal, cashier..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setCurrentPage(1)
              }}
              className="h-8.5 w-full rounded-lg border border-divider bg-surface pl-8 pr-3 text-xs text-ink focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[880px] text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                <th className="py-2.5 px-4">Reference &amp; Time</th>
                <th className="py-2.5 px-3">Company / Branch</th>
                <th className="py-2.5 px-3">Terminal / Cashier</th>
                <th className="py-2.5 px-3">Method</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-3">Settlement</th>
                <th className="py-2.5 px-3 text-right">Amount</th>
                <th className="py-2.5 px-4 text-right">Compliance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/60">
              {paginated.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-xs text-ink-muted">
                    No transactions match the selected filters.
                  </td>
                </tr>
              ) : (
                paginated.map((tx) => (
                  <tr key={tx.id} className="hover:bg-app/40 transition-colors">
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-mono font-semibold text-ink">{tx.reference}</div>
                      <div className="text-[11px] text-ink-muted tabular-nums">{tx.timestamp}</div>
                    </td>
                    <td className="py-3 px-3">
                      <Link
                        to={`/platform/businesses/${tx.businessId}`}
                        className="font-semibold text-ink hover:text-primary hover:underline"
                      >
                        {tx.businessName}
                      </Link>
                      <div className="text-[11px] text-ink-muted">{tx.branchName}</div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="font-mono text-xs text-ink">{tx.terminalCode}</div>
                      <div className="text-[11px] text-ink-muted">{tx.cashierName}</div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap text-ink">{tx.paymentMethod}</td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusPill(tx.status)}`}>
                        {tx.status}
                      </span>
                      {tx.flagReason && (
                        <div className="text-[10px] text-amber-800 mt-0.5 max-w-[160px] truncate" title={tx.flagReason}>
                          {tx.flagReason}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${settlePill(tx.settlementStatus)}`}>
                        {tx.settlementStatus}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-right font-semibold text-ink tabular-nums whitespace-nowrap">
                      {tx.currency} {formatMoney(tx.amount)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {tx.status === 'Flagged' ? (
                        <button
                          type="button"
                          onClick={() => {
                            flagPlatformTransaction(tx.id, false, 'Cleared after Super Admin review')
                            setNotice(`Cleared fraud flag on ${tx.reference}.`)
                          }}
                          className="text-xs font-semibold text-emerald-700 hover:underline cursor-pointer"
                        >
                          Clear Flag
                        </button>
                      ) : tx.status === 'Completed' ? (
                        <button
                          type="button"
                          onClick={() => {
                            flagPlatformTransaction(tx.id, true, 'Manual Super Admin compliance review')
                            setNotice(`Flagged ${tx.reference} for compliance review.`)
                          }}
                          className="text-xs font-semibold text-amber-800 hover:underline cursor-pointer"
                        >
                          Flag
                        </button>
                      ) : (
                        <span className="text-[11px] text-ink-muted">—</span>
                      )}
                    </td>
                  </tr>
                ))
              )}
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
            itemLabel="transactions"
          />
        )}
      </section>
    </div>
  )
}

export default PlatformTransactionsPage
