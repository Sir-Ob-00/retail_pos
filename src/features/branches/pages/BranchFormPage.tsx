import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import { Alert } from '../../../shared/ui/Alert'
import { ArrowLeftIcon, CheckCircleIcon } from '../../../shared/ui/icons'

export function BranchFormPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { branches, planMaxShops, addBranch, updateBranch, isCreationBlocked, subscription } =
    useWorkspaceData()

  const existing = id ? branches.find((b) => b.id === id) : undefined
  const isEditing = Boolean(existing)
  const activeCount = branches.filter((b) => b.status === 'Active').length
  const atCap = !isEditing && (activeCount >= planMaxShops || isCreationBlocked)

  const [name, setName] = useState(existing?.name || '')
  const [code, setCode] = useState(existing?.code || '')
  const [city, setCity] = useState(existing?.city || 'Accra')
  const [address, setAddress] = useState(existing?.address || '')
  const [manager, setManager] = useState(existing?.manager || '')

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (atCap || !name.trim()) return

    if (existing) {
      updateBranch(existing.id, {
        name: name.trim(),
        code: code.trim().toUpperCase(),
        city: city.trim(),
        address: address.trim(),
        manager: manager.trim() || 'Unassigned',
      })
      navigate('/branches', { state: { notice: `Updated ${name.trim()}.` } })
    } else {
      const created = addBranch({
        name: name.trim(),
        code: code.trim().toUpperCase(),
        city: city.trim(),
        address: address.trim(),
        manager: manager.trim(),
      })
      navigate('/branches', { state: { notice: `Shop ${created.name} created.` } })
    }
  }

  return (
    <div className="space-y-4 pb-8 max-w-2xl">
      <div className="flex items-center gap-3">
        <Link
          to="/branches"
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition shadow-2xs"
          aria-label="Back to branches"
        >
          <ArrowLeftIcon className="h-4 w-4" />
        </Link>
        <div>
          <h1 className="font-heading text-lg sm:text-xl font-bold text-ink">
            {isEditing ? `Edit ${existing?.name}` : 'Add New Shop'}
          </h1>
          <p className="text-xs text-ink-muted">
            Plan capacity: {activeCount} / {planMaxShops} active shops
          </p>
        </div>
      </div>

      {!isEditing && isCreationBlocked && (
        <Alert variant="danger" className="text-sm">
          Subscription is <strong>{subscription.status}</strong>. New shops cannot be created until
          your subscription is restored.{' '}
          <Link to="/subscriptions" className="font-bold underline">
            Manage subscription &rarr;
          </Link>
        </Alert>
      )}
      {!isEditing && !isCreationBlocked && activeCount >= planMaxShops && (
        <Alert variant="warning" className="text-sm">
          Active shop limit ({planMaxShops}) reached.{' '}
          <Link to="/subscriptions" className="font-bold underline">
            Upgrade your plan
          </Link>{' '}
          to add another shop.
        </Alert>
      )}

      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-divider bg-surface p-5 sm:p-6 shadow-2xs space-y-4"
      >
        <div>
          <label className="block text-xs font-semibold text-ink mb-1.5">Shop Name</label>
          <input
            type="text"
            required
            disabled={atCap}
            placeholder="e.g. Kumasi Adum Branch"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm text-ink focus:border-primary focus:outline-none disabled:opacity-50"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-ink mb-1.5">Branch Code</label>
            <input
              type="text"
              required
              disabled={atCap}
              placeholder="KUM-03"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 font-mono text-xs text-ink focus:border-primary focus:outline-none disabled:opacity-50"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-ink mb-1.5">City</label>
            <input
              type="text"
              disabled={atCap}
              value={city}
              onChange={(e) => setCity(e.target.value)}
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none disabled:opacity-50"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-ink mb-1.5">Street Address</label>
          <input
            type="text"
            required
            disabled={atCap}
            placeholder="Prempeh II Street, Adum"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm text-ink focus:border-primary focus:outline-none disabled:opacity-50"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-ink mb-1.5">Branch Manager</label>
          <input
            type="text"
            disabled={atCap}
            placeholder="Manager full name"
            value={manager}
            onChange={(e) => setManager(e.target.value)}
            className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm text-ink focus:border-primary focus:outline-none disabled:opacity-50"
          />
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-divider">
          <Link
            to="/branches"
            className="inline-flex h-10 items-center rounded-lg border border-divider bg-surface px-4 text-sm font-semibold text-ink hover:bg-app transition"
          >
            Cancel
          </Link>
          <button
            type="submit"
            disabled={atCap}
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-5 text-sm font-semibold text-on-primary hover:bg-primary-hover transition disabled:opacity-40 cursor-pointer"
          >
            <CheckCircleIcon className="h-4 w-4" />
            <span>{isEditing ? 'Save Changes' : 'Create Shop'}</span>
          </button>
        </div>
      </form>
    </div>
  )
}

export default BranchFormPage
