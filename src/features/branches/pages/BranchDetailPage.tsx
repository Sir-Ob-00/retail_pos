import { useContext, useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useParams } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import { AuthContext } from '../../auth/context/authContextDef'
import { LiveBranchDetailView } from '../components/LiveBranchDetailView'
import type { BranchArchiveBlocker } from '../../../app/context/workspaceDataDef'
import { Alert } from '../../../shared/ui/Alert'
import {
  AlertTriangleIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckCircleIcon,
  RefreshCwIcon,
  StoreIcon,
  UsersIcon,
  XIcon,
} from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { formatMoney } from '../../sales/data/mockSales'
import { canonicalBranchId } from '../lib/archive'
import { branchStatusPill, getBranchAssignedStaff } from '../lib/branchHelpers'

function PencilSvg({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg fill="none" viewBox="0 0 24 24" strokeWidth={1.85} stroke="currentColor" aria-hidden="true" className={className}>
      <path strokeLinecap="round" strokeLinejoin="round" d="m16.862 4.487 1.687-1.688a1.875 1.875 0 1 1 2.652 2.652L10.582 16.07a4.5 4.5 0 0 1-1.897 1.13L6 18l.8-2.685a4.5 4.5 0 0 1 1.13-1.897l8.932-8.931Zm0 0L19.5 7.125M18 14v4.75A2.25 2.25 0 0 1 15.75 21H5.25A2.25 2.25 0 0 1 3 18.75V8.25A2.25 2.25 0 0 1 5.25 6H10" />
    </svg>
  )
}

function ArchiveBoxSvg({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" aria-hidden="true" className={className}>
      <path strokeLinecap="round" strokeLinejoin="round" d="m20.25 7.5-.625 10.632a2.25 2.25 0 0 1-2.247 2.118H6.622a2.25 2.25 0 0 1-2.247-2.118L3.75 7.5m8.25 3v6.75m0 0-3-3m3 3 3-3M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125Z" />
    </svg>
  )
}

export function BranchDetailPage() {
  const auth = useContext(AuthContext)
  const token = auth?.session?.token
  const businessId = auth?.session?.activeBusiness.businessId
  if (token && businessId && businessId !== 'unassigned') {
    return <LiveBranchDetailView />
  }
  return <LegacyBranchDetailPage />
}

