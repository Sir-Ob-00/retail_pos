import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import { Alert } from '../../../shared/ui/Alert'
import { ArrowLeftIcon, CheckCircleIcon } from '../../../shared/ui/icons'

export function CustomerFormPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { customers, addCustomer, updateCustomer } = useWorkspaceData()

  const existing = id ? customers.find((c) => c.id === id) : undefined
  const isEditing = Boolean(existing)

  const [name, setName] = useState(existing?.name || '')
  const [phone, setPhone] = useState(existing?.phone || '')
  const [email, setEmail] = useState(existing?.email || '')
  const [company, setCompany] = useState(existing?.company || '')
  const [notes, setNotes] = useState(existing?.notes || '')
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!name.trim()) {
      setError('Customer name is required.')
      return
    }

    if (existing) {
      updateCustomer(existing.id, { name, phone, email, company, notes })
      navigate('/customers', { state: { notice: `Updated customer "${name.trim()}".` } })
    } else {
      const created = addCustomer({ name, phone, email, company, notes })
      navigate('/customers', { state: { notice: `Added customer "${created.name}".` } })
    }
  }

  return (
    <div className="space-y-4 pb-10 max-w-2xl">
      <div className="flex items-center gap-3">
        <Link
          to="/customers"
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition"
          aria-label="Back to customers"
        >
          <ArrowLeftIcon className="h-4 w-4" />
        </Link>
        <div>
          <h1 className="font-heading text-lg sm:text-xl font-bold text-ink">
            {isEditing ? `Edit Customer · ${existing?.name}` : 'Add Customer'}
          </h1>
          <p className="text-xs text-ink-muted">
            Save customer details for receipts, warranty tracking, and repeat purchases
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
              placeholder="e.g. Accra FinTech Labs"
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
            />
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <label htmlFor="cust-notes" className="text-xs font-semibold text-ink">
              Notes (Optional)
            </label>
            <textarea
              id="cust-notes"
              rows={3}
              maxLength={400}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Hardware preferences, warranty notes, billing terms..."
              className="w-full rounded-lg border border-divider bg-surface p-3 text-sm text-ink focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-divider/60">
          <Link
            to="/customers"
            className="inline-flex h-9.5 items-center rounded-lg border border-divider bg-surface px-4 text-xs font-semibold text-ink hover:bg-app transition"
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
    </div>
  )
}

export default CustomerFormPage
