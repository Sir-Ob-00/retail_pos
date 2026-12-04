import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import type { StaffRole } from '../../../app/context/workspaceDataDef'
import { Alert } from '../../../shared/ui/Alert'
import { ArrowLeftIcon, MailIcon } from '../../../shared/ui/icons'

const ROLE_NOTES: Record<StaffRole, string> = {
  Owner: 'Full access to shops, billing, expenses, staff, POS, reports, and settings.',
  'Sales Person': 'POS checkout, full customer management, stock viewing, receiving, and transfers.',
  Cashier: 'Assigned till checkout, own receipts, offline sync, and approval requests.',
  'Branch Manager': 'Assigned shops, shifts, refunds, transfers, and reports.',
  Stockkeeper: 'Goods received, stock counts, adjustments, and transfers.',
}

export function InviteStaffPage() {
  const navigate = useNavigate()
  const { branches, staff, planMaxStaff, inviteStaff, isCreationBlocked, subscription } =
    useWorkspaceData()
  const activeBranches = branches.filter((b) => b.status === 'Active')
  const usedSeats = staff.filter((s) => s.status === 'Active' || s.status === 'Invited').length
  const blocked = isCreationBlocked || usedSeats >= planMaxStaff

  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<StaffRole>('Cashier')
  const [selectedBranches, setSelectedBranches] = useState<string[]>([
    activeBranches[0]?.name || 'Osu Flagship',
  ])

  const toggleBranch = (branchName: string) => {
    setSelectedBranches((prev) =>
      prev.includes(branchName)
        ? prev.length > 1
          ? prev.filter((b) => b !== branchName)
          : prev
        : [...prev, branchName],
    )
  }

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (blocked || !name.trim() || !email.trim()) return

    const created = inviteStaff({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      role,
      branches: role === 'Owner' ? ['All Branches'] : selectedBranches,
    })

    navigate('/staff', {
      state: { notice: `Invitation sent to ${created.email} (${created.role}).` },
    })
  }

  return (
    <div className="space-y-4 pb-8 max-w-2xl">
      <div className="flex items-center gap-3">
        <Link
          to="/staff"
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition shadow-2xs"
          aria-label="Back to staff"
        >
          <ArrowLeftIcon className="h-4 w-4" />
        </Link>
        <div>
          <h1 className="font-heading text-lg sm:text-xl font-bold text-ink">Invite Team Member</h1>
          <p className="text-xs text-ink-muted">Assign role and shop access</p>
        </div>
      </div>

      {blocked && (
        <Alert variant="warning" className="text-sm">
          {isCreationBlocked ? (
            <>
              Subscription is <strong>{subscription.status}</strong>. Inviting staff is paused until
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
      <form
        onSubmit={handleSubmit}
        className="rounded-xl border border-divider bg-surface p-5 sm:p-6 shadow-2xs space-y-5"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-semibold text-ink mb-1.5">Full Name</label>
            <input
              type="text"
              required
              placeholder="e.g. Akosua Mensah"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm text-ink focus:border-primary focus:outline-none"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-ink mb-1.5">Work Email</label>
            <input
              type="email"
              required
              placeholder="akosua@apextech.gh"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm text-ink focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-semibold text-ink">Role</label>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
            {(['Owner', 'Sales Person', 'Cashier'] as StaffRole[]).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRole(r)}
                className={`rounded-xl border p-3 text-left transition cursor-pointer ${
                  role === r
                    ? 'border-primary bg-selected/45 ring-1 ring-primary/25'
                    : 'border-divider bg-surface hover:bg-app/40'
                }`}
              >
                <div className="text-xs font-bold text-ink">{r}</div>
                <p className="text-[11px] text-ink-muted mt-0.5 leading-snug">{ROLE_NOTES[r]}</p>
              </button>
            ))}
          </div>
        </div>

        <div className="space-y-2">
          <label className="block text-xs font-semibold text-ink">Assigned Shops</label>
          <div className="flex flex-wrap gap-2">
            {activeBranches.map((br) => {
              const checked = selectedBranches.includes(br.name)
              return (
                <button
                  key={br.id}
                  type="button"
                  onClick={() => toggleBranch(br.name)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    checked
                      ? 'border-primary bg-primary text-on-primary'
                      : 'border-divider bg-surface text-ink-muted hover:text-ink'
                  }`}
                >
                  {br.name}
                </button>
              )
            })}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-divider">
          <Link
            to="/staff"
            className="inline-flex h-10 items-center rounded-lg border border-divider bg-surface px-4 text-sm font-semibold text-ink hover:bg-app transition"
          >
            Cancel
          </Link>
          <button
            type="submit"
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-5 text-sm font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer"
          >
            <MailIcon className="h-4 w-4" />
            <span>Send Invitation</span>
          </button>
        </div>
      </form>
    </div>
  )
}

export default InviteStaffPage