function LegacyBranchDetailPage() {
  const { id } = useParams<{ id: string }>()
  const location = useLocation()
  const navNotice = (location.state as { notice?: string } | null)?.notice || null

  const { session } = useAuth()
  const {
    branches = [],
    staff = [],
    expenses = [],
    getBranchArchiveBlockers,
    toggleArchiveBranch,
  } = useWorkspaceData()
  const currency = session?.activeBusiness.currency || 'GHS'

  const branch = id ? branches.find((b) => b.id === id) : undefined
  const [confirmArchive, setConfirmArchive] = useState(false)
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'warning' | 'info'
    message: string
    blockers?: BranchArchiveBlocker[]
  } | null>(navNotice ? { variant: 'success', message: navNotice } : null)

  useEffect(() => {
    if (!confirmArchive) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setConfirmArchive(false)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [confirmArchive])

  const assignedStaff = useMemo(
    () => (branch ? getBranchAssignedStaff(branch, staff) : []),
    [branch, staff],
  )

  const shopExpenses = useMemo(() => {
    if (!branch) return []
    const canon = canonicalBranchId(branch.id)
    const nameKey = branch.name.toLowerCase()
    return expenses
      .filter(
        (e) =>
          canonicalBranchId(e.branchId) === canon ||
          e.branchName.toLowerCase() === nameKey,
      )
      .sort((a, b) => b.date.localeCompare(a.date))
  }, [branch, expenses])

  const shopExpensesTotal = useMemo(
    () => shopExpenses.reduce((sum, e) => sum + e.amount, 0),
    [shopExpenses],
  )

  if (!branch) {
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

  const blockers =
    branch.status === 'Active' && getBranchArchiveBlockers
      ? getBranchArchiveBlockers(branch.id)
      : []

  const handleToggleArchive = () => {
    const res = toggleArchiveBranch(branch.id)
    setFeedback({
      variant: res.ok ? (branch.status === 'Active' ? 'info' : 'success') : 'warning',
      message: res.message,
      blockers: res.blockers,
    })
    setConfirmArchive(false)
  }

  return (
    <div className="space-y-5 pb-10">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3 min-w-0">
          <Link
            to="/branches"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition"
            aria-label="Back to shops"
          >
            <ArrowLeftIcon className="h-4 w-4" />
          </Link>
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
            <StoreIcon className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink truncate">
                {branch.name}
              </h1>
              {branch.isHeadquarters && (
                <span className="inline-flex rounded-full bg-primary/10 border border-primary/20 px-2 py-0.5 text-[10px] font-bold text-primary">
                  HQ
                </span>
              )}
              <span
                className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${branchStatusPill(
                  branch.status,
                )}`}
              >
                {branch.status}
              </span>
            </div>
            <p className="text-xs text-ink-muted mt-0.5 truncate">
              <span className="font-mono">{branch.code}</span> · {branch.city} · {branch.address}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            to={`/branches/${encodeURIComponent(branch.id)}/edit`}
            className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-indigo-200/80 bg-indigo-50 px-3 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 transition"
          >
            <PencilSvg className="h-3.5 w-3.5" />
            <span>Edit Shop</span>
          </Link>

          {branch.status === 'Active' ? (
            <button
              type="button"
              onClick={() => setConfirmArchive(true)}
              className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-amber-200/80 bg-amber-50 px-3 text-xs font-semibold text-amber-800 hover:bg-amber-100 transition cursor-pointer"
            >
              <ArchiveBoxSvg className="h-3.5 w-3.5" />
              <span>Archive</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={handleToggleArchive}
              className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-emerald-200/80 bg-emerald-50 px-3 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 transition cursor-pointer"
            >
              <RefreshCwIcon className="h-3.5 w-3.5" />
              <span>Reactivate</span>
            </button>
          )}
        </div>
      </div>

      {feedback && (
        <Alert variant={feedback.variant} onDismiss={() => setFeedback(null)} className="text-sm">
          {feedback.message}
        </Alert>
      )}

      {/* 4 Compact Uniform White KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5">
          <p className="text-xs sm:text-sm font-bold text-black">Status</p>
          <p
            className={`mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight ${
              branch.status === 'Active' ? 'text-emerald-700' : 'text-ink-muted'
            }`}
          >
            {branch.status}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">
            {branch.isHeadquarters ? 'Headquarters location' : 'Retail branch'}
          </p>
        </div>

        <div className="rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5">
          <p className="text-xs sm:text-sm font-bold text-black">Assigned Staff</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-indigo-700 tabular-nums">
            {assignedStaff.length}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">Active team members</p>
        </div>

        <div className="rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5">
          <p className="text-xs sm:text-sm font-bold text-black">Archive Blockers</p>
          <p
            className={`mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight tabular-nums ${
              blockers.length > 0 ? 'text-amber-700' : 'text-emerald-700'
            }`}
          >
            {blockers.length}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">
            {blockers.length > 0 ? 'Resolve before archiving' : 'Clear to archive'}
          </p>
        </div>

        <div className="rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5">
          <p className="text-xs sm:text-sm font-bold text-black">Shop Expenses</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-rose-700 tabular-nums truncate">
            {currency} {formatMoney(shopExpensesTotal)}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">
            {shopExpenses.length} recorded entr{shopExpenses.length === 1 ? 'y' : 'ies'}
          </p>
        </div>
      </div>

      {/* Main Content Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Shop Info & Archive Readiness */}
        <div className="lg:col-span-5 space-y-5">
          <section className="rounded-xl border border-divider bg-surface overflow-hidden">
            <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <h2 className="font-heading text-sm font-bold text-black">Shop Information</h2>
            </div>

            <div className="p-5 space-y-4">
              <dl className="grid grid-cols-2 gap-3.5 text-xs">
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    Branch Code
                  </dt>
                  <dd className="mt-1 font-mono text-sm font-bold text-ink">{branch.code}</dd>
                </div>
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    City
                  </dt>
                  <dd className="mt-1 text-sm font-semibold text-ink">{branch.city}</dd>
                </div>
                <div className="col-span-2">
                  <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    Street Address
                  </dt>
                  <dd className="mt-1 text-sm font-medium text-ink">{branch.address}</dd>
                </div>
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    Branch Manager
                  </dt>
                  <dd className="mt-1 text-sm font-semibold text-ink">{branch.manager}</dd>
                </div>
                <div>
                  <dt className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    Designation
                  </dt>
                  <dd className="mt-1 text-sm font-semibold text-ink">
                    {branch.isHeadquarters ? 'Headquarters' : 'Retail Branch'}
                  </dd>
                </div>
              </dl>

              <div className="border-t border-divider/60 pt-3.5 flex flex-wrap gap-2">
                <Link
                  to="/inventory"
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-divider bg-app/50 px-2.5 text-xs font-semibold text-ink hover:border-primary/40 hover:text-primary transition"
                >
                  <span>Stock Counts</span>
                  <ArrowRightIcon className="h-3 w-3" />
                </Link>
                <Link
                  to="/reports"
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-divider bg-app/50 px-2.5 text-xs font-semibold text-ink hover:border-primary/40 hover:text-primary transition"
                >
                  <span>Reports</span>
                  <ArrowRightIcon className="h-3 w-3" />
                </Link>
                <Link
                  to="/expenses"
                  className="inline-flex h-8 items-center gap-1 rounded-lg border border-divider bg-app/50 px-2.5 text-xs font-semibold text-ink hover:border-primary/40 hover:text-primary transition"
                >
                  <span>Expenses</span>
                  <ArrowRightIcon className="h-3 w-3" />
                </Link>
              </div>
            </div>
          </section>

          <section className="rounded-xl border border-divider bg-surface overflow-hidden">
            <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <h2 className="font-heading text-sm font-bold text-black">Archive Readiness</h2>
            </div>

            <div className="p-5">
              {branch.status === 'Archived' ? (
                <p className="text-xs sm:text-sm text-ink-muted">
                  This shop is currently archived. Historical sales, stock records, and expenses
                  remain preserved. Reactivate it anytime if your plan has an available shop slot.
                </p>
              ) : blockers.length === 0 ? (
                <div className="flex items-center gap-2.5 rounded-lg border border-emerald-200/80 bg-emerald-50/60 px-3.5 py-3 text-xs text-emerald-900">
                  <CheckCircleIcon className="h-4.5 w-4.5 text-emerald-700 shrink-0" />
                  <span>No open shifts, unresolved transfers, or pending sync blockers.</span>
                </div>
              ) : (
                <ul className="space-y-2">
                  {blockers.map((blk) => (
                    <li
                      key={blk.kind}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200/80 bg-amber-50/60 px-3 py-2.5 text-xs text-ink"
                    >
                      <div>
                        <strong className="text-amber-900">{blk.label}:</strong>{' '}
                        <span className="text-ink-muted">{blk.detail}</span>
                      </div>
                      <Link to={blk.resolveHref} className="font-semibold text-primary underline shrink-0">
                        Resolve &rarr;
                      </Link>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </section>
        </div>

        {/* Right Column: Assigned Staff & Recent Shop Expenses */}
        <div className="lg:col-span-7 space-y-5">
          <section className="rounded-xl border border-divider bg-surface overflow-hidden">
            <div className="flex items-center justify-between gap-2 bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <h2 className="font-heading text-sm font-bold text-black">
                Assigned Staff ({assignedStaff.length})
              </h2>
              <Link to="/staff" className="text-xs font-semibold text-primary hover:underline">
                Manage Staff
              </Link>
            </div>

            {assignedStaff.length === 0 ? (
              <div className="px-5 py-8 text-center space-y-1.5">
                <UsersIcon className="mx-auto h-5 w-5 text-ink-muted" />
                <p className="text-xs sm:text-sm font-semibold text-ink">No staff assigned yet</p>
                <p className="text-xs text-ink-muted">
                  Assign cashiers, stockkeepers, or managers to this shop from Staff &amp; Roles.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-divider/60">
                {assignedStaff.map((member) => (
                  <div
                    key={member.id}
                    className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-app/35 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink truncate">{member.name}</p>
                      <p className="text-xs text-ink-muted truncate">{member.email}</p>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="inline-flex rounded-full border border-divider bg-app px-2.5 py-0.5 text-[11px] font-semibold text-ink">
                        {member.role}
                      </span>
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold border ${
                          member.status === 'Active'
                            ? 'bg-emerald-50 text-emerald-800 border-emerald-200/80'
                            : 'bg-amber-50 text-amber-800 border-amber-200/80'
                        }`}
                      >
                        {member.status}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          <section className="rounded-xl border border-divider bg-surface overflow-hidden">
            <div className="flex items-center justify-between gap-2 bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <h2 className="font-heading text-sm font-bold text-black">
                Recent Shop Expenses ({shopExpenses.length})
              </h2>
              <Link to="/expenses/new" className="text-xs font-semibold text-primary hover:underline">
                Record Expense
              </Link>
            </div>

            {shopExpenses.length === 0 ? (
              <p className="px-5 py-8 text-center text-xs sm:text-sm text-ink-muted">
                No expenses recorded for this shop yet.
              </p>
            ) : (
              <div className="divide-y divide-divider/60">
                {shopExpenses.slice(0, 5).map((exp) => (
                  <Link
                    key={exp.id}
                    to={`/expenses/${encodeURIComponent(exp.id)}`}
                    className="px-5 py-3 flex items-center justify-between gap-3 hover:bg-app/40 transition-colors"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-ink truncate">{exp.title}</p>
                      <p className="text-xs text-ink-muted truncate">
                        {exp.vendor} · {exp.date}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-bold text-ink tabular-nums">
                        {currency} {formatMoney(exp.amount)}
                      </p>
                      <p className="text-[11px] text-ink-muted">{exp.status}</p>
                    </div>
                  </Link>
                ))}
              </div>
            )}
          </section>
        </div>
      </div>

      {/* Archive Confirmation Dialog */}
      {confirmArchive && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="archive-detail-shop-title"
          onClick={() => setConfirmArchive(false)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-divider bg-surface shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <div className="flex items-center gap-2">
                <AlertTriangleIcon className="h-4.5 w-4.5 text-amber-700" />
                <h2
                  id="archive-detail-shop-title"
                  className="font-heading text-sm font-bold text-black"
                >
                  Archive Shop
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setConfirmArchive(false)}
                aria-label="Close dialog"
                className="text-ink-muted hover:text-ink cursor-pointer"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs sm:text-sm text-ink-muted">
              {blockers.length > 0 ? (
                <>
                  <p className="text-ink font-medium">
                    Resolve {blockers.length} active blocker{blockers.length === 1 ? '' : 's'}{' '}
                    before archiving <strong>{branch.name}</strong>:
                  </p>
                  <ul className="space-y-1.5">
                    {blockers.map((blk) => (
                      <li
                        key={blk.kind}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-200/80 bg-amber-50/70 px-3 py-2 text-xs text-ink"
                      >
                        <div>
                          <strong className="text-amber-900">{blk.label}:</strong>{' '}
                          <span className="text-ink-muted">{blk.detail}</span>
                        </div>
                        <Link
                          to={blk.resolveHref}
                          onClick={() => setConfirmArchive(false)}
                          className="font-semibold text-primary underline shrink-0"
                        >
                          Resolve &rarr;
                        </Link>
                      </li>
                    ))}
                  </ul>
                </>
              ) : (
                <p>
                  Archive <strong className="text-ink">{branch.name}</strong>? Historical records
                  will remain intact, and one active shop slot will be freed on your plan.
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-divider px-5 py-3 bg-app/30">
              <button
                type="button"
                onClick={() => setConfirmArchive(false)}
                className="inline-flex h-9 items-center rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={blockers.length > 0}
                onClick={handleToggleArchive}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-amber-600 px-3.5 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-45 disabled:pointer-events-none transition cursor-pointer"
              >
                <ArchiveBoxSvg className="h-3.5 w-3.5" />
                <span>Archive Shop</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default BranchDetailPage
