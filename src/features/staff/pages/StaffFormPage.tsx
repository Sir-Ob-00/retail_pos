import { useContext, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import { AuthContext } from '../../auth/context/authContextDef'
import { LiveStaffFormView } from '../components/LiveStaffFormView'
import type { BranchRow, StaffMember, StaffRole } from '../../../app/context/workspaceDataDef'
import { Alert } from '../../../shared/ui/Alert'
import {
  ArrowLeftIcon,
  CheckCircleIcon,
  PlusIcon,
  ShieldCheckIcon,
} from '../../../shared/ui/icons'
import {
  STAFF_ROLES,
  getStaffInitials,
  staffRoleBadge,
  staffStatusLabel,
  staffStatusPill,
} from '../lib/staffHelpers'

interface StaffFormContentProps {
  existing?: StaffMember
  staff: StaffMember[]
  activeBranches: BranchRow[]
  planMaxStaff: number
  isCreationBlocked: boolean
  subscriptionStatus: string
  onCreate: (input: {
    name: string
    email: string
    role: StaffRole
    branches: string[]
    mfaEnabled?: boolean
  }) => StaffMember
  onUpdate: (
    id: string,
    input: { name: string; role: StaffRole; branches: string[]; mfaEnabled: boolean },
  ) => void
}

function StaffFormContent({
  existing,
  staff,
  activeBranches,
  planMaxStaff,
  isCreationBlocked,
  subscriptionStatus,
  onCreate,
  onUpdate,
}: StaffFormContentProps) {
  const navigate = useNavigate()
  const isEditing = Boolean(existing)

  const usedSeats = staff.filter((s) => s.status === 'Active' || s.status === 'Invited').length
  const blocked = !isEditing && (isCreationBlocked || usedSeats >= planMaxStaff)

  const initialBranches = useMemo(() => {
    if (existing) {
      if (existing.branches.includes('All Branches')) {
        return activeBranches.map((b) => b.name)
      }
      return existing.branches
    }
    return activeBranches[0]?.name ? [activeBranches[0].name] : []
  }, [existing, activeBranches])

  const [name, setName] = useState(existing?.name || '')
  const [email, setEmail] = useState(existing?.email || '')
  const [role, setRole] = useState<StaffRole>(existing?.role || 'Cashier')
  const [selectedBranches, setSelectedBranches] = useState<string[]>(initialBranches)
  const [mfaEnabled, setMfaEnabled] = useState(existing?.mfaEnabled ?? false)
  const [error, setError] = useState<string | null>(null)
  const [savedNotice, setSavedNotice] = useState<string | null>(null)

  const toggleBranch = (branchName: string) => {
    setSelectedBranches((prev) =>
      prev.includes(branchName) ? prev.filter((b) => b !== branchName) : [...prev, branchName],
    )
  }

  const effectiveBranches =
    role === 'Owner'
      ? activeBranches.length > 0
        ? activeBranches.map((b) => b.name)
        : ['All Branches']
      : selectedBranches

  const validateAndSubmit = (addAnother: boolean) => {
    setError(null)
    setSavedNotice(null)
    if (blocked) return

    const cleanName = name.trim()
    const cleanEmail = email.trim().toLowerCase()

    if (!cleanName) {
      setError('Full name is required.')
      return
    }
    if (!isEditing) {
      if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
        setError('Enter a valid work email address.')
        return
      }
      const duplicate = staff.find((s) => s.email.toLowerCase() === cleanEmail)
      if (duplicate) {
        setError(`A staff account with "${duplicate.email}" already exists (${duplicate.name}).`)
        return
      }
    }

    const assigned = role === 'Owner' ? ['All Branches'] : selectedBranches
    if (role !== 'Owner' && assigned.length === 0) {
      setError('Assign at least one active shop to this staff member.')
      return
    }

    try {
      if (existing) {
        onUpdate(existing.id, {
          name: cleanName,
          role,
          branches: assigned,
          mfaEnabled,
        })
        navigate(`/staff/${encodeURIComponent(existing.id)}`, {
          state: { notice: `Updated ${cleanName} (${role}).` },
        })
        return
      }

      const created = onCreate({
        name: cleanName,
        email: cleanEmail,
        role,
        branches: assigned,
        mfaEnabled,
      })

      if (addAnother) {
        setName('')
        setEmail('')
        setSavedNotice(`Added ${created.name} (${created.role}) as Active. You can add another member below.`)
      } else {
        navigate('/staff', {
          state: { notice: `Added ${created.name} (${created.role}) as Active.` },
        })
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to save staff member.')
    }
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    validateAndSubmit(false)
  }

  const backHref = existing ? `/staff/${encodeURIComponent(existing.id)}` : '/staff'
  const previewStatus = existing?.status || 'Active'

  return (
    <div className="space-y-5 pb-10">
      {/* Header */}
      <div className="flex items-center gap-3 min-w-0">
        <Link
          to={backHref}
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition"
          aria-label="Back to staff"
        >
          <ArrowLeftIcon className="h-4 w-4" />
        </Link>
        <div className="min-w-0">
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink truncate">
            {isEditing ? `Edit Staff · ${existing?.name}` : 'Add Staff Member'}
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            {isEditing
              ? `${existing?.email} · Update role, shop access, and MFA security`
              : `Create an active staff account directly (${usedSeats} / ${planMaxStaff} seats used)`}
          </p>
        </div>
      </div>

      {blocked && (
        <Alert variant="warning" className="text-sm">
          {isCreationBlocked ? (
            <>
              Subscription is <strong>{subscriptionStatus}</strong>. Adding staff is paused until
              billing is restored.{' '}
            </>
          ) : (
            <>
              Staff seat limit reached ({usedSeats} / {planMaxStaff}).{' '}
            </>
          )}
          <Link to="/subscriptions" className="font-bold underline">
            Manage plan &rarr;
          </Link>
        </Alert>
      )}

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
        {/* Main Column */}
        <div className="lg:col-span-8 space-y-5">
          {/* Card 1: Staff Details */}
          <section className="rounded-xl border border-divider bg-surface overflow-hidden">
            <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <h2 className="font-heading text-sm font-bold text-black">Staff Details</h2>
            </div>

            <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="staff-name" className="text-xs font-semibold text-ink">
                  Full Name *
                </label>
                <input
                  id="staff-name"
                  type="text"
                  required
                  disabled={blocked}
                  placeholder="e.g. Akosua Mensah"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none disabled:opacity-50"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="staff-email" className="text-xs font-semibold text-ink">
                  Work Email *
                </label>
                <input
                  id="staff-email"
                  type="email"
                  required
                  disabled={blocked || isEditing}
                  placeholder="akosua@shop.example"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none disabled:opacity-60 disabled:bg-app/50"
                />
              </div>
            </div>
          </section>

          {/* Card 2: Role & Permissions */}
          <section className="rounded-xl border border-divider bg-surface overflow-hidden">
            <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <h2 className="font-heading text-sm font-bold text-black">Role &amp; Permissions</h2>
            </div>

            <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
              {STAFF_ROLES.map((item) => {
                const lockedOwner = Boolean(existing?.role === 'Owner' && item.value !== 'Owner')
                const isSelected = role === item.value
                return (
                  <button
                    key={item.value}
                    type="button"
                    disabled={blocked || lockedOwner}
                    onClick={() => setRole(item.value)}
                    className={`rounded-xl border p-3.5 text-left transition cursor-pointer disabled:opacity-45 disabled:pointer-events-none ${
                      isSelected
                        ? 'border-primary bg-selected/45 ring-1 ring-primary/20'
                        : 'border-divider bg-surface hover:bg-app/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-ink">{item.value}</span>
                      {isSelected && (
                        <CheckCircleIcon className="h-4 w-4 text-primary shrink-0" />
                      )}
                    </div>
                    <p className="text-xs text-ink-muted mt-1 leading-snug">{item.summary}</p>
                  </button>
                )
              })}
            </div>
          </section>

          {/* Card 3: Shop Access & Security */}
          <section className="rounded-xl border border-divider bg-surface overflow-hidden">
            <div className="flex items-center justify-between gap-2 bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <h2 className="font-heading text-sm font-bold text-black">
                Shop Access &amp; Security
              </h2>
              {role !== 'Owner' && activeBranches.length > 0 && (
                <button
                  type="button"
                  disabled={blocked}
                  onClick={() => setSelectedBranches(activeBranches.map((b) => b.name))}
                  className="text-xs font-semibold text-primary hover:underline disabled:opacity-45 cursor-pointer"
                >
                  Assign all active shops
                </button>
              )}
            </div>

            <div className="p-5 space-y-4">
              {role === 'Owner' ? (
                <div className="rounded-xl border border-primary/20 bg-selected/30 px-4 py-3 text-xs text-ink">
                  <strong>Owners</strong> automatically have full access to all active shops in this
                  business.
                </div>
              ) : activeBranches.length === 0 ? (
                <p className="text-xs text-ink-muted">No active shops available.</p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {activeBranches.map((br) => {
                    const checked = selectedBranches.includes(br.name)
                    return (
                      <label
                        key={br.id}
                        className={`flex items-start gap-2.5 rounded-xl border p-3 cursor-pointer transition ${
                          checked
                            ? 'border-primary bg-selected/40'
                            : 'border-divider hover:bg-app/40'
                        } ${blocked ? 'opacity-50 pointer-events-none' : ''}`}
                      >
                        <input
                          type="checkbox"
                          disabled={blocked}
                          checked={checked}
                          onChange={() => toggleBranch(br.name)}
                          className="mt-0.5 accent-primary"
                        />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-ink truncate">{br.name}</p>
                          <p className="text-[11px] text-ink-muted">
                            <span className="font-mono">{br.code}</span> · {br.city}
                          </p>
                        </div>
                      </label>
                    )
                  })}
                </div>
              )}

              {/* MFA Toggle Switch */}
              <div className="flex items-center justify-between gap-3 rounded-xl border border-divider bg-app/35 px-4 py-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <ShieldCheckIcon className="h-4.5 w-4.5 text-emerald-700 shrink-0" />
                  <div>
                    <p className="text-xs sm:text-sm font-semibold text-ink">
                      Two-Factor Authentication (MFA)
                    </p>
                    <p className="text-[11px] text-ink-muted">
                      Require an authenticator code when this staff member signs in.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={mfaEnabled}
                  aria-label="Toggle two-factor authentication"
                  disabled={blocked}
                  onClick={() => setMfaEnabled((prev) => !prev)}
                  className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors cursor-pointer disabled:opacity-50 ${
                    mfaEnabled ? 'bg-primary' : 'bg-divider'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                      mfaEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>
          </section>

          {/* Action Bar */}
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
                disabled={blocked}
                onClick={() => validateAndSubmit(true)}
                className="inline-flex h-9.5 items-center gap-1.5 rounded-lg border border-primary/40 bg-surface px-4 text-xs sm:text-sm font-semibold text-primary hover:bg-selected/50 disabled:opacity-45 disabled:pointer-events-none transition cursor-pointer"
              >
                <PlusIcon className="h-4 w-4" />
                <span>Save &amp; Add Another</span>
              </button>
            )}
            <button
              type="submit"
              disabled={blocked}
              className="inline-flex h-9.5 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-45 disabled:pointer-events-none transition cursor-pointer"
            >
              <CheckCircleIcon className="h-4 w-4" />
              <span>{isEditing ? 'Save Changes' : 'Add Staff'}</span>
            </button>
          </div>
        </div>

        {/* Sticky Staff Preview Sidebar */}
        <aside className="lg:col-span-4 lg:sticky lg:top-6 space-y-4">
          <div className="rounded-xl border border-divider bg-surface overflow-hidden">
            <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <h2 className="font-heading text-sm font-bold text-black">Staff Preview</h2>
            </div>

            <div className="p-4 space-y-4">
              <div className="relative rounded-xl border border-divider bg-surface p-3.5 space-y-3 shadow-2xs">
                <span
                  className={`absolute top-3 right-3 inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${staffStatusPill(
                    previewStatus,
                  )}`}
                >
                  {staffStatusLabel(previewStatus)}
                </span>

                <div className="flex items-start gap-2.5 pr-16 min-w-0">
                  <div className="flex h-9.5 w-9.5 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary font-heading text-xs font-bold">
                    {getStaffInitials(name)}
                  </div>
                  <div className="min-w-0">
                    <p className="font-heading text-sm font-bold text-ink truncate">
                      {name.trim() || 'Staff Member Name'}
                    </p>
                    <p className="text-[11px] text-ink-muted truncate mt-0.5">
                      {email.trim() || 'work@email.example'}
                    </p>
                  </div>
                </div>

                <div className="rounded-lg bg-app/55 px-3 py-2 flex items-center justify-between gap-2">
                  <span
                    className={`inline-flex rounded-md px-2 py-0.5 text-[11px] font-semibold ${staffRoleBadge(
                      role,
                    )}`}
                  >
                    {role}
                  </span>
                  <span
                    className={`text-[11px] font-semibold ${
                      mfaEnabled ? 'text-emerald-700' : 'text-ink-muted'
                    }`}
                  >
                    {mfaEnabled ? 'MFA On' : 'MFA Off'}
                  </span>
                </div>

                <p className="text-xs text-ink-muted truncate border-t border-divider/60 pt-2">
                  {effectiveBranches.length > 0
                    ? effectiveBranches.join(', ')
                    : 'Select at least one shop'}
                </p>
              </div>

              <div className="flex items-center justify-between text-xs text-ink-muted border-t border-divider/60 pt-3">
                <span>Staff Seats Used</span>
                <span className="font-bold text-ink tabular-nums">
                  {usedSeats} / {planMaxStaff}
                </span>
              </div>
            </div>
          </div>
        </aside>
      </form>
    </div>
  )
}

export function StaffFormPage() {
  const auth = useContext(AuthContext)
  const token = auth?.session?.token
  const businessId = auth?.session?.activeBusiness.businessId
  if (token && businessId && businessId !== 'unassigned') {
    return <LiveStaffFormView />
  }
  return <LegacyStaffFormPage />
}

function LegacyStaffFormPage() {
  const { id } = useParams<{ id: string }>()
  const {
    staff = [],
    branches = [],
    planMaxStaff = 10,
    addStaff,
    updateStaff,
    isCreationBlocked = false,
    subscription,
  } = useWorkspaceData()

  const existing = id ? staff.find((s) => s.id === id) : undefined
  const activeBranches = useMemo(
    () => branches.filter((b) => b.status === 'Active'),
    [branches],
  )

  if (id && !existing) {
    return (
      <div className="space-y-4 pb-10">
        <Alert variant="warning">Staff member not found.</Alert>
        <Link
          to="/staff"
          className="inline-flex items-center gap-1.5 h-9.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover transition"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          <span>Back to Staff</span>
        </Link>
      </div>
    )
  }

  return (
    <StaffFormContent
      key={existing ? `edit-${existing.id}` : 'new'}
      existing={existing}
      staff={staff}
      activeBranches={activeBranches}
      planMaxStaff={planMaxStaff}
      isCreationBlocked={isCreationBlocked}
      subscriptionStatus={subscription?.status || 'Active'}
      onCreate={addStaff}
      onUpdate={updateStaff}
    />
  )
}

export default StaffFormPage
