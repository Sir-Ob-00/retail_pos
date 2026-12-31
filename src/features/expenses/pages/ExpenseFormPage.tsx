import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { extractErrorMessage } from '../../../shared/api/httpClient'
import { formatMoney, toMinor } from '../../../shared/lib/money'
import { Alert } from '../../../shared/ui/Alert'
import {
  ArrowLeftIcon,
  CheckCircleIcon,
  PlusIcon,
  ReceiptIcon,
  StoreIcon,
} from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { createExpense, getExpense, listExpenses, updateExpense } from '../api/expensesApi'
import { listSuppliers } from '../../suppliers/api/suppliersApi'
import {
  CATEGORY_KEY,
  EXPENSE_CATEGORIES,
  EXPENSE_PAYMENT_METHODS,
  METHOD_KEY,
  STATUS_KEY,
  expenseStatusPill,
  formatExpenseDate,
  toExpenseRecord,
  type ExpenseCategory,
  type ExpensePaymentMethodLabel,
  type ExpenseRecord,
  type ExpenseStatus,
} from '../lib/expenseHelpers'

interface ShopOption {
  id: string
  name: string
}

interface ExpenseFormContentProps {
  existing?: ExpenseRecord
  currency: string
  actorName: string
  defaultBranchId: string
  shops: ShopOption[]
  vendorSuggestions: string[]
  token: string
  businessId: string
}

