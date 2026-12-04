import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import { Alert } from '../../../shared/ui/Alert'
import { ArrowLeftIcon, CheckCircleIcon } from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'

export function SupplierFormPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { session } = useAuth()
  const { suppliers, addSupplier, updateSupplier } = useWorkspaceData()
  const currency = session?.activeBusiness.currency || 'GHS'

  const existing = id ? suppliers.find((s) => s.id === id) : undefined
  const isEditing = Boolean(existing)

  const [name, setName] = useState(existing?.name || '')
  const [contactName, setContactName] = useState(existing?.contactName || '')
  const [phone, setPhone] = useState(existing?.phone || '')
  const [email, setEmail] = useState(existing?.email || '')
  const [paymentTerms, setPaymentTerms] = useState(existing?.paymentTerms || 'Net 30')
  const [outstandingBalance, setOutstandingBalance] = useState(
    existing ? String(existing.outstandingBalance) : '0',
  )
  const [notes, setNotes] = useState(existing?.notes || '')
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!name.trim()) {
      setError('Supplier name is required.')
      return
    }
    const balance = Math.max(0, Number(outstandingBalance) || 0)

    if (existing) {
      updateSupplier(existing.id, {
        name,
        contactName,
        phone,
        email,
        paymentTerms,
        outstandingBalance: balance,
        notes,
      })
      navigate('/suppliers', { state: { notice: `Updated supplier "${name.trim()}".` } })
    } else {
      addSupplier({
        name,
        contactName,
        phone,
        email,
        paymentTerms,
        outstandingBalance: balance,
        notes,
      })
      navigate('/suppliers', { state: { notice: `Added supplier "${name.trim()}".` } })
    }
  }

  return (
    <div className="space-y-4 pb-10 max-w-2xl">
      <div className="flex items-center gap-3">
        <Link
          to="/suppliers"
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition"
          aria-label="Back to suppliers"
        >
          <ArrowLeftIcon className="h-4 w-4" />
        </Link>
        <div>
          <h1 className="font-heading text-lg sm:text-xl font-bold text-ink">
            {isEditing ? `Edit Supplier · ${existing?.name}` : 'Add Supplier'}
          </h1>
          <p className="text-xs text-ink-muted">
            Save distributor details for GRN stock receiving and accounts payable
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
            <label htmlFor="sup-name" className="text-xs font-semibold text-ink">
              Supplier Company Name *
            </label>
            <input
              id="sup-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Accra Tech Distributors Ltd"
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="sup-contact" className="text-xs font-semibold text-ink">
              Contact Person
            </label>
            <input
              id="sup-contact"
              type="text"
              value={contactName}
              onChange={(e) => setContactName(e.target.value)}
              placeholder="e.g. Samuel Mensah"
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="sup-phone" className="text-xs font-semibold text-ink">
              Phone
            </label>
            <input
              id="sup-phone"
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+233 30 000 0000"
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="sup-email" className="text-xs font-semibold text-ink">
              Email
            </label>
            <input
              id="sup-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="orders@supplier.example"
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="sup-terms" className="text-xs font-semibold text-ink">
              Payment Terms
            </label>
            <select
              id="sup-terms"
              value={paymentTerms}
              onChange={(e) => setPaymentTerms(e.target.value)}
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink cursor-pointer"
            >
              <option value="Cash on Delivery">Cash on Delivery</option>
              <option value="Net 15">Net 15</option>
              <option value="Net 30">Net 30</option>
              <option value="Net 60">Net 60</option>
            </select>
          </div>

          <div className="sm:col-span-2 space-y-1.5">
            <label htmlFor="sup-payable" className="text-xs font-semibold text-ink">
              Outstanding Payable Balance ({currency})
            </label>
            <input
              id="sup-payable"
              type="number"
              min="0"
              step="0.01"
              value={outstandingBalance}
              onChange={(e) => setOutstandingBalance(e.target.value)}
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm font-semibold tabular-nums text-ink focus:border-primary focus:outline-none"
            />
          </div>

          <div className="sm:col-span-2 space-y-1.5">
            <label htmlFor="sup-notes" className="text-xs font-semibold text-ink">
              Notes
            </label>
            <textarea
              id="sup-notes"
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full rounded-lg border border-divider bg-surface p-3 text-sm text-ink focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-2 pt-2 border-t border-divider/60">
          <Link
            to="/suppliers"
            className="inline-flex h-9.5 items-center rounded-lg border border-divider bg-surface px-4 text-xs font-semibold text-ink hover:bg-app transition"
          >
            Cancel
          </Link>
          <button
            type="submit"
            className="inline-flex h-9.5 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer"
          >
            <CheckCircleIcon className="h-4 w-4" />
            <span>{isEditing ? 'Save Changes' : 'Add Supplier'}</span>
          </button>
        </div>
      </form>
    </div>
  )
}

export default SupplierFormPage
