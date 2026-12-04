import { useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import { Alert } from '../../../shared/ui/Alert'
import { ArrowLeftIcon, CheckCircleIcon, PlusIcon } from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { formatMoney } from '../../sales/data/mockSales'

export function SupplierDetailPage() {
  const { id } = useParams<{ id: string }>()
  const { session } = useAuth()
  const { suppliers, deliveries, recordSupplierPayment } = useWorkspaceData()
  const currency = session?.activeBusiness.currency || 'GHS'

  const supplier = suppliers.find((s) => s.id === id)
  const [payAmount, setPayAmount] = useState('')
  const [payRef, setPayRef] = useState('')
  const [notice, setNotice] = useState<string | null>(null)

  if (!supplier) {
    return (
      <div className="space-y-4 pb-10">
        <Alert variant="warning">Supplier not found.</Alert>
        <Link
          to="/suppliers"
          className="inline-flex items-center gap-1.5 h-9.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          <span>Back to Suppliers</span>
        </Link>
      </div>
    )
  }

  const supplierDeliveries = deliveries.filter(
    (d) => d.supplier.toLowerCase() === supplier.name.toLowerCase(),
  )
  const totalSupplied = supplierDeliveries.reduce((sum, d) => sum + d.totalCost, 0)
  const totalUnits = supplierDeliveries.reduce((sum, d) => sum + d.totalUnits, 0)

  const handleRecordPayment = (e: FormEvent) => {
    e.preventDefault()
    const amt = Number(payAmount)
    if (!Number.isFinite(amt) || amt <= 0) return
    recordSupplierPayment(supplier.id, amt, payRef.trim() || undefined)
    setPayAmount('')
    setPayRef('')
    setNotice(`Recorded payment of ${currency} ${formatMoney(amt)} to ${supplier.name}.`)
  }

  return (
    <div className="space-y-5 pb-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to="/suppliers"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition"
            aria-label="Back to suppliers"
          >
            <ArrowLeftIcon className="h-4 w-4" />
          </Link>
          <div className="min-w-0">
            <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink truncate">
              {supplier.name}
            </h1>
            <p className="text-xs text-ink-muted">
              Terms: {supplier.paymentTerms} · Contact: {supplier.contactName || '—'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Link
            to={`/suppliers/${supplier.id}/edit`}
            className="inline-flex items-center h-9 rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:border-primary/40 hover:text-primary transition"
          >
            Edit Supplier
          </Link>
          <Link
            to="/inventory/receive"
            className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-primary px-3.5 text-xs font-semibold text-on-primary hover:bg-primary-hover transition"
          >
            <PlusIcon className="h-4 w-4" />
            <span>Receive Stock</span>
          </Link>
        </div>
      </div>

      {notice && (
        <Alert variant="success" onDismiss={() => setNotice(null)} className="text-sm">
          {notice}
        </Alert>
      )}

      {/* 3 KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="rounded-xl border border-primary/25 bg-selected/30 p-4 sm:p-5">
          <p className="text-sm sm:text-base font-bold text-black">Total Supplied</p>
          <p className="mt-2 font-heading text-xl sm:text-2xl font-extrabold text-primary tabular-nums">
            {currency} {formatMoney(totalSupplied)}
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            {supplierDeliveries.length} GRNs · +{totalUnits} units
          </p>
        </div>
        <div
          className={`rounded-xl border p-4 sm:p-5 ${
            supplier.outstandingBalance > 0
              ? 'border-amber-200/80 bg-amber-50/35'
              : 'border-emerald-200/80 bg-emerald-50/35'
          }`}
        >
          <p className="text-sm sm:text-base font-bold text-black">Payable Balance</p>
          <p
            className={`mt-2 font-heading text-xl sm:text-2xl font-extrabold tabular-nums ${
              supplier.outstandingBalance > 0 ? 'text-amber-800' : 'text-emerald-700'
            }`}
          >
            {currency} {formatMoney(supplier.outstandingBalance)}
          </p>
          <p className="mt-1 text-xs text-ink-muted">{supplier.paymentTerms}</p>
        </div>
        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm sm:text-base font-bold text-black">Contact</p>
          <p className="mt-2 text-sm font-semibold text-ink tabular-nums">{supplier.phone || '—'}</p>
          <p className="mt-1 text-xs text-ink-muted truncate">{supplier.email || '—'}</p>
        </div>
      </div>

      {/* Record Supplier Payment */}
      {supplier.outstandingBalance > 0 && (
        <form
          onSubmit={handleRecordPayment}
          className="rounded-xl border border-divider bg-surface p-4 sm:p-5 flex flex-col sm:flex-row sm:items-end gap-3"
        >
          <div className="flex-1 space-y-1">
            <label htmlFor="sup-pay-amt" className="text-xs font-semibold text-ink">
              Record Payment ({currency})
            </label>
            <input
              id="sup-pay-amt"
              type="number"
              min="1"
              max={supplier.outstandingBalance}
              step="0.01"
              required
              placeholder={supplier.outstandingBalance.toFixed(2)}
              value={payAmount}
              onChange={(e) => setPayAmount(e.target.value)}
              className="h-9.5 w-full rounded-lg border border-divider bg-surface px-3 text-sm font-semibold tabular-nums text-ink focus:border-primary focus:outline-none"
            />
          </div>
          <div className="flex-1 space-y-1">
            <label htmlFor="sup-pay-ref" className="text-xs font-semibold text-ink">
              Bank / Transfer Reference
            </label>
            <input
              id="sup-pay-ref"
              type="text"
              placeholder="e.g. TXN-99210"
              value={payRef}
              onChange={(e) => setPayRef(e.target.value)}
              className="h-9.5 w-full rounded-lg border border-divider bg-surface px-3 font-mono text-sm text-ink focus:border-primary focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="inline-flex h-9.5 items-center justify-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer shrink-0"
          >
            <CheckCircleIcon className="h-4 w-4" />
            <span>Record Payment</span>
          </button>
        </form>
      )}

      {/* Linked GRN Deliveries */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="border-b border-divider px-4 py-3 flex items-center justify-between">
          <h2 className="font-heading text-sm sm:text-base font-bold text-black">
            Posted Deliveries ({supplierDeliveries.length})
          </h2>
        </div>
        {supplierDeliveries.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-ink-muted">
            No posted deliveries from this supplier yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  <th className="px-4 py-2.5">GRN / Ref</th>
                  <th className="px-3 py-2.5">Branch</th>
                  <th className="px-3 py-2.5 text-center">Units</th>
                  <th className="px-3 py-2.5 text-right">Total Cost</th>
                  <th className="px-4 py-2.5 text-right">Receipt</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider/60">
                {supplierDeliveries.map((del) => (
                  <tr key={del.id} className="hover:bg-app/40 transition-colors">
                    <td className="px-4 py-3">
                      <div className="font-mono text-xs font-semibold text-ink">{del.id}</div>
                      <div className="text-[11px] text-ink-muted">Ref: {del.deliveryReference}</div>
                    </td>
                    <td className="px-3 py-3">
                      <div className="text-ink font-medium">{del.branchName}</div>
                      <div className="text-[11px] text-ink-muted">
                        {new Date(del.receivedAt).toLocaleDateString()} · {del.receivedBy}
                      </div>
                    </td>
                    <td className="px-3 py-3 text-center font-semibold text-emerald-700 tabular-nums">
                      +{del.totalUnits}
                    </td>
                    <td className="px-3 py-3 text-right font-semibold text-ink tabular-nums">
                      {currency} {formatMoney(del.totalCost)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        to={`/inventory/deliveries/${del.id}`}
                        className="text-xs font-semibold text-primary hover:underline"
                      >
                        View GRN
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}

export default SupplierDetailPage
