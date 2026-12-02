import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import type { StaffRole } from '../../../app/context/workspaceDataDef'
import { Alert } from '../../../shared/ui/Alert'
import { ArrowLeftIcon, CheckCircleIcon, ShieldCheckIcon, UsersIcon } from '../../../shared/ui/icons'

const ROLES: { value: StaffRole; summary: string }[] = [
  { value: 'Owner', summary: 'Full business, billing, staff, and multi-shop control' },
  { value: 'Branch Manager', summary: 'POS, refunds, stock approvals, and branch reports' },
  { value: 'Stockkeeper', summary: 'Receive deliveries, stock counts, and inter-branch transfers' },
  { value: 'Cashier', summary: 'POS checkout, shift open/close, and own receipts' },
]

export function EditStaffPage() {
  const { id } = useParams<{ id: string }>()
  const navigate = useNavigate()
  const { staff, branches, updateStaff } = useWorkspaceData()

  const member = staff.find((s) => s.id === id)
  const availableBranches = branches.filter((b) => b.status === 'Active')

  const [name, setName] = useState(member?.name || '')
  const [role, setRole] = useState<StaffRole>(member?.role || 'Cashier')
  const [selectedBranches, setSelectedBranches] = useState<string[]>(member?.branches || [])
  const [mfaEnabled, setMfaEnabled] = useState(member?.mfaEnabled ?? false)
  const [error, setError] = useState<string | null>(null)

  if (!member) {
    return (
      <div className="space-y-4 pb-10">
        <Alert variant="warning">Staff member not found.</Alert>
        <Link
          to="/staff"
          className="inline-flex items-center gap-1.5 h-9.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary"
        >
          <ArrowLeftIcon className="h-4 w-4" />
          <span>Back to Staff</span>
        </Link>
      </div>
    )
  }

  const toggleBranch = (branchName: string) => {
    setSelectedBranches((prev) =>
      prev.includes(branchName) ? prev.filter((b) => b !== branchName) : [...prev, branchName],
    )
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!name.trim()) {
      setError('Full name is required.')
      return
    }
    if (selectedBranches.length === 0) {
      setError('Assign at least one active shop to this staff member.')
      return
    }
    updateStaff(member.id, {
      name: name.trim(),
      role,
      branches: selectedBranches,
      mfaEnabled,
    })
    navigate('/staff', {
      state: { notice: `Updated ${name.trim()} (${role} · ${selectedBranches.length} shop${selectedBranches.length > 1 ? 's' : ''}).` },
    })
  }

  return (
    <div className="space-y-4 pb-10 max-w-3xl">
      <div className="flex items-center gap-3">
        <Link
          to="/staff"
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-divider/90 bg-surface text-ink-muted hover:text-ink hover:border-primary/40 transition shadow-2xs"
          aria-label="Back to Staff"
        >
          <ArrowLeftIcon className="h-4.5 w-4.5" />
        </Link>
        <div>
          <h1 className="font-heading text-lg sm:text-xl font-bold text-ink">
            Edit Staff Access · {member.name}
          </h1>
          <p className="text-xs text-ink-muted">{member.email} · Current status: {member.status}</p>
        </div>
      </div>

      {error && (
        <Alert variant="danger" onDismiss={() => setError(null)} className="text-sm">
          {error}
        </Alert>
      )}

      <form onSubmit={handleSubmit} className="rounded-xl border border-divider/90 bg-surface p-5 shadow-2xs space-y-5">
        <div className="space-y-1.5">
          <label htmlFor="edit-staff-name" className="text-xs font-semibold text-ink">
            Full Name
          </label>
          <input
            id="edit-staff-name"
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
          />
        </div>

        {/* Role Selector */}
        <div className="space-y-2">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-ink">
            <UsersIcon className="h-3.5 w-3.5 text-primary" />
            <span>Role &amp; Permissions</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {ROLES.map((item) => (
              <button
                key={item.value}
                type="button"
                disabled={member.role === 'Owner' && item.value !== 'Owner'}
                onClick={() => setRole(item.value)}
                className={`rounded-xl border p-3 text-left transition cursor-pointer disabled:opacity-50 ${
                  role === item.value
                    ? 'border-primary bg-selected/60 ring-2 ring-primary/15'
                    : 'border-divider/80 bg-surface hover:bg-app/50'
                }`}
              >
                <div className="text-sm font-bold text-ink">{item.value}</div>
                <div className="text-xs text-ink-muted mt-0.5">{item.summary}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Multi-Branch Assignment */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-ink">
              Assigned Shops ({selectedBranches.length} selected)
            </span>
            <button
              type="button"
              onClick={() => setSelectedBranches(availableBranches.map((b) => b.name))}
              className="text-xs font-semibold text-primary hover:underline cursor-pointer"
            >
              Assign all active shops
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {availableBranches.map((b) => {
              const checked = selectedBranches.includes(b.name)
              return (
                <label
                  key={b.id}
                  className={`flex items-start gap-2.5 rounded-xl border p-3 cursor-pointer transition ${
                    checked ? 'border-primary bg-selected/45' : 'border-divider/80 hover:bg-app/40'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleBranch(b.name)}
                    className="mt-0.5 accent-primary"
                  />
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-ink truncate">{b.name}</p>
                    <p className="text-[11px] text-ink-muted">{b.code} · {b.city}</p>
                  </div>
                </label>
              )
            })}
          </div>
        </div>

        {/* MFA Toggle */}
        <label className="flex items-center justify-between rounded-xl border border-divider/80 bg-app/35 px-4 py-3 cursor-pointer">
          <div className="flex items-center gap-2.5">
            <ShieldCheckIcon className="h-4.5 w-4.5 text-emerald-600" />
            <div>
              <p className="text-sm font-semibold text-ink">Two-Factor Authentication (MFA)</p>
              <p className="text-xs text-ink-muted">Require authenticator code on login</p>
            </div>
          </div>
          <input
            type="checkbox"
            checked={mfaEnabled}
            onChange={(e) => setMfaEnabled(e.target.checked)}
            className="h-4 w-4 accent-primary"
          />
        </label>

        <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t border-divider/60">
          <Link
            to="/staff"
            className="inline-flex h-9.5 items-center rounded-lg border border-divider bg-surface px-4 text-xs font-semibold text-ink hover:bg-app transition"
          >
            Cancel
          </Link>
          <button
            type="submit"
            className="inline-flex h-9.5 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer"
          >
            <CheckCircleIcon className="h-4 w-4" />
            <span>Save Changes</span>
          </button>
        </div>
      </form>
    </div>
  )
}

export default EditStaffPage