function ExpenseFormContent({
  existing,
  currency,
  actorName,
  defaultBranchId,
  shops,
  vendorSuggestions,
  token,
  businessId,
}: ExpenseFormContentProps) {
  const navigate = useNavigate()
  const [saving, setSaving] = useState(false)
  const isEditing = Boolean(existing)

  const [title, setTitle] = useState(existing?.title || '')
  const [category, setCategory] = useState<ExpenseCategory>(
    existing?.category || 'Utilities & Internet',
  )
  const [branchId, setBranchId] = useState(
    existing?.branchId || defaultBranchId || shops[0]?.id || '',
  )
  const [vendor, setVendor] = useState(existing?.vendor || '')
  const [amount, setAmount] = useState(existing ? String(existing.amount) : '')
  const [date, setDate] = useState(existing?.date || new Date().toISOString().slice(0, 10))
  const [paymentMethod, setPaymentMethod] = useState<ExpensePaymentMethodLabel>(
    existing?.paymentMethod || 'Bank Transfer',
  )
  const [status, setStatus] = useState<ExpenseStatus>(existing?.status || 'Paid')
  const [reference, setReference] = useState(existing?.reference || '')
  const [notes, setNotes] = useState(existing?.notes || '')
  const [error, setError] = useState<string | null>(null)
  const [savedNotice, setSavedNotice] = useState<string | null>(null)

  const selectedShop = shops.find((s) => s.id === branchId) || shops[0]
  const parsedAmount = Number(amount)
  const previewAmount = Number.isFinite(parsedAmount) && parsedAmount > 0 ? parsedAmount : 0

  const validateAndBuild = () => {
    const cleanTitle = title.trim()
    const cleanVendor = vendor.trim()
    if (!cleanTitle) {
      setError('Expense description is required.')
      return null
    }
    if (!cleanVendor) {
      setError('Vendor / payee name is required.')
      return null
    }
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError('Amount must be greater than zero.')
      return null
    }
    if (!date.trim()) {
      setError('Expense date is required.')
      return null
    }

    return {
      title: cleanTitle,
      category,
      branchId: selectedShop?.id || existing?.branchId || '',
      branchName: selectedShop?.name || existing?.branchName || '',
      vendor: cleanVendor,
      amount: Number(parsedAmount.toFixed(2)),
      date: date.trim(),
      paymentMethod,
      status,
      reference: reference.trim() || undefined,
      notes: notes.trim() || undefined,
      createdBy: existing?.createdBy || actorName,
    }
  }

  const submitForm = async (addAnother: boolean) => {
    setError(null)
    setSavedNotice(null)
    const payload = validateAndBuild()
    if (!payload) return
    if (!payload.branchId) {
      setError('Choose the shop this expense belongs to.')
      return
    }

    const body = {
      title: payload.title,
      category: CATEGORY_KEY[payload.category],
      vendor: payload.vendor,
      amountMinor: toMinor(payload.amount),
      date: payload.date,
      status: STATUS_KEY[payload.status],
      paymentMethod: METHOD_KEY[payload.paymentMethod],
      reference: payload.reference ?? null,
      notes: payload.notes ?? null,
      branchId: payload.branchId,
    }

    setSaving(true)
    try {
      if (existing) {
        await updateExpense(token, businessId, existing.id, existing.version, body)
        navigate(`/expenses/${encodeURIComponent(existing.id)}`, {
          state: { notice: `Updated expense "${payload.title}".` },
        })
        return
      }
      await createExpense(token, businessId, body)
    } catch (cause) {
      setError(extractErrorMessage(cause, 'Could not save the expense.'))
      return
    } finally {
      setSaving(false)
    }

    if (addAnother) {
      setTitle('')
      setVendor('')
      setAmount('')
      setReference('')
      setNotes('')
      setSavedNotice(`Recorded expense "${payload.title}". You can log another expense below.`)
    } else {
      navigate('/expenses', {
        state: { notice: `Recorded expense "${payload.title}".` },
      })
    }
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    void submitForm(false)
  }

  const backHref = existing ? `/expenses/${encodeURIComponent(existing.id)}` : '/expenses'

  return (
    <div className="space-y-5 pb-10">
      {/* Header */}
      <div className="flex items-center gap-3 min-w-0">
        <Link
          to={backHref}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition"
          aria-label="Back to expenses"
        >
          <ArrowLeftIcon className="h-4 w-4" />
        </Link>
        <div className="min-w-0">
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink truncate">
            {isEditing ? `Edit Expense · ${existing?.id}` : 'Record Expense'}
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Log operating costs per shop to track net profit and upcoming bills
          </p>
        </div>
      </div>

      {error && (
        <Alert variant="danger" onDismiss={() => setError(null)} className="text-sm">
          {error}
        </Alert>
      )}
      {savedNotice && (
        <Alert variant="success" onDismiss={() => setSavedNotice(null)} className="text-sm">
          {savedNotice}
        </Alert>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Form Column */}
        <div className="lg:col-span-8 space-y-5">
          {/* Card 1: Expense Details */}
          <section className="rounded-xl border border-divider bg-surface overflow-hidden">
            <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <h2 className="font-heading text-sm font-bold text-black">Expense Details</h2>
            </div>
            <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none cursor-pointer"
                >
                  {EXPENSE_CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="exp-branch" className="text-xs font-semibold text-ink">
                  Shop
                </label>
                <select
                  id="exp-branch"
                  value={branchId}
                  onChange={(e) => setBranchId(e.target.value)}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none cursor-pointer"
                >
                  {shops.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="sm:col-span-2 space-y-1.5">
                <label htmlFor="exp-vendor" className="text-xs font-semibold text-ink">
                  Vendor / Payee *
                </label>
                <input
                  id="exp-vendor"
                  type="text"
                  list="expense-vendor-suggestions"
                  required
                  value={vendor}
                  onChange={(e) => setVendor(e.target.value)}
                  placeholder="e.g. ECG Ghana or select an existing vendor..."
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
                />
                <datalist id="expense-vendor-suggestions">
                  {vendorSuggestions.map((item) => (
                    <option key={item} value={item} />
                  ))}
                </datalist>
              </div>
            </div>
          </section>

          {/* Card 2: Payment & Status */}
          <section className="rounded-xl border border-divider bg-surface overflow-hidden">
            <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <h2 className="font-heading text-sm font-bold text-black">Payment &amp; Status</h2>
            </div>
            <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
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
                  Expense Date *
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
                  onChange={(e) =>
                    setPaymentMethod(e.target.value as ExpensePaymentMethodLabel)
                  }
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none cursor-pointer"
                >
                  {EXPENSE_PAYMENT_METHODS.map((m) => (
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
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none cursor-pointer"
                >
                  <option value="Paid">Paid</option>
                  <option value="Unpaid">Unpaid</option>
                  <option value="Recurring">Recurring</option>
                </select>
              </div>
            </div>
          </section>

          {/* Card 3: Reference & Notes */}
          <section className="rounded-xl border border-divider bg-surface overflow-hidden">
            <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <h2 className="font-heading text-sm font-bold text-black">Reference &amp; Notes</h2>
            </div>
            <div className="p-5 space-y-4">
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

              <div className="space-y-1.5">
                <label htmlFor="exp-notes" className="text-xs font-semibold text-ink">
                  Notes (Optional)
                </label>
                <textarea
                  id="exp-notes"
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Bill breakdown, approval notes, or recurring billing details..."
                  className="w-full rounded-lg border border-divider bg-surface p-3 text-sm text-ink focus:border-primary focus:outline-none"
                />
              </div>
            </div>
          </section>

          {/* Action Footer */}
          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <Link
              to={backHref}
              className="inline-flex h-9.5 items-center rounded-lg border border-divider bg-surface px-4 text-xs sm:text-sm font-semibold text-ink hover:bg-app transition"
            >
              Cancel
            </Link>
            {!isEditing && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void submitForm(true)}
                className="inline-flex h-9.5 items-center gap-1.5 rounded-lg border border-primary/40 bg-surface px-4 text-xs sm:text-sm font-semibold text-primary hover:bg-selected/50 transition cursor-pointer"
              >
                <PlusIcon className="h-4 w-4" />
                <span>Save &amp; Record Another</span>
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-9.5 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer disabled:opacity-60"
            >
              <CheckCircleIcon className="h-4 w-4" />
              <span>{saving ? 'Saving…' : isEditing ? 'Save Changes' : 'Save Expense'}</span>
            </button>
          </div>
        </div>

        {/* Sticky Live Preview Sidebar */}
        <aside className="lg:col-span-4 lg:sticky lg:top-6 space-y-4">
          <div className="rounded-xl border border-divider bg-surface overflow-hidden">
            <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <h2 className="font-heading text-sm font-bold text-black">Expense Preview</h2>
            </div>

            <div className="p-4 space-y-4">
              {/* Compact Card Preview matching ExpensesPage */}
              <div className="relative rounded-xl border border-divider bg-surface p-3.5 space-y-3 shadow-2xs">
                <span
                  className={`absolute top-3 right-3 inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${expenseStatusPill(
                    status,
                  )}`}
                >
                  {status}
                </span>

                <div className="flex items-start gap-2.5 pr-18 min-w-0">
                  <div className="mt-0.5 flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <ReceiptIcon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <p className="font-heading text-sm font-bold text-ink truncate">
                      {title.trim() || 'Expense Description'}
                    </p>
                    <p className="text-[11px] text-ink-muted truncate mt-0.5">
                      {category} · {formatExpenseDate(date)}
                    </p>
                  </div>
                </div>

                <div className="rounded-lg bg-app/55 px-3 py-2 flex items-center justify-between gap-2">
                  <span className="font-heading text-sm font-extrabold text-ink tabular-nums truncate">
                    {currency} {formatMoney(previewAmount)}
                  </span>
                  <span className="text-[11px] font-medium text-ink-muted shrink-0">
                    {paymentMethod}
                  </span>
                </div>
              </div>

              <div className="space-y-2 text-xs text-ink-muted border-t border-divider/60 pt-3">
                <div className="flex items-center justify-between gap-2">
                  <span>Vendor</span>
                  <span className="font-semibold text-ink truncate">
                    {vendor.trim() || '—'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1">
                    <StoreIcon className="h-3.5 w-3.5" />
                    Shop
                  </span>
                  <span className="font-semibold text-ink truncate">
                    {selectedShop?.name || '—'}
                  </span>
                </div>
                {reference.trim() && (
                  <div className="flex items-center justify-between gap-2">
                    <span>Reference</span>
                    <span className="font-mono text-ink font-medium truncate">
                      {reference.trim()}
                    </span>
                  </div>
                )}
              </div>

              {notes.trim() && (
                <div className="rounded-lg bg-app/45 px-3 py-2.5 text-xs text-ink-muted border border-divider/60">
                  <p className="text-[10px] font-semibold uppercase tracking-wider mb-1">Notes</p>
                  <p className="text-ink whitespace-pre-line line-clamp-3">{notes.trim()}</p>
                </div>
              )}
            </div>
          </div>
        </aside>
      </form>
    </div>
  )
}

export function ExpenseFormPage() {
  const { id } = useParams<{ id: string }>()
  const { session, user } = useAuth()
  const token = session?.token || ''
  const businessId = session?.activeBusiness.businessId || ''
  const currency = session?.activeBusiness.currency || 'GHS'

  const [existing, setExisting] = useState<ExpenseRecord | undefined>(undefined)
  const [loading, setLoading] = useState(Boolean(id))
  const [loadError, setLoadError] = useState<string | null>(null)
  const [vendorSuggestions, setVendorSuggestions] = useState<string[]>([])

  useEffect(() => {
    if (!id || !token || !businessId) return
    const controller = new AbortController()
    void (async () => {
      setLoading(true)
      setLoadError(null)
      await getExpense(token, businessId, id, controller.signal)
        .then((e) => setExisting(toExpenseRecord(e)))
        .catch((cause) => {
          if (!controller.signal.aborted) setLoadError(extractErrorMessage(cause, 'Expense not found.'))
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false)
        })
    })()
    return () => controller.abort()
  }, [id, token, businessId])

  // Vendor suggestions: recent expense vendors + supplier names (best effort).
  useEffect(() => {
    if (!token || !businessId) return
    const controller = new AbortController()
    Promise.allSettled([
      listExpenses(token, businessId, { limit: 100, signal: controller.signal }),
      listSuppliers(token, businessId, { limit: 100, signal: controller.signal }),
    ]).then(([exp, sup]) => {
      if (controller.signal.aborted) return
      const set = new Set<string>()
      if (exp.status === 'fulfilled') for (const e of exp.value.items) if (e.vendor?.trim()) set.add(e.vendor.trim())
      if (sup.status === 'fulfilled') for (const s of sup.value.items) if (s.name.trim()) set.add(s.name.trim())
      setVendorSuggestions([...set].sort((a, b) => a.localeCompare(b)))
    })
    return () => controller.abort()
  }, [token, businessId])

  const sessionBranches = session?.activeBusiness.branches
  const shops = useMemo<ShopOption[]>(() => {
    const base = (sessionBranches || []).map((b) => ({ id: b.id, name: b.name }))
    if (existing && existing.branchId && !base.some((s) => s.id === existing.branchId)) {
      return [...base, { id: existing.branchId, name: existing.branchName }]
    }
    return base
  }, [sessionBranches, existing])

  if (id && loading) {
    return <div className="py-16 text-center text-sm text-ink-muted">Loading expense…</div>
  }

  if (id && !existing) {
    return (
      <div className="space-y-4 pb-10">
        <Alert variant="warning">{loadError || 'Expense not found.'}</Alert>
        <Link
          to="/expenses"
          className="inline-flex items-center gap-1.5 h-9.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover transition"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          <span>Back to Expenses</span>
        </Link>
      </div>
    )
  }

  return (
    <ExpenseFormContent
      key={existing ? `edit-${existing.id}-${businessId}` : `new-${businessId}`}
      existing={existing}
      currency={currency}
      actorName={user?.fullName || 'Store Owner'}
      defaultBranchId={session?.activeBranch?.id || shops[0]?.id || ''}
      shops={shops}
      vendorSuggestions={vendorSuggestions}
      token={token}
      businessId={businessId}
    />
  )
}

export default ExpenseFormPage
