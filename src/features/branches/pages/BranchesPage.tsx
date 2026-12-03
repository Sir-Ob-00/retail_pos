import { useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import type { BranchArchiveBlocker, BranchRow } from '../../../app/context/workspaceDataDef'
import { Alert } from '../../../shared/ui/Alert'
import { TablePagination } from '../../../shared/ui/TablePagination'
import {
  BuildingIcon,
  CheckCircleIcon,
  PlusIcon,
  SearchIcon,
  StoreIcon,
  UsersIcon,
} from '../../../shared/ui/icons'

export function BranchesPage() {
  const location = useLocation()
  const navNotice = (location.state as { notice?: string } | null)?.notice || null

  const { branches, planMaxShops, currentPlan, toggleArchiveBranch, getBranchArchiveBlockers, subscription, isCreationBlocked } =
    useWorkspaceData()
  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(5)
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'warning' | 'info'
    message: string
    blockers?: BranchArchiveBlocker[]
  } | null>(navNotice ? { variant: 'success', message: navNotice } : null)

  const activeCount = branches.filter((b) => b.status === 'Active').length
  const atCap = activeCount >= planMaxShops

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return branches
    return branches.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        b.code.toLowerCase().includes(q) ||
        b.city.toLowerCase().includes(q),
    )
  }, [branches, searchQuery])

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const safePage = Math.min(currentPage, totalPages)
  const paginated = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  const totalTills = branches.reduce((s, b) => s + b.tillsCount, 0)
  const totalStaff = branches.reduce((s, b) => s + b.staffCount, 0)

  const handleToggleArchive = (br: BranchRow) => {
    const res = toggleArchiveBranch(br.id)
    setFeedback({
      variant: res.ok ? 'info' : 'warning',
      message: res.message,
      blockers: res.blockers,
    })
  }

  return (
    <div className="space-y-4 pb-8">
      {isCreationBlocked && (
        <Alert variant="danger" className="text-sm">
          Subscription is <strong>{subscription.status}</strong>. Creating or reactivating shops is paused until billing is restored.{' '}
          <Link to="/subscriptions" className="font-bold underline">Manage subscription →</Link>
        </Alert>
      )}
      {feedback && (
        <Alert
          variant={feedback.variant}
          onDismiss={() => setFeedback(null)}
          className="shadow-2xs py-2.5 text-sm"
        >
          <div className="space-y-2">
            <p className="font-medium">{feedback.message}</p>
            {feedback.blockers && feedback.blockers.length > 0 && (
              <ul className="space-y-1.5 pt-1">
                {feedback.blockers.map((blk) => (
                  <li
                    key={blk.kind}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface/80 border border-amber-200 px-3 py-2 text-xs text-ink"
                  >
                    <div>
                      <strong className="text-amber-900">{blk.label}:</strong>{' '}
                      <span className="text-ink-muted">{blk.detail}</span>
                    </div>
                    <Link to={blk.resolveHref} className="font-bold text-primary underline shrink-0">
                      Resolve →
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Alert>
      )}

      {/* Simple Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-2 rounded-lg border border-divider/80 bg-surface px-3 py-1.5 text-xs font-medium text-ink-muted shadow-2xs">
          <span>Plan Capacity:</span>
          <strong className="text-ink tabular-nums">
            {activeCount} / {planMaxShops} shops
          </strong>
          {atCap && (
            <Link to="/subscriptions" className="font-semibold text-primary hover:underline">
              Upgrade &rarr;
            </Link>
          )}
        </div>

        <Link
          to="/branches/new"
          className="inline-flex items-center justify-center gap-1.5 h-9.5 sm:h-9 rounded-lg bg-primary px-4 text-xs sm:text-sm font-semibold text-on-primary shadow-2xs hover:bg-primary-hover transition"
        >
          <PlusIcon className="h-4 w-4" />
          <span>Add Shop</span>
        </Link>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        <div className="rounded-xl border border-divider/90 border-l-4 border-l-primary bg-surface p-3.5 sm:p-4 xl:p-5 shadow-2xs flex flex-col justify-between min-h-[92px] sm:min-h-[104px]">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs xl:text-sm">Active Shops</span>
            <span className="flex h-7 w-7 xl:h-8 xl:w-8 shrink-0 items-center justify-center rounded-lg bg-selected border border-primary/25 text-primary">
              <StoreIcon className="h-3.5 w-3.5 xl:h-4 xl:w-4" />
            </span>
          </div>
          <span className="font-heading text-base sm:text-lg xl:text-xl font-bold text-ink tabular-nums">
            {activeCount} / {planMaxShops}
          </span>
        </div>

        <div className="rounded-xl border border-divider/90 border-l-4 border-l-emerald-500 bg-surface p-3.5 sm:p-4 xl:p-5 shadow-2xs flex flex-col justify-between min-h-[92px] sm:min-h-[104px]">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs xl:text-sm">Active Tills</span>
            <span className="flex h-7 w-7 xl:h-8 xl:w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 border border-emerald-200/80 text-emerald-700">
              <CheckCircleIcon className="h-3.5 w-3.5 xl:h-4 xl:w-4" />
            </span>
          </div>
          <span className="font-heading text-base sm:text-lg xl:text-xl font-bold text-ink tabular-nums">
            {totalTills}
          </span>
        </div>

        <div className="rounded-xl border border-divider/90 border-l-4 border-l-indigo-500 bg-surface p-3.5 sm:p-4 xl:p-5 shadow-2xs flex flex-col justify-between min-h-[92px] sm:min-h-[104px]">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs xl:text-sm">Assigned Staff</span>
            <span className="flex h-7 w-7 xl:h-8 xl:w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 border border-indigo-200/80 text-indigo-700">
              <UsersIcon className="h-3.5 w-3.5 xl:h-4 xl:w-4" />
            </span>
          </div>
          <span className="font-heading text-base sm:text-lg xl:text-xl font-bold text-ink tabular-nums">
            {totalStaff}
          </span>
        </div>

        <div className="rounded-xl border border-divider/90 border-l-4 border-l-teal-500 bg-surface p-3.5 sm:p-4 xl:p-5 shadow-2xs flex flex-col justify-between min-h-[92px] sm:min-h-[104px]">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs xl:text-sm">Plan Tier</span>
            <span className="flex h-7 w-7 xl:h-8 xl:w-8 shrink-0 items-center justify-center rounded-lg bg-teal-50 border border-teal-200/80 text-teal-700">
              <BuildingIcon className="h-3.5 w-3.5 xl:h-4 xl:w-4" />
            </span>
          </div>
          <span className="font-heading text-base sm:text-lg xl:text-xl font-bold text-ink">
            {currentPlan.name}
          </span>
        </div>
      </div>

      {/* Branches Table */}
      <div className="rounded-xl border border-primary/20 bg-surface shadow-2xs overflow-hidden">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between border-b border-primary/15 bg-selected/55 px-4 py-3">
          <h2 className="font-heading text-sm sm:text-base font-bold text-ink">
            Shops &amp; Branches ({filtered.length})
          </h2>
          <div className="relative flex items-center w-full sm:w-60">
            <SearchIcon className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-ink-muted" />
            <input
              type="text"
              placeholder="Search branches..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-9 sm:h-8.5 w-full rounded-lg border border-divider/80 bg-surface pl-8.5 pr-3 text-xs sm:text-sm text-ink placeholder:text-xs placeholder:text-ink-muted/70 focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        {/* Mobile Cards */}
        <div className="divide-y divide-divider/50 md:hidden">
          {paginated.map((br) => (
            <div key={br.id} className="p-3.5 space-y-2 even:bg-selected/25">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold text-ink text-sm flex items-center gap-1.5">
                    <span className="truncate">{br.name}</span>
                    {br.isHeadquarters && (
                      <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold text-primary">
                        HQ
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-ink-muted mt-0.5">{br.address}</div>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold shrink-0 ${
                    br.status === 'Active'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {br.status}
                </span>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-divider/40 text-xs">
                <span className="text-ink-muted">
                  {br.manager} &middot; {br.tillsCount} tills
                </span>
                <div className="flex items-center gap-1.5">
                  <Link
                    to={`/branches/${br.id}/edit`}
                    className="rounded-lg border border-divider bg-surface px-2.5 py-1 font-semibold text-ink"
                  >
                    Edit
                  </Link>
                  <button
                    type="button"
                    onClick={() => handleToggleArchive(br)}
                    className="rounded-lg border border-divider bg-surface px-2.5 py-1 font-semibold text-ink-muted cursor-pointer"
                  >
                    {br.status === 'Active' ? 'Archive' : 'Restore'}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead>
              <tr className="border-b border-primary/15 bg-selected/85 text-primary uppercase tracking-wider text-[11px] font-bold">
                <th className="py-3 px-4 font-bold">Branch</th>
                <th className="py-3 px-3 font-bold">Address</th>
                <th className="py-3 px-3 font-bold">Manager</th>
                <th className="py-3 px-3 font-bold text-center">Tills / Staff</th>
                <th className="py-3 px-3 font-bold text-right">Status</th>
                <th className="py-3 px-4 font-bold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/40">
              {paginated.map((br) => {
                const blockers = br.status === 'Active' ? getBranchArchiveBlockers(br.id) : []
                return (
                <tr key={br.id} className="even:bg-selected/25 hover:bg-selected/55 transition-colors">
                  <td className="py-3 px-4">
                    <div className="font-semibold text-ink text-sm flex items-center gap-1.5">
                      <span>{br.name}</span>
                      {br.isHeadquarters && (
                        <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold text-primary">
                          HQ
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                      <span className="font-mono text-xs text-ink-muted">{br.code}</span>
                      {blockers.length > 0 && (
                        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-900">
                          {blockers.length} archive blocker{blockers.length > 1 ? 's' : ''}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="py-3 px-3 text-sm text-ink-muted">{br.address}</td>
                  <td className="py-3 px-3 text-sm font-medium text-ink whitespace-nowrap">{br.manager}</td>
                  <td className="py-3 px-3 text-center text-sm font-semibold text-ink tabular-nums whitespace-nowrap">
                    {br.tillsCount} / {br.staffCount}
                  </td>
                  <td className="py-3 px-3 text-right whitespace-nowrap">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        br.status === 'Active'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {br.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <Link
                        to={`/branches/${br.id}/edit`}
                        className="inline-flex h-8 items-center rounded-lg border border-divider/80 bg-surface px-2.5 text-xs font-semibold text-ink hover:border-primary/40 hover:text-primary transition"
                      >
                        Edit
                      </Link>
                      <button
                        type="button"
                        onClick={() => handleToggleArchive(br)}
                        className="h-8 rounded-lg border border-divider/80 bg-surface px-2.5 text-xs font-semibold text-ink-muted hover:text-rose-700 transition cursor-pointer"
                      >
                        {br.status === 'Active' ? 'Archive' : 'Reactivate'}
                      </button>
                    </div>
                  </td>
                </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        <TablePagination
          currentPage={safePage}
          totalItems={filtered.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={(s) => {
            setPageSize(s)
            setCurrentPage(1)
          }}
          itemLabel="branches"
        />
      </div>
    </div>
  )
}

export default BranchesPage
