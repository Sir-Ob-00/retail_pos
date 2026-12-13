import { useContext, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import { AuthContext } from '../../auth/context/authContextDef'
import { LiveBranchFormView } from '../components/LiveBranchFormView'
import type { BranchRow } from '../../../app/context/workspaceDataDef'
import { Alert } from '../../../shared/ui/Alert'
import { ArrowLeftIcon, CheckCircleIcon, StoreIcon } from '../../../shared/ui/icons'
import { branchStatusPill, generateBranchCode } from '../lib/branchHelpers'

interface BranchFormContentProps {
  existing?: BranchRow
  branches: BranchRow[]
  planMaxShops: number
  isCreationBlocked: boolean
  subscriptionStatus: string
  managerSuggestions: string[]
  onCreate: (input: {
    name: string
    code: string
    city: string
    address: string
    manager: string
    isHeadquarters?: boolean
  }) => BranchRow
  onUpdate: (id: string, input: Partial<BranchRow>) => void
}

function BranchFormContent({
  existing,
  branches,
  planMaxShops,
  isCreationBlocked,
  subscriptionStatus,
  managerSuggestions,
  onCreate,
  onUpdate,
}: BranchFormContentProps) {
  const navigate = useNavigate()
  const isEditing = Boolean(existing)
  const activeCount = branches.filter((b) => b.status === 'Active').length
  const atCap = !isEditing && (activeCount >= planMaxShops || isCreationBlocked)

  const [name, setName] = useState(existing?.name || '')
  const [code, setCode] = useState(existing?.code || '')
  const [city, setCity] = useState(existing?.city || 'Accra')
  const [address, setAddress] = useState(existing?.address || '')
  const [manager, setManager] = useState(
    existing?.manager && existing.manager !== 'Unassigned' ? existing.manager : '',
  )
  const [isHeadquarters, setIsHeadquarters] = useState(Boolean(existing?.isHeadquarters))
  const [error, setError] = useState<string | null>(null)

  const existingCodes = useMemo(() => branches.map((b) => b.code), [branches])

  const handleAutoCode = () => {
    const generated = generateBranchCode(name || city || 'Shop', existingCodes)
    setCode(generated)
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (atCap) return

    const cleanName = name.trim()
    const cleanCode = code.trim().toUpperCase()
    const cleanCity = city.trim() || 'Accra'
    const cleanAddress = address.trim()
    const cleanManager = manager.trim() || 'Unassigned'

    if (!cleanName) {
      setError('Shop name is required.')
      return
    }
    if (!cleanCode) {
      setError('Branch code is required.')
      return
    }
    if (!cleanAddress) {
      setError('Street address is required.')
      return
    }

    const dupName = branches.find(
      (b) => b.id !== existing?.id && b.name.trim().toLowerCase() === cleanName.toLowerCase(),
    )
    if (dupName) {
      setError(`A shop named "${dupName.name}" already exists.`)
      return
    }

    const dupCode = branches.find(
      (b) => b.id !== existing?.id && b.code.trim().toUpperCase() === cleanCode,
    )
    if (dupCode) {
      setError(`Branch code "${dupCode.code}" is already assigned to ${dupCode.name}.`)
      return
    }

    try {
      if (existing) {
        onUpdate(existing.id, {
          name: cleanName,
          code: cleanCode,
          city: cleanCity,
          address: cleanAddress,
          manager: cleanManager,
          isHeadquarters,
        })
        navigate(`/branches/${encodeURIComponent(existing.id)}`, {
          state: { notice: `Updated shop "${cleanName}".` },
        })
      } else {
        const created = onCreate({
          name: cleanName,
          code: cleanCode,
          city: cleanCity,
          address: cleanAddress,
          manager: cleanManager,
          isHeadquarters,
        })
        navigate('/branches', {
          state: { notice: `Created shop "${created.name}" (${created.code}).` },
        })
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to save shop.')
    }
  }

  const backHref = existing ? `/branches/${encodeURIComponent(existing.id)}` : '/branches'
  const previewStatus = existing?.status || 'Active'

  return (
    <div className="space-y-5 pb-10">
      {/* Header */}
      <div className="flex items-center gap-3 min-w-0">
        <Link
          to={backHref}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition"
          aria-label="Back to shops"
        >
          <ArrowLeftIcon className="h-4 w-4" />
        </Link>
        <div className="min-w-0">
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink truncate">
            {isEditing ? `Edit Shop · ${existing?.name}` : 'Add New Shop'}
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Plan capacity: {activeCount} / {planMaxShops} active shops
          </p>
        </div>
      </div>

      {!isEditing && isCreationBlocked && (
        <Alert variant="danger" className="text-sm">
          Subscription is <strong>{subscriptionStatus}</strong>. New shops cannot be created until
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

      {error && (
        <Alert variant="danger" onDismiss={() => setError(null)} className="text-sm">
          {error}
        </Alert>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Main Column */}
        <div className="lg:col-span-8 space-y-5">
          {/* Card 1: Shop Identity */}
          <section className="rounded-xl border border-divider bg-surface overflow-hidden">
            <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <h2 className="font-heading text-sm font-bold text-black">Shop Identity</h2>
            </div>

            <div className="p-5 space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2 space-y-1.5">
                  <label htmlFor="shop-name" className="text-xs font-semibold text-ink">
                    Shop Name *
                  </label>
                  <input
                    id="shop-name"
                    type="text"
                    required
                    disabled={atCap}
                    placeholder="e.g. Kumasi Adum Branch"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none disabled:opacity-50"
                  />
                  {isEditing && (
                    <p className="text-[11px] text-ink-muted">
                      Renaming this shop automatically updates assigned staff records.
                    </p>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="shop-code" className="text-xs font-semibold text-ink">
                    Branch Code *
                  </label>
                  <div className="flex gap-2">
                    <input
                      id="shop-code"
                      type="text"
                      required
                      disabled={atCap}
                      placeholder="KUM-03"
                      value={code}
                      onChange={(e) => setCode(e.target.value.toUpperCase())}
                      className="h-10 flex-1 rounded-lg border border-divider bg-surface px-3 font-mono text-xs font-semibold text-ink focus:border-primary focus:outline-none disabled:opacity-50"
                    />
                    <button
                      type="button"
                      disabled={atCap}
                      onClick={handleAutoCode}
                      className="h-10 rounded-lg border border-divider bg-app/60 px-3 text-xs font-semibold text-ink hover:border-primary/40 hover:text-primary disabled:opacity-45 transition cursor-pointer shrink-0"
                    >
                      Auto
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="shop-city" className="text-xs font-semibold text-ink">
                    City
                  </label>
                  <input
                    id="shop-city"
                    type="text"
                    disabled={atCap}
                    placeholder="Accra"
                    value={city}
                    onChange={(e) => setCity(e.target.value)}
                    className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none disabled:opacity-50"
                  />
                </div>
              </div>

              <div className="flex items-center justify-between gap-3 rounded-xl border border-divider bg-app/35 px-4 py-3">
                <div>
                  <p className="text-xs sm:text-sm font-semibold text-ink">
                    Headquarters Location (HQ)
                  </p>
                  <p className="text-[11px] text-ink-muted">
                    Designate this shop as your primary business headquarters.
                  </p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={isHeadquarters}
                  aria-label="Toggle Headquarters status"
                  disabled={atCap}
                  onClick={() => setIsHeadquarters((prev) => !prev)}
                  className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors cursor-pointer disabled:opacity-50 ${
                    isHeadquarters ? 'bg-primary' : 'bg-divider'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                      isHeadquarters ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>
          </section>

          {/* Card 2: Location & Management */}
          <section className="rounded-xl border border-divider bg-surface overflow-hidden">
            <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <h2 className="font-heading text-sm font-bold text-black">
                Location &amp; Management
              </h2>
            </div>

            <div className="p-5 space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="shop-address" className="text-xs font-semibold text-ink">
                  Street Address *
                </label>
                <input
                  id="shop-address"
                  type="text"
                  required
                  disabled={atCap}
                  placeholder="e.g. Prempeh II Street, Adum"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none disabled:opacity-50"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="shop-manager" className="text-xs font-semibold text-ink">
                  Branch Manager
                </label>
                <input
                  id="shop-manager"
                  type="text"
                  list="branch-manager-suggestions"
                  disabled={atCap}
                  placeholder="Select from staff or enter manager full name..."
                  value={manager}
                  onChange={(e) => setManager(e.target.value)}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none disabled:opacity-50"
                />
                <datalist id="branch-manager-suggestions">
                  {managerSuggestions.map((person) => (
                    <option key={person} value={person} />
                  ))}
                </datalist>
              </div>
            </div>
          </section>

          {/* Actions */}
          <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
            <Link
              to={backHref}
              className="inline-flex h-9.5 items-center rounded-lg border border-divider bg-surface px-4 text-xs sm:text-sm font-semibold text-ink hover:bg-app transition"
            >
              Cancel
            </Link>
            <button
              type="submit"
              disabled={atCap}
              className="inline-flex h-9.5 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition disabled:opacity-45 disabled:pointer-events-none cursor-pointer"
            >
              <CheckCircleIcon className="h-4 w-4" />
              <span>{isEditing ? 'Save Changes' : 'Create Shop'}</span>
            </button>
          </div>
        </div>

        {/* Sticky Live Preview Sidebar */}
        <aside className="lg:col-span-4 lg:sticky lg:top-6 space-y-4">
          <div className="rounded-xl border border-divider bg-surface overflow-hidden">
            <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <h2 className="font-heading text-sm font-bold text-black">Shop Preview</h2>
            </div>

            <div className="p-4 space-y-4">
              <div className="relative rounded-xl border border-divider bg-surface p-3.5 space-y-3 shadow-2xs">
                <span
                  className={`absolute top-3 right-3 inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${branchStatusPill(
                    previewStatus,
                  )}`}
                >
                  {previewStatus}
                </span>

                <div className="flex items-start gap-2.5 pr-16 min-w-0">
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <StoreIcon className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <p className="font-heading text-sm font-bold text-ink truncate">
                        {name.trim() || 'Shop Name'}
                      </p>
                      {isHeadquarters && (
                        <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold text-primary shrink-0">
                          HQ
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-ink-muted truncate mt-0.5">
                      <span className="font-mono">{code.trim().toUpperCase() || 'CODE'}</span> ·{' '}
                      {city.trim() || 'City'}
                    </p>
                  </div>
                </div>

                <div className="rounded-lg bg-app/55 px-3 py-2 flex items-center justify-between gap-2 text-xs">
                  <span className="text-ink-muted">Manager</span>
                  <span className="font-semibold text-ink truncate">
                    {manager.trim() || 'Unassigned'}
                  </span>
                </div>

                <p className="text-xs text-ink-muted truncate border-t border-divider/60 pt-2">
                  {address.trim() || 'Street address will appear here'}
                </p>
              </div>

              <div className="flex items-center justify-between text-xs text-ink-muted border-t border-divider/60 pt-3">
                <span>Active Shop Slots</span>
                <span className="font-bold text-ink tabular-nums">
                  {activeCount} / {planMaxShops}
                </span>
              </div>
            </div>
          </div>
        </aside>
      </form>
    </div>
  )
}

export function BranchFormPage() {
  const auth = useContext(AuthContext)
  const token = auth?.session?.token
  const businessId = auth?.session?.activeBusiness.businessId
  if (token && businessId && businessId !== 'unassigned') {
    return <LiveBranchFormView />
  }
  return <LegacyBranchFormPage />
}

function LegacyBranchFormPage() {
  const { id } = useParams<{ id: string }>()
  const {
    branches = [],
    staff = [],
    planMaxShops,
    addBranch,
    updateBranch,
    isCreationBlocked = false,
    subscription,
  } = useWorkspaceData()

  const existing = id ? branches.find((b) => b.id === id) : undefined

  const managerSuggestions = useMemo(() => {
    const set = new Set<string>()
    for (const member of staff) {
      if (member.status !== 'Revoked' && member.name.trim()) {
        set.add(member.name.trim())
      }
    }
    for (const br of branches) {
      if (br.manager && br.manager !== 'Unassigned') set.add(br.manager)
    }
    return [...set].sort((a, b) => a.localeCompare(b))
  }, [staff, branches])

  if (id && !existing) {
    return (
      <div className="space-y-4 pb-10">
        <Alert variant="warning">Shop not found.</Alert>
        <Link
          to="/branches"
          className="inline-flex items-center gap-1.5 h-9.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover transition"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          <span>Back to Shops</span>
        </Link>
      </div>
    )
  }

  return (
    <BranchFormContent
      key={existing ? `edit-${existing.id}` : 'new'}
      existing={existing}
      branches={branches}
      planMaxShops={planMaxShops}
      isCreationBlocked={isCreationBlocked}
      subscriptionStatus={subscription.status}
      managerSuggestions={managerSuggestions}
      onCreate={addBranch}
      onUpdate={updateBranch}
    />
  )
}

export default BranchFormPage
