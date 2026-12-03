import { useMemo, useState } from 'react'
import { Link, useParams } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import { downloadCsvFile } from '../../../shared/lib/exportUtils'
import { Alert } from '../../../shared/ui/Alert'
import { TablePagination } from '../../../shared/ui/TablePagination'
import {
  ArrowLeftIcon,
  DownloadIcon,
  PrinterIcon,
  ShoppingCartIcon,
} from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { useSales } from '../../sales/context/useSales'
import { formatMoney } from '../../sales/data/mockSales'
import { printSaleReceipt } from '../../sales/lib/printReceipt'
import type { SaleRecord } from '../../sales/types'
import { useSettings } from '../../settings'

export function CustomerDetailPage() {
  const { id } = useParams<{ id: string }>()
  const { session } = useAuth()
  const { settings } = useSettings()
  const { customers } = useWorkspaceData()
  const { sales, reprintSale } = useSales()

  const currency = session?.activeBusiness.currency || 'GHS'
  const customer = customers.find((c) => c.id === id)

  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(8)
  const [notice, setNotice] = useState<string | null>(null)

  const customerSales = useMemo(() => {
    if (!customer) return []
    const cleanPhone = customer.phone?.replace(/\s+/g, '')
    return sales.filter((s) => {
      if (s.customerName && s.customerName.toLowerCase() === customer.name.toLowerCase()) {
        return true
      }
      if (cleanPhone && s.customerPhone && s.customerPhone.replace(/\s+/g, '') === cleanPhone) {
        return true
      }
      return false
    })
  }, [customer, sales])

  if (!customer) {
    return (
      <div className="space-y-4 pb-10">
        <Alert variant="warning">Customer not found.</Alert>
        <Link
          to="/customers"
          className="inline-flex items-center gap-1.5 h-9.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          <span>Back to Customers</span>
        </Link>
      </div>
    )
  }

  const totalSpent = customerSales.reduce(
    (sum, s) => sum + Math.max(0, s.totalAmount - s.refundedAmount),
    0,
  )
  const totalRefunded = customerSales.reduce((sum, s) => sum + s.refundedAmount, 0)
  const totalItems = customerSales.reduce(
    (sum, s) =>
      sum + s.lines.reduce((lineSum, l) => lineSum + Math.max(0, l.quantity - l.refundedQty), 0),
    0,
  )
  const lastSale = customerSales[0]

  const totalPages = Math.max(1, Math.ceil(customerSales.length / pageSize))
  const safePage = Math.min(currentPage, totalPages)
  const paginatedSales = customerSales.slice((safePage - 1) * pageSize, safePage * pageSize)

  const handlePrintReceipt = (sale: SaleRecord) => {
    try {
      const nextCount = reprintSale(sale.id)
      printSaleReceipt({ ...sale, reprintCount: nextCount }, currency, settings)
      setNotice(`Print dialog opened for receipt ${sale.id}.`)
    } catch {
      setNotice(`Could not open print dialog for ${sale.id}.`)
    }
  }

  const handleExportPurchases = () => {
    downloadCsvFile(`customer_${customer.name.toLowerCase().replace(/\s+/g, '_')}_purchases.csv`, [
      ['Receipt', 'Date', 'Time', 'Shop', 'Tender', 'Items', `Total (${currency})`, `Refunded (${currency})`, 'Status'],
      ...customerSales.map((s) => [
        s.id,
        s.date,
        s.time,
        s.branchName,
        s.tender,
        s.lines.map((l) => `${l.quantity}x ${l.name}`).join('; '),
        s.totalAmount,
        s.refundedAmount,
        s.status,
      ]),
    ])
    setNotice(`Exported ${customerSales.length} purchase records to CSV.`)
  }

  return (
    <div className="space-y-5 pb-10">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to="/customers"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition"
            aria-label="Back to customers"
          >
            <ArrowLeftIcon className="h-4 w-4" />
          </Link>
          <div className="min-w-0">
            <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink truncate">
              {customer.name}
            </h1>
            <p className="text-xs text-ink-muted truncate">
              {customer.company ? `${customer.company} · ` : ''}
              Customer since {new Date(customer.createdAt).toLocaleDateString()}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={customerSales.length === 0}
            onClick={handleExportPurchases}
            className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app disabled:opacity-45 transition cursor-pointer"
          >
            <DownloadIcon className="h-3.5 w-3.5 text-ink-muted" />
            <span>Export CSV</span>
          </button>
          <Link
            to={`/customers/${customer.id}/edit`}
            className="inline-flex items-center h-9 rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:border-primary/40 hover:text-primary transition"
          >
            Edit Profile
          </Link>
          <Link
            to="/pos"
            className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-primary px-3.5 text-xs font-semibold text-on-primary hover:bg-primary-hover transition"
          >
            <ShoppingCartIcon className="h-3.5 w-3.5" />
            <span>New Sale</span>
          </Link>
        </div>
      </div>

      {notice && (
        <Alert variant="info" onDismiss={() => setNotice(null)} className="text-sm">
          {notice}
        </Alert>
      )}

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-primary/25 bg-selected/30 p-4 sm:p-5">
          <p className="text-sm sm:text-base font-bold text-black">Total Spent</p>
          <p className="mt-2 font-heading text-xl sm:text-2xl font-extrabold text-primary tabular-nums truncate">
            {currency} {formatMoney(totalSpent)}
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            {totalRefunded > 0
              ? `Refunded ${currency} ${formatMoney(totalRefunded)}`
              : 'Net lifetime spend'}
          </p>
        </div>
        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm sm:text-base font-bold text-black">Orders</p>
          <p className="mt-2 font-heading text-xl sm:text-2xl font-extrabold text-ink tabular-nums">
            {customerSales.length}
          </p>
          <p className="mt-1 text-xs text-ink-muted">Completed receipts</p>
        </div>
        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm sm:text-base font-bold text-black">Items Bought</p>
          <p className="mt-2 font-heading text-xl sm:text-2xl font-extrabold text-ink tabular-nums">
            {totalItems}
          </p>
          <p className="mt-1 text-xs text-ink-muted">Net units purchased</p>
        </div>
        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm sm:text-base font-bold text-black">Last Purchase</p>
          <p className="mt-2 font-heading text-lg sm:text-xl font-extrabold text-ink truncate">
            {lastSale ? lastSale.dateLabel : '—'}
          </p>
          <p className="mt-1 text-xs text-ink-muted truncate">
            {lastSale ? `${lastSale.time} · ${lastSale.branchName}` : 'No purchases yet'}
          </p>
        </div>
      </div>

      {/* Contact & Profile Details Card */}
      <section className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
        <h2 className="font-heading text-sm sm:text-base font-bold text-black mb-3">
          Customer Details
        </h2>
        <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs sm:text-sm">
          <div>
            <dt className="text-xs text-ink-muted">Phone</dt>
            <dd className="mt-0.5 font-semibold text-ink tabular-nums">{customer.phone || '—'}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-muted">Email</dt>
            <dd className="mt-0.5 font-semibold text-ink break-all">{customer.email || '—'}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-muted">Company</dt>
            <dd className="mt-0.5 font-semibold text-ink">{customer.company || 'Individual'}</dd>
          </div>
          <div>
            <dt className="text-xs text-ink-muted">Notes</dt>
            <dd className="mt-0.5 text-ink">{customer.notes || '—'}</dd>
          </div>
        </dl>
      </section>

      {/* Complete Purchase History Table */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="flex items-center justify-between gap-2 border-b border-divider px-4 py-3">
          <h2 className="font-heading text-sm sm:text-base font-bold text-black">
            Purchase History ({customerSales.length})
          </h2>
          <Link to="/sales" className="text-xs font-medium text-primary hover:underline">
            All Sales
          </Link>
        </div>

        <div className="overflow-x-auto">
          {paginatedSales.length === 0 ? (
            <div className="px-4 py-10 text-center space-y-2">
              <p className="text-sm text-ink-muted">
                No POS purchases linked to {customer.name} yet.
              </p>
              <Link
                to="/pos"
                className="inline-flex items-center gap-1.5 h-8.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-on-primary"
              >
                Create a Sale at POS
              </Link>
            </div>
          ) : (
            <table className="w-full min-w-[700px] text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  <th className="px-4 py-2.5">Receipt / Date</th>
                  <th className="px-3 py-2.5">Items Purchased</th>
                  <th className="px-3 py-2.5">Shop / Payment</th>
                  <th className="px-3 py-2.5 text-right">Amount</th>
                  <th className="px-3 py-2.5 text-right">Status</th>
                  <th className="px-4 py-2.5 text-right">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider/60">
                {paginatedSales.map((sale) => (
                  <tr key={sale.id} className="hover:bg-app/40 transition-colors">
                    <td className="px-4 py-3 whitespace-nowrap">
                      <div className="font-mono text-xs font-semibold text-ink">{sale.id}</div>
                      <div className="text-[11px] text-ink-muted">
                        {sale.date} · {sale.time}
                      </div>
                    </td>
                    <td className="px-3 py-3 max-w-xs">
                      <ul className="space-y-0.5 text-xs text-ink">
                        {sale.lines.map((line) => (
                          <li key={line.id} className="truncate">
                            <span className="font-semibold tabular-nums">{line.quantity}×</span>{' '}
                            {line.name}
                            {line.refundedQty > 0 && (
                              <span className="ml-1 text-rose-700">({line.refundedQty} refunded)</span>
                            )}
                          </li>
                        ))}
                      </ul>
                    </td>
                    <td className="px-3 py-3 whitespace-nowrap">
                      <div className="text-ink font-medium">{sale.branchName}</div>
                      <div className="text-[11px] text-ink-muted">{sale.tender}</div>
                    </td>
                    <td className="px-3 py-3 text-right font-semibold text-ink tabular-nums whitespace-nowrap">
                      {currency} {formatMoney(sale.totalAmount)}
                      {sale.refundedAmount > 0 && (
                        <div className="text-[11px] font-normal text-rose-700">
                          -{currency} {formatMoney(sale.refundedAmount)}
                        </div>
                      )}
                    </td>
                    <td className="px-3 py-3 text-right whitespace-nowrap">
                      <span
                        className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          sale.status === 'Confirmed'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                            : sale.status === 'Refunded'
                              ? 'bg-rose-50 text-rose-800 border border-rose-200/80'
                              : 'bg-amber-50 text-amber-900 border border-amber-200/80'
                        }`}
                      >
                        {sale.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handlePrintReceipt(sale)}
                        className="inline-flex items-center gap-1 h-8 rounded-lg border border-divider bg-surface px-2.5 text-xs font-semibold text-ink hover:border-primary/40 hover:text-primary transition cursor-pointer"
                      >
                        <PrinterIcon className="h-3.5 w-3.5" />
                        <span>Print</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {customerSales.length > pageSize && (
          <TablePagination
            currentPage={safePage}
            totalItems={customerSales.length}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={(s) => {
              setPageSize(s)
              setCurrentPage(1)
            }}
            itemLabel="purchases"
          />
        )}
      </section>
    </div>
  )
}

export default CustomerDetailPage
