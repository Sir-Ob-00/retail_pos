import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import type {
  ExpenseCategory,
  ExpenseRecord,
  ExpenseStatus,
} from '../../../app/context/workspaceDataDef'
import { Alert } from '../../../shared/ui/Alert'
import { ArrowLeftIcon, CheckCircleIcon } from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'

const CATEGORIES: ExpenseCategory[] = [
  'Rent',
  'Utilities & Internet',
  'Staff Salaries',
  'Delivery & Logistics',
  'Marketing',
  'Shop Maintenance',
  'Other',
]

const PAYMENT_METHODS: ExpenseRecord['paymentMethod'][] = [
  'Bank Transfer',
  'Mobile Money',
  'Cash',
  'Card',
]

export function ExpenseFormPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { session, user } = useAuth()
  const { expenses, addExpense, updateExpense } = useWorkspaceData()

  const branches = session?.activeBusiness.branches || []
  const currency = session?.activeBusiness.currency || 'GHS'
  const existing = id ? expenses.find((e) => e.id === id) : undefined
  const isEditing = Boolean(existing)

  const [title, setTitle] = useState(existing?.title || '')
  const [category, setCategory] = useState<ExpenseCategory>(existing?.category || 'Utilities & Internet')
  const [branchId, setBranchId] = useState(
    existing?.branchId || session?.activeBranch?.id || branches[0]?.id || '',
  )
  const [vendor, setVendor] = useState(existing?.vendor || '')
  const [amount, setAmount] = useState(existing ? String(existing.amount) : '')
  const [date, setDate] = useState(existing?.date || new Date().toISOString().slice(0, 10))
  const [paymentMethod, setPaymentMethod] = useState<ExpenseRecord['paymentMethod']>(
    existing?.paymentMethod || 'Bank Transfer',
  )
  const [status, setStatus] = useState<ExpenseStatus>(existing?.status || 'Paid')
  const [reference, setReference] = useState(existing?.reference || '')
  const [notes, setNotes] = useState(existing?.notes || '')
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    const numericAmount = Number(amount)
    if (!title.trim() || !vendor.trim()) {
      setError('Title and vendor are required.')
      return
    }
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setError('Amount must be greater than 0.')
      return
    }

    const branch = branches.find((b) => b.id === branchId) || branches[0]
    const payload = {
      title: title.trim(),
      category,
      branchId: branch?.id || 'br_osu',
      branchName: branch?.name || 'Osu Flagship',
      vendor: vendor.trim(),
      amount: numericAmount,
      date,
      paymentMethod,
      status,
      reference: reference.trim() || undefined,
      notes: notes.trim() || undefined,
      createdBy: existing?.createdBy || user?.fullName || 'Store Owner',
    }

    if (existing) {
      updateExpense(existing.id, payload)
      navigate('/expenses', { state: { notice: `Updated expense "${payload.title}".` } })
    } else {
      addExpense(payload)
      navigate('/expenses', { state: { notice: `Recorded expense "${payload.title}".` } })
    }
  }

  return (
    <div className="space-y-4 pb-10 max-w-2xl">
      <div className="flex items-center gap-3">
        <Link
          to="/expenses"
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition"
          aria-label="Back to expenses"
        >
          <ArrowLeftIcon className="h-4 w-4" />
        </Link>
        <div>
          <h1 className="font-heading text-lg sm:text-xl font-bold text-ink">
            {isEditing ? `Edit Expense · ${existing?.id}` : 'Record Expense'}
          </h1>
          <p className="text-xs text-ink-muted">
            Log operating costs per shop to track true net profit
          </p>
        </div>
      </div>

      {error && (
        <Alert variant="danger" onDismiss={() => setError(null)} className="text-sm">
          {error}
        </Alert>
      )}

      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-divider bg-surface p-5 space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="sm:col-span-2 space-y-1.5">
            <label htmlFor="exp-title" className="text-xs font-semibold text-ink">
              Expense Description *
            </label>
            <input
              id="exp-title"
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Monthly Fiber Internet & Power"
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="exp-category" className="text-xs font-semibold text-ink">
              Category
            </label>
            <select
              id="exp-category"
              value={category}
              onChange={(e) => setCategory(e.target.value as ExpenseCategory)}
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink cursor-pointer"
            >
              {CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="exp-branch" className="text-xs font-semibold text-ink">
              Shop / Branch
            </label>
            <select
              id="exp-branch"
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink cursor-pointer"
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="exp-vendor" className="text-xs font-semibold text-ink">
              Vendor / Payee *
            </label>
            <input
              id="exp-vendor"
              type="text"
              required
              value={vendor}
              onChange={(e) => setVendor(e.target.value)}
              placeholder="e.g. ECG Ghana"
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="exp-amount" className="text-xs font-semibold text-ink">
              Amount ({currency}) *
            </label>
            <input
              id="exp-amount"
              type="number"
              min="0.01"
              step="0.01"
              required
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              placeholder="0.00"
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm font-semibold tabular-nums text-ink focus:border-primary focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="exp-date" className="text-xs font-semibold text-ink">
              Date
            </label>
            <input
              id="exp-date"
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="exp-method" className="text-xs font-semibold text-ink">
              Payment Method
            </label>
            <select
              id="exp-method"
              value={paymentMethod}
              onChange={(e) => setPaymentMethod(e.target.value as ExpenseRecord['paymentMethod'])}
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink cursor-pointer"
            >
              {PAYMENT_METHODS.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="exp-status" className="text-xs font-semibold text-ink">
              Status
            </label>
            <select
              id="exp-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as ExpenseStatus)}
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink cursor-pointer"
            >
              <option value="Paid">Paid</option>
              <option value="Unpaid">Unpaid</option>
              <option value="Recurring">Recurring</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="exp-ref" className="text-xs font-semibold text-ink">
              Receipt / Bill Reference
            </label>
            <input
              id="exp-ref"
              type="text"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="e.g. INV-8821"
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 font-mono text-sm text-ink focus:border-primary focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2 space-y-1.5">
            <label htmlFor="exp-notes" className="text-xs font-semibold text-ink">
              Notes (Optional)
            </label>
            <textarea
              id="exp-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-lg border border-divider bg-surface p-3 text-sm text-ink focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-divider/60">
          <Link
            to="/expenses"
            className="inline-flex h-9.5 items-center rounded-lg border border-divider bg-surface px-4 text-xs font-semibold text-ink hover:bg-app transition"
          >
            Cancel
          </Link>
          <button
            type="submit"
            className="inline-flex h-9.5 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer"
          >
            <CheckCircleIcon className="h-4 w-4" />
            <span>{isEditing ? 'Save Changes' : 'Save Expense'}</span>
          </button>
        </div>
      </form>
    </div>
  )
}

export default ExpenseFormPage
