import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { extractErrorMessage } from '../../../shared/api/httpClient'
import { formatMoney, fromMinor, toMinor } from '../../../shared/lib/money'
import { Alert } from '../../../shared/ui/Alert'
import {
  ArrowLeftIcon,
  BuildingIcon,
  CheckCircleIcon,
  MailIcon,
  PlusIcon,
  UserIcon,
} from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import {
  createSupplier,
  getSupplier,
  updateSupplier,
  type LiveSupplier,
} from '../api/suppliersApi'

const STANDARD_PAYMENT_TERMS = [
  'Cash on Delivery',
  'Prepaid',
  'Net 7',
  'Net 15',
  'Net 30',
  'Net 60',
]

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (parts.length === 0) return 'SP'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
}

interface SupplierFormContentProps {
  existing?: LiveSupplier
  currency: string
  token: string
  businessId: string
}

function SupplierFormContent({ existing, currency, token, businessId }: SupplierFormContentProps) {
  const navigate = useNavigate()
  const deliveriesCount = existing?.deliveryCount ?? 0
  const [saving, setSaving] = useState(false)
  const isEditing = Boolean(existing)

  const [name, setName] = useState(existing?.name || '')
  const [contactName, setContactName] = useState(existing?.contactName || '')
  const [phone, setPhone] = useState(existing?.phone || '')
  const [email, setEmail] = useState(existing?.email || '')
  const [paymentTerms, setPaymentTerms] = useState(existing?.paymentTerms || 'Net 30')
  const [outstandingBalance, setOutstandingBalance] = useState(
    existing ? String(fromMinor(existing.outstandingBalanceMinor)) : '0',
  )
  const [notes, setNotes] = useState(existing?.notes || '')
  const [error, setError] = useState<string | null>(null)
  const [savedNotice, setSavedNotice] = useState<string | null>(null)

  const termsOptions = STANDARD_PAYMENT_TERMS.includes(paymentTerms)
    ? STANDARD_PAYMENT_TERMS
    : [...STANDARD_PAYMENT_TERMS, paymentTerms]

  const parsedBalance = Number(outstandingBalance)
  const previewBalance = Number.isFinite(parsedBalance) && parsedBalance >= 0 ? parsedBalance : 0
  const hasPayable = previewBalance > 0

  const validateAndBuild = () => {
    const cleanName = name.trim()
    if (!cleanName) {
      setError('Supplier company name is required.')
      return null
    }

    const cleanEmail = email.trim()
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Enter a valid email address or leave the email field empty.')
      return null
    }

    const rawBalance = outstandingBalance.trim() === '' ? 0 : Number(outstandingBalance)
    if (!Number.isFinite(rawBalance) || rawBalance < 0) {
      setError('Outstanding payable balance must be zero or a positive amount.')
      return null
    }

    return {
      name: cleanName,
      contactName: contactName.trim() || undefined,
      phone: phone.trim() || undefined,
      email: cleanEmail || undefined,
      paymentTerms: paymentTerms.trim() || 'Net 30',
      outstandingBalance: Number(rawBalance.toFixed(2)),
      notes: notes.trim() || undefined,
    }
  }

  const submitForm = async (addAnother: boolean) => {
    setError(null)
    setSavedNotice(null)
    const payload = validateAndBuild()
    if (!payload) return

    setSaving(true)
    try {
      if (existing) {
        // The balance only moves with deliveries and payments after creation.
        await updateSupplier(token, businessId, existing.id, existing.version, {
          name: payload.name,
          contactName: payload.contactName ?? null,
          phone: payload.phone ?? null,
          email: payload.email ?? null,
          paymentTerms: payload.paymentTerms,
          notes: payload.notes ?? null,
        })
        navigate(`/suppliers/${existing.id}`, {
          state: { notice: `Updated supplier "${payload.name}".` },
        })
        return
      }
      await createSupplier(token, businessId, {
        ...payload,
        outstandingBalanceMinor: toMinor(payload.outstandingBalance),
      })
    } catch (cause) {
      setError(extractErrorMessage(cause, 'Could not save the supplier.'))
      return
    } finally {
      setSaving(false)
    }

    if (addAnother) {
      setName('')
      setContactName('')
      setPhone('')
      setEmail('')
      setPaymentTerms('Net 30')
      setOutstandingBalance('0')
      setNotes('')
      setSavedNotice(`Added supplier "${payload.name}". You can add another supplier below.`)
    } else {
      navigate('/suppliers', {
        state: { notice: `Added supplier "${payload.name}".` },
      })
    }
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    void submitForm(false)
  }

  const backHref = existing ? `/suppliers/${existing.id}` : '/suppliers'

  return (
    <div className="space-y-5 pb-10">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to={backHref}
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition"
            aria-label="Back to suppliers"
          >
            <ArrowLeftIcon className="h-4 w-4" />
          </Link>
          <div className="min-w-0">
            <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink truncate">
              {isEditing ? `Edit Supplier · ${existing?.name}` : 'Add Supplier'}
            </h1>
            <p className="text-xs text-ink-muted mt-0.5">
              Save vendor contact details, payment terms, and opening payable balance
            </p>
          </div>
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
        {/* Main Form Column */}
        <div className="lg:col-span-8 space-y-5">
          {/* Card 1: Supplier Details */}
          <section className="rounded-xl border border-divider bg-surface overflow-hidden">
            <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <h2 className="font-heading text-sm font-bold text-black">Supplier Details</h2>
            </div>
            <div className="p-5 space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="sup-name" className="text-xs font-semibold text-ink">
                  Supplier Company Name *
                </label>
                <input
                  id="sup-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Accra Wholesale Distributors Ltd"
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
                />
                {isEditing && deliveriesCount > 0 && (
                  <p className="text-[11px] text-ink-muted">
                    Renaming this supplier will automatically update its {deliveriesCount} linked
                    deliver{deliveriesCount === 1 ? 'y' : 'ies'}.
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="sup-notes" className="text-xs font-semibold text-ink">
                  Notes
                </label>
                <textarea
                  id="sup-notes"
                  rows={3}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Products supplied, lead times, delivery days, or bank instructions..."
                  className="w-full rounded-lg border border-divider bg-surface p-3 text-sm text-ink focus:border-primary focus:outline-none"
                />
              </div>
            </div>
          </section>

          {/* Card 2: Contact Information */}
          <section className="rounded-xl border border-divider bg-surface overflow-hidden">
            <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <h2 className="font-heading text-sm font-bold text-black">Contact Information</h2>
            </div>
            <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="sm:col-span-2 space-y-1.5">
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
                  Phone Number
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
                  Email Address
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
            </div>
          </section>

          {/* Card 3: Billing & Terms */}
          <section className="rounded-xl border border-divider bg-surface overflow-hidden">
            <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <h2 className="font-heading text-sm font-bold text-black">Billing &amp; Terms</h2>
            </div>
            <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="sup-terms" className="text-xs font-semibold text-ink">
                  Payment Terms
                </label>
                <select
                  id="sup-terms"
                  value={paymentTerms}
                  onChange={(e) => setPaymentTerms(e.target.value)}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none cursor-pointer"
                >
                  {termsOptions.map((term) => (
                    <option key={term} value={term}>
                      {term}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="sup-payable" className="text-xs font-semibold text-ink">
                  Outstanding Payable Balance ({currency})
                </label>
                <input
                  id="sup-payable"
                  type="number"
                  min="0"
                  step="0.01"
                  value={outstandingBalance}
                  disabled={isEditing}
                  title={isEditing ? 'The balance changes with deliveries and payments.' : undefined}
                  onChange={(e) => setOutstandingBalance(e.target.value)}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm font-semibold tabular-nums text-ink focus:border-primary focus:outline-none"
                />
              </div>
              {isEditing && (
                <p className="sm:col-span-2 text-[11px] text-ink-muted">
                  The opening balance can only be set when the supplier is added. To log payments, use{' '}
                  <strong className="text-ink">Record Payment</strong> on the supplier profile page.
                </p>
              )}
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
                <span>Save &amp; Add Another</span>
              </button>
            )}
            <button
              type="submit"
              disabled={saving}
              className="inline-flex h-9.5 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer disabled:opacity-60"
            >
              <CheckCircleIcon className="h-4 w-4" />
              <span>{saving ? 'Saving…' : isEditing ? 'Save Changes' : 'Add Supplier'}</span>
            </button>
          </div>
        </div>

        {/* Sticky Live Preview Sidebar */}
        <aside className="lg:col-span-4 lg:sticky lg:top-6 space-y-4">
          <div className="rounded-xl border border-divider bg-surface overflow-hidden">
            <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <h2 className="font-heading text-sm font-bold text-black">Supplier Preview</h2>
            </div>

            <div className="p-4 space-y-4">
              {/* Mini Card Preview matching SuppliersPage */}
              <div className="relative rounded-xl border border-divider bg-surface p-3.5 space-y-3 shadow-2xs">
                <span
                  className={`absolute top-3 right-3 inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                    hasPayable
                      ? 'bg-amber-50 text-amber-800 border border-amber-200/80'
                      : 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                  }`}
                >
                  {hasPayable ? 'Payable' : 'Settled'}
                </span>

                <div className="flex items-start gap-2.5 pr-16 min-w-0">
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary font-heading text-xs font-bold">
                    {getInitials(name)}
                  </div>
                  <div className="min-w-0">
                    <p className="font-heading text-sm font-bold text-ink truncate">
                      {name.trim() || 'Supplier Name'}
                    </p>
                    <p className="text-[11px] text-ink-muted truncate mt-0.5">
                      {paymentTerms} · {deliveriesCount} deliver
                      {deliveriesCount === 1 ? 'y' : 'ies'}
                    </p>
                  </div>
                </div>

                <div className="rounded-lg bg-app/55 px-3 py-2 flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-ink-muted">Payable Balance</span>
                  <span
                    className={`text-sm font-bold tabular-nums ${
                      hasPayable ? 'text-amber-700' : 'text-emerald-700'
                    }`}
                  >
                    {hasPayable ? `${currency} ${formatMoney(previewBalance)}` : 'Settled'}
                  </span>
                </div>
              </div>

              {/* Contact Summary */}
              <div className="space-y-2 text-xs text-ink-muted border-t border-divider/60 pt-3">
                <div className="flex items-center gap-2">
                  <UserIcon className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate text-ink font-medium">
                    {contactName.trim() || 'No contact person'}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <BuildingIcon className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate tabular-nums">{phone.trim() || 'No phone number'}</span>
                </div>
                <div className="flex items-center gap-2">
                  <MailIcon className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{email.trim() || 'No email address'}</span>
                </div>
              </div>

              {notes.trim() && (
                <div className="rounded-lg bg-app/45 px-3 py-2.5 text-xs text-ink-muted border border-divider/60">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted mb-1">
                    Notes
                  </p>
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

export function SupplierFormPage() {
  const { id } = useParams<{ id: string }>()
  const { session } = useAuth()
  const token = session?.token || ''
  const businessId = session?.activeBusiness.businessId || ''
  const currency = session?.activeBusiness.currency || 'GHS'
  const [existing, setExisting] = useState<LiveSupplier | undefined>(undefined)
  const [loading, setLoading] = useState(Boolean(id))
  const [loadError, setLoadError] = useState<string | null>(null)

  useEffect(() => {
    if (!id || !token || !businessId) return
    const controller = new AbortController()
    void (async () => {
      setLoading(true)
      setLoadError(null)
      await getSupplier(token, businessId, id, controller.signal)
        .then(setExisting)
        .catch((cause) => {
          if (!controller.signal.aborted) setLoadError(extractErrorMessage(cause, 'Supplier not found.'))
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false)
        })
    })()
    return () => controller.abort()
  }, [id, token, businessId])

  if (id && loading) {
    return <div className="py-16 text-center text-sm text-ink-muted">Loading supplier…</div>
  }

  if (id && !existing) {
    return (
      <div className="space-y-4 pb-10">
        <Alert variant="warning">{loadError || 'Supplier not found.'}</Alert>
        <Link
          to="/suppliers"
          className="inline-flex items-center gap-1.5 h-9.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover transition"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          <span>Back to Suppliers</span>
        </Link>
      </div>
    )
  }

  return (
    <SupplierFormContent
      key={existing ? `edit-${existing.id}-${businessId}` : `new-${businessId}`}
      existing={existing}
      currency={currency}
      token={token}
      businessId={businessId}
    />
  )
}

export default SupplierFormPage
