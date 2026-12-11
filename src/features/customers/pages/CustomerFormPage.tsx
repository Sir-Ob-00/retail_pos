import { useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import { Alert } from '../../../shared/ui/Alert'
import {
  ArrowLeftIcon,
  BuildingIcon,
  CheckCircleIcon,
  MailIcon,
  UserIcon,
} from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { useSales } from '../../sales/context/useSales'
import { formatMoney } from '../../sales/data/mockSales'

function normalizePhone(phone: string) {
  return phone.replace(/[\s()-]+/g, '').toLowerCase()
}

export function CustomerFormPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { session } = useAuth()
  const { customers, addCustomer, updateCustomer } = useWorkspaceData()
  const { sales } = useSales()
  const currency = session?.activeBusiness.currency || 'GHS'

  const existing = id ? customers.find((c) => c.id === id) : undefined
  const isEditing = Boolean(id)

  const [name, setName] = useState(existing?.name || '')
  const [phone, setPhone] = useState(existing?.phone || '')
  const [email, setEmail] = useState(existing?.email || '')
  const [company, setCompany] = useState(existing?.company || '')
  const [notes, setNotes] = useState(existing?.notes || '')
  const [error, setError] = useState<string | null>(null)

  const existingStats = useMemo(() => {
    if (!existing) return null
    const cleanPhone = existing.phone?.replace(/\s+/g, '')
    const matching = sales.filter((s) => {
      if ((s.currency || 'GHS') !== currency) return false
      if (s.customerName && s.customerName.toLowerCase() === existing.name.toLowerCase()) return true
      if (cleanPhone && s.customerPhone && s.customerPhone.replace(/\s+/g, '') === cleanPhone) {
        return true
      }
      return false
    })
    const totalSpent = matching.reduce(
      (sum, s) => sum + Math.max(0, s.totalAmount - s.refundedAmount),
      0,
    )
    return { orders: matching.length, totalSpent }
  }, [existing, sales, currency])

  // Guard invalid edit route
  if (id && !existing) {
    return (
      <div className="space-y-4 pb-10">
        <Alert variant="warning">Customer record not found.</Alert>
        <Link
          to="/customers"
          className="inline-flex items-center gap-1.5 h-9.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover transition"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          <span>Back to Customers</span>
        </Link>
      </div>
    )
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    setError(null)

    const trimmedName = name.trim()
    const trimmedPhone = phone.trim()
    const trimmedEmail = email.trim()
    const trimmedCompany = company.trim()
    const trimmedNotes = notes.trim()

    if (!trimmedName) {
      setError('Customer name is required.')
      return
    }

    // Duplicate phone / email check
    if (trimmedPhone) {
      const normalized = normalizePhone(trimmedPhone)
      const duplicatePhone = customers.find(
        (c) =>
          c.id !== existing?.id &&
          c.phone &&
          normalizePhone(c.phone) === normalized,
      )
      if (duplicatePhone) {
        setError(
          `A customer with phone "${trimmedPhone}" already exists (${duplicatePhone.name}).`,
        )
        return
      }
    }

    if (trimmedEmail) {
      const lowerEmail = trimmedEmail.toLowerCase()
      const duplicateEmail = customers.find(
        (c) =>
          c.id !== existing?.id &&
          c.email &&
          c.email.trim().toLowerCase() === lowerEmail,
      )
      if (duplicateEmail) {
        setError(
          `A customer with email "${trimmedEmail}" already exists (${duplicateEmail.name}).`,
        )
        return
      }
    }

    if (existing) {
      updateCustomer(existing.id, {
        name: trimmedName,
        phone: trimmedPhone || undefined,
        email: trimmedEmail || undefined,
        company: trimmedCompany || undefined,
        notes: trimmedNotes || undefined,
      })
      navigate('/customers', { state: { notice: `Updated customer "${trimmedName}".` } })
    } else {
      const created = addCustomer({
        name: trimmedName,
        phone: trimmedPhone || undefined,
        email: trimmedEmail || undefined,
        company: trimmedCompany || undefined,
        notes: trimmedNotes || undefined,
      })
      navigate('/customers', { state: { notice: `Added customer "${created.name}".` } })
    }
  }

  const previewName = name.trim() || 'New Customer'
  const initials = previewName
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() || '')
    .join('')
  const isBusiness = Boolean(company.trim())

  return (
    <div className="space-y-5 pb-10">
      {/* Header */}
      <div className="flex items-center gap-3">
        <Link
          to={existing ? `/customers/${existing.id}` : '/customers'}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition"
          aria-label="Back to customers"
        >
          <ArrowLeftIcon className="h-4 w-4" />
        </Link>
        <div className="min-w-0">
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink truncate">
            {isEditing ? `Edit Customer · ${existing?.name}` : 'Add Customer'}
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Save customer details for receipts, warranty tracking, and repeat POS sales
          </p>
        </div>
      </div>

      {error && (
        <Alert variant="danger" onDismiss={() => setError(null)} className="text-sm">
          {error}
        </Alert>
      )}

      {/* Full-Width 12-Column Executive Layout */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <form
          onSubmit={handleSubmit}
          className="xl:col-span-8 rounded-xl border border-divider bg-surface p-5 sm:p-6 space-y-5"
        >
          <div>
            <h2 className="font-heading text-sm sm:text-base font-bold text-black">
              Contact &amp; Account Details
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Phone numbers automatically link repeat purchases from the POS terminal
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="cust-name" className="text-xs font-semibold text-ink">
                Full Name *
              </label>
              <input
                id="cust-name"
                type="text"
                required
                maxLength={80}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Kwesi Appiah"
                className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="cust-phone" className="text-xs font-semibold text-ink">
                Phone Number
              </label>
              <input
                id="cust-phone"
                type="tel"
                maxLength={30}
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="e.g. +233 24 000 0000"
                className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="cust-email" className="text-xs font-semibold text-ink">
                Email Address
              </label>
              <input
                id="cust-email"
                type="email"
                maxLength={120}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="e.g. kwesi@company.com"
                className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <label htmlFor="cust-company" className="text-xs font-semibold text-ink">
                Company / Organization (Optional)
              </label>
              <input
                id="cust-company"
                type="text"
                maxLength={100}
                value={company}
                onChange={(e) => setCompany(e.target.value)}
                placeholder="Leave blank for Individual, or enter e.g. Accra FinTech Labs"
                className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
              />
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <div className="flex items-center justify-between">
                <label htmlFor="cust-notes" className="text-xs font-semibold text-ink">
                  Notes (Optional)
                </label>
                <span className="text-[11px] text-ink-muted tabular-nums">
                  {notes.length} / 400
                </span>
              </div>
              <textarea
                id="cust-notes"
                rows={4}
                maxLength={400}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Hardware preferences, warranty notes, billing terms, preferred delivery contact..."
                className="w-full rounded-lg border border-divider bg-surface p-3 text-sm text-ink focus:border-primary focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-3 border-t border-divider/60">
            <Link
              to={existing ? `/customers/${existing.id}` : '/customers'}
              className="inline-flex h-9.5 items-center rounded-lg border border-divider bg-surface px-4 text-xs sm:text-sm font-semibold text-ink hover:bg-app transition"
            >
              Cancel
            </Link>
            <button
              type="submit"
              className="inline-flex h-9.5 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer"
            >
              <CheckCircleIcon className="h-4 w-4" />
              <span>{isEditing ? 'Save Changes' : 'Add Customer'}</span>
            </button>
          </div>
        </form>

        {/* Sticky Live Profile Preview */}
        <aside className="xl:col-span-4 xl:sticky top-4 space-y-4">
          <div className="rounded-xl border border-divider bg-surface p-5 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                Live Profile Preview
              </span>
              <span
                className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                  isBusiness
                    ? 'bg-selected/60 text-primary border border-primary/20'
                    : 'bg-app text-ink-muted border border-divider'
                }`}
              >
                {isBusiness ? 'Business' : 'Individual'}
              </span>
            </div>

            <div className="flex items-center gap-3.5 pb-4 border-b border-divider/70">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-selected/70 border border-primary/20 font-heading text-base font-extrabold text-primary">
                {initials || <UserIcon className="h-5 w-5" />}
              </div>
              <div className="min-w-0">
                <p className="font-heading text-base font-bold text-ink truncate">{previewName}</p>
                <p className="text-xs text-ink-muted truncate">
                  {company.trim() || 'Individual retail customer'}
                </p>
              </div>
            </div>

            <dl className="space-y-2.5 text-xs">
              <div className="flex items-center justify-between gap-2">
                <dt className="text-ink-muted inline-flex items-center gap-1.5">
                  <BuildingIcon className="h-3.5 w-3.5" />
                  <span>Company</span>
                </dt>
                <dd className="font-semibold text-ink truncate">{company.trim() || '—'}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-ink-muted">Phone</dt>
                <dd className="font-semibold text-ink tabular-nums">{phone.trim() || '—'}</dd>
              </div>
              <div className="flex items-center justify-between gap-2">
                <dt className="text-ink-muted inline-flex items-center gap-1.5">
                  <MailIcon className="h-3.5 w-3.5" />
                  <span>Email</span>
                </dt>
                <dd className="font-semibold text-ink truncate">{email.trim() || '—'}</dd>
              </div>
            </dl>

            {notes.trim() && (
              <div className="rounded-lg border border-divider/70 bg-app/40 p-3 space-y-1">
                <p className="text-[10px] font-bold uppercase tracking-wider text-ink-muted">
                  Notes
                </p>
                <p className="text-xs text-ink leading-relaxed break-words">{notes.trim()}</p>
              </div>
            )}

            {existingStats && (
              <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-divider/70">
                <div className="rounded-lg border border-divider/70 bg-app/40 p-2.5">
                  <p className="text-[11px] text-ink-muted">Orders</p>
                  <p className="mt-0.5 font-heading text-sm font-extrabold text-ink tabular-nums">
                    {existingStats.orders}
                  </p>
                </div>
                <div className="rounded-lg border border-divider/70 bg-app/40 p-2.5">
                  <p className="text-[11px] text-ink-muted">Total Spent</p>
                  <p className="mt-0.5 font-heading text-sm font-extrabold text-primary tabular-nums truncate">
                    {currency} {formatMoney(existingStats.totalSpent)}
                  </p>
                </div>
              </div>
            )}
          </div>
        </aside>
      </div>
    </div>
  )
}

export default CustomerFormPage
