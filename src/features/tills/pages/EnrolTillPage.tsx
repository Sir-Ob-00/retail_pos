import { useState } from 'react'
import { Link } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import { Alert } from '../../../shared/ui/Alert'
import { ArrowLeftIcon, CheckCircleIcon, ShieldCheckIcon } from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'

export function EnrolTillPage() {
  const { session } = useAuth()
  const { tills, planMaxTills, enrolTill, isCreationBlocked, subscription } = useWorkspaceData()
  const branches = session?.activeBusiness.branches || []
  const activeTillsCount = tills.filter((t) => t.status !== 'Revoked').length
  const blocked = isCreationBlocked || activeTillsCount >= planMaxTills

  const [name, setName] = useState('')
  const [branchId, setBranchId] = useState(branches[0]?.id || 'br_osu')
  const [result, setResult] = useState<{ code: string; token: string; branchName: string } | null>(
    null,
  )

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (blocked || !name.trim()) return
    const branch = branches.find((b) => b.id === branchId)
    const { till, token } = enrolTill({
      name: name.trim(),
      branchId: branch?.id || 'br_osu',
      branchName: branch?.name || 'Osu Flagship',
      branchCode: branch?.code || 'OSU-01',
    })
    setResult({ code: till.code, token, branchName: till.branchName })
    setName('')
  }

  return (
    <div className="space-y-4 pb-8 max-w-2xl">
      <div className="flex items-center gap-3">
        <Link
          to="/tills"
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition shadow-2xs"
          aria-label="Back to tills"
        >
          <ArrowLeftIcon className="h-4 w-4" />
        </Link>
        <div>
          <h1 className="font-heading text-lg sm:text-xl font-bold text-ink">Enrol New Till</h1>
          <p className="text-xs text-ink-muted">Register an offline-capable checkout device</p>
        </div>
      </div>

      {blocked && (
        <Alert variant="warning" className="text-sm">
          {isCreationBlocked ? (
            <>
              Subscription is <strong>{subscription.status}</strong>. Enrolling new tills is paused.{' '}
            </>
          ) : (
            <>
              Till limit reached ({activeTillsCount} / {planMaxTills}).{' '}
            </>
          )}
          <Link to="/subscriptions" className="font-bold underline">
            Manage plan &rarr;
          </Link>
        </Alert>
      )}
      {result ? (
        <div className="rounded-xl border border-emerald-200 bg-surface p-6 shadow-2xs space-y-5 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-700">
            <ShieldCheckIcon className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <h2 className="font-heading text-lg font-bold text-ink">
              {result.code} Enrolled
            </h2>
            <p className="text-xs text-ink-muted">
              Bound to <strong className="text-ink">{result.branchName}</strong>. Enter this token on
              the desktop till app.
            </p>
          </div>

          <div className="mx-auto max-w-sm rounded-xl border border-emerald-200 bg-emerald-50/70 py-3 px-4 font-mono text-lg font-extrabold tracking-widest text-ink">
            {result.token}
          </div>

          <div className="flex items-center justify-center gap-2.5 pt-2">
            <button
              type="button"
              onClick={() => setResult(null)}
              className="h-10 rounded-lg border border-divider bg-surface px-4 text-sm font-semibold text-ink hover:bg-app cursor-pointer"
            >
              Enrol Another
            </button>
            <Link
              to="/tills"
              className="inline-flex h-10 items-center rounded-lg bg-primary px-5 text-sm font-semibold text-on-primary hover:bg-primary-hover transition"
            >
              View All Tills
            </Link>
          </div>
        </div>
      ) : (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-divider bg-surface p-5 sm:p-6 shadow-2xs space-y-5"
        >
          <div>
            <label className="block text-xs font-semibold text-ink mb-1.5">Till Name</label>
            <input
              type="text"
              required
              placeholder="e.g. Osu Showroom Desk"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
            />
          </div>

          <div>
            <label className="block text-xs font-semibold text-ink mb-1.5">Assign Branch</label>
            <select
              value={branchId}
              onChange={(e) => setBranchId(e.target.value)}
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
            >
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.code})
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-divider">
            <Link
              to="/tills"
              className="inline-flex h-10 items-center rounded-lg border border-divider bg-surface px-4 text-sm font-semibold text-ink hover:bg-app transition"
            >
              Cancel
            </Link>
            <button
              type="submit"
              className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-5 text-sm font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer"
            >
              <CheckCircleIcon className="h-4 w-4" />
              <span>Generate Enrolment Token</span>
            </button>
          </div>
        </form>
      )}
    </div>
  )
}

export default EnrolTillPage
