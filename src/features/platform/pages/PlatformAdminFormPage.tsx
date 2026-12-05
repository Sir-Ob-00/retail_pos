import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import {
  PLATFORM_ADMIN_ROLE_META,
  type PlatformAdminRole,
} from '../data/platformOperations'
import { Alert } from '../../../shared/ui/Alert'
import { ArrowLeftIcon, CheckCircleIcon } from '../../../shared/ui/icons'

const ROLES: PlatformAdminRole[] = [
  'Super Admin',
  'Operations Staff',
  'Billing Staff',
  'Support Staff',
  'Auditor',
]

export function PlatformAdminFormPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { platformAdmins, addPlatformAdmin, updatePlatformAdmin } = useWorkspaceData()

  const existing = id ? platformAdmins.find((a) => a.id === id) : undefined
  const isEdit = Boolean(id)

  const [name, setName] = useState(existing?.name || '')
  const [email, setEmail] = useState(existing?.email || '')
  const [phone, setPhone] = useState(existing?.phone || '')
  const [department, setDepartment] = useState(existing?.department || 'Platform Operations')
  const [role, setRole] = useState<PlatformAdminRole>(existing?.role || 'Operations Staff')
  const [mfaEnabled, setMfaEnabled] = useState(existing?.mfaEnabled ?? true)
  const [initialStatus, setInitialStatus] = useState<'Invited' | 'Active'>('Invited')
  const [error, setError] = useState<string | null>(null)

  if (isEdit && !existing) {
    return (
      <div className="space-y-4 pb-8">
        <Alert variant="warning">Platform staff member not found.</Alert>
        <Link
          to="/platform/users"
          className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-primary px-4 text-xs font-semibold text-on-primary"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          <span>Back to Super Admin &amp; Staff</span>
        </Link>
      </div>
    )
  }

  const roleMeta = PLATFORM_ADMIN_ROLE_META[role]

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!name.trim() || !email.trim()) {
      setError('Enter full name and work email.')
      return
    }

    if (isEdit && existing) {
      updatePlatformAdmin(existing.id, {
        name,
        email,
        phone,
        department,
        role: existing.isRoot ? 'Super Admin' : role,
        mfaEnabled,
      })
      navigate('/platform/users', {
        state: { notice: `Updated ${name.trim()} (${existing.isRoot ? 'Super Admin' : role}).` },
      })
      return
    }

    const created = addPlatformAdmin({
      name,
      email,
      phone,
      department,
      role,
      mfaEnabled,
      status: initialStatus,
    })
    navigate('/platform/users', {
      state: { notice: `Added ${created.name} (${created.role}) to the Super Admin team.` },
    })
  }

  return (
    <div className="w-full space-y-5 pb-12">
      <div className="flex items-center gap-3">
        <Link
          to="/platform/users"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition"
          aria-label="Back to Super Admin & Staff"
        >
          <ArrowLeftIcon className="h-4 w-4" />
        </Link>
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            {isEdit ? `Edit ${existing?.name}` : 'Add Super Admin or Platform Staff'}
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            {isEdit
              ? 'Update internal platform team role, department, and security settings'
              : 'Create an internal platform administrator or staff account (not a merchant company user)'}
          </p>
        </div>
      </div>

      {error && (
        <Alert variant="danger" onDismiss={() => setError(null)} className="text-sm">
          {error}
        </Alert>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-8 space-y-5">
          {/* 1. Staff Details */}
          <section className="rounded-xl border border-divider bg-surface p-5 sm:p-6 space-y-4">
            <div className="border-b border-divider/70 pb-3">
              <h2 className="font-heading text-sm sm:text-base font-bold text-black">
                1. Staff Information
              </h2>
              <p className="text-xs text-ink-muted mt-0.5">
                Contact and department details for this internal team member
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="adm-name" className="text-xs font-semibold text-ink">
                  Full Name *
                </label>
                <input
                  id="adm-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Efua Mensah"
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm text-ink focus:border-primary focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="adm-email" className="text-xs font-semibold text-ink">
                  Work Email *
                </label>
                <input
                  id="adm-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="efua@retailpos.gh"
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm text-ink focus:border-primary focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="adm-phone" className="text-xs font-semibold text-ink">
                  Phone Number
                </label>
                <input
                  id="adm-phone"
                  type="tel"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+233 24 000 0000"
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm text-ink focus:border-primary focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="adm-dept" className="text-xs font-semibold text-ink">
                  Department
                </label>
                <select
                  id="adm-dept"
                  value={department}
                  onChange={(e) => setDepartment(e.target.value)}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink cursor-pointer"
                >
                  <option value="Executive Platform">Executive Platform</option>
                  <option value="Platform Operations">Platform Operations</option>
                  <option value="Merchant Onboarding">Merchant Onboarding</option>
                  <option value="Revenue & Subscriptions">Revenue &amp; Subscriptions</option>
                  <option value="Merchant Support">Merchant Support</option>
                  <option value="Risk & Compliance">Risk &amp; Compliance</option>
                </select>
              </div>
            </div>
          </section>

          {/* 2. Platform Role */}
          <section className="rounded-xl border border-divider bg-surface p-5 sm:p-6 space-y-4">
            <div className="border-b border-divider/70 pb-3">
              <h2 className="font-heading text-sm sm:text-base font-bold text-black">
                2. Platform Role
              </h2>
              <p className="text-xs text-ink-muted mt-0.5">
                Choose the access level inside the Super Admin console
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
              {ROLES.map((r) => {
                const active = role === r
                const locked = Boolean(existing?.isRoot && r !== 'Super Admin')
                return (
                  <button
                    key={r}
                    type="button"
                    disabled={locked}
                    onClick={() => setRole(r)}
                    className={`rounded-xl border p-4 text-left transition ${
                      locked
                        ? 'opacity-45 cursor-not-allowed border-divider bg-app/40'
                        : active
                          ? 'border-primary bg-selected/35 ring-2 ring-primary/15 cursor-pointer'
                          : 'border-divider bg-surface hover:border-primary/40 cursor-pointer'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-heading text-sm font-bold text-black">{r}</span>
                      {active && (
                        <span className="rounded-full bg-primary px-2 py-0.5 text-[10px] font-bold text-on-primary">
                          Selected
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-ink-muted mt-1.5 leading-relaxed">
                      {PLATFORM_ADMIN_ROLE_META[r].summary}
                    </p>
                  </button>
                )
              })}
            </div>
          </section>

          {/* 3. Security & Activation */}
          <section className="rounded-xl border border-divider bg-surface p-5 sm:p-6 space-y-4">
            <div className="border-b border-divider/70 pb-3">
              <h2 className="font-heading text-sm sm:text-base font-bold text-black">
                3. Security &amp; Activation
              </h2>
            </div>

            <label className="flex items-start justify-between gap-3 cursor-pointer">
              <div>
                <p className="text-sm font-semibold text-ink">Require 2-Step Verification (MFA)</p>
                <p className="text-xs text-ink-muted">
                  Recommended for all Super Admin and platform staff accounts
                </p>
              </div>
              <input
                type="checkbox"
                checked={mfaEnabled}
                onChange={(e) => setMfaEnabled(e.target.checked)}
                className="mt-1 h-4 w-4 accent-primary cursor-pointer"
              />
            </label>

            {!isEdit && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-divider/70">
                <button
                  type="button"
                  onClick={() => setInitialStatus('Invited')}
                  className={`rounded-xl border p-3.5 text-left transition cursor-pointer ${
                    initialStatus === 'Invited'
                      ? 'border-primary bg-selected/30 ring-1 ring-primary/20'
                      : 'border-divider bg-surface hover:bg-app/40'
                  }`}
                >
                  <p className="text-xs sm:text-sm font-bold text-ink">Send Email Invitation</p>
                  <p className="text-xs text-ink-muted mt-0.5">
                    Staff sets their own password via email link
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setInitialStatus('Active')}
                  className={`rounded-xl border p-3.5 text-left transition cursor-pointer ${
                    initialStatus === 'Active'
                      ? 'border-primary bg-selected/30 ring-1 ring-primary/20'
                      : 'border-divider bg-surface hover:bg-app/40'
                  }`}
                >
                  <p className="text-xs sm:text-sm font-bold text-ink">Activate Immediately</p>
                  <p className="text-xs text-ink-muted mt-0.5">
                    Account becomes active right away
                  </p>
                </button>
              </div>
            )}
          </section>
        </div>

        {/* Sticky Access Summary */}
        <aside className="xl:col-span-4 rounded-xl border border-divider bg-surface p-5 sm:p-6 space-y-5 xl:sticky xl:top-20">
          <div className="border-b border-divider/70 pb-3.5">
            <h2 className="font-heading text-sm sm:text-base font-bold text-black">
              Access Summary
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Permissions granted to <strong>{role}</strong>
            </p>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex justify-between gap-2">
              <span className="text-ink-muted">Name</span>
              <span className="font-semibold text-ink truncate">{name.trim() || '—'}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-ink-muted">Email</span>
              <span className="font-semibold text-ink truncate">{email.trim() || '—'}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-ink-muted">Department</span>
              <span className="font-semibold text-ink">{department}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span className="text-ink-muted">MFA Required</span>
              <span className="font-semibold text-ink">{mfaEnabled ? 'Yes' : 'Optional'}</span>
            </div>
          </div>

          <div className="rounded-lg bg-app/70 p-3.5 space-y-2">
            <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              Included Permissions
            </p>
            <ul className="space-y-1.5 text-xs text-ink">
              {roleMeta.permissions.map((perm) => (
                <li key={perm} className="flex items-center gap-2">
                  <CheckCircleIcon className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                  <span>{perm}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="flex flex-col gap-2 pt-1">
            <button
              type="submit"
              className="inline-flex h-10.5 w-full items-center justify-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer"
            >
              <CheckCircleIcon className="h-4 w-4" />
              <span>{isEdit ? 'Save Changes' : 'Add Platform Staff'}</span>
            </button>
            <Link
              to="/platform/users"
              className="inline-flex h-9.5 w-full items-center justify-center rounded-lg border border-divider bg-surface px-4 text-xs font-semibold text-ink hover:bg-app transition"
            >
              Cancel
            </Link>
          </div>
        </aside>
      </form>
    </div>
  )
}

export default PlatformAdminFormPage
