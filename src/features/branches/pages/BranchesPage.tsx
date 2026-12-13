import { useContext, useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import { AuthContext } from '../../auth/context/authContextDef'
import { LiveBranchesView } from '../components/LiveBranchesView'
import type { BranchArchiveBlocker, BranchRow } from '../../../app/context/workspaceDataDef'
import { downloadCsvFile } from '../../../shared/lib/exportUtils'
import { Alert } from '../../../shared/ui/Alert'
import { TablePagination } from '../../../shared/ui/TablePagination'
import {
  AlertTriangleIcon,
  DownloadIcon,
  EyeIcon,
  PlusIcon,
  RefreshCwIcon,
  SearchIcon,
  StoreIcon,
  XIcon,
} from '../../../shared/ui/icons'
import { branchStatusPill, getEffectiveStaffCount } from '../lib/branchHelpers'

type BranchStatusFilter = 'All' | BranchRow['status']
type BranchSortBy = 'hq_first' | 'name_asc' | 'code_asc' | 'staff_desc'
type BranchViewMode = 'cards' | 'list'

interface EnrichedBranch extends BranchRow {
  assignedStaffCount: number
  blockers: BranchArchiveBlocker[]
}

function GridSvg({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" aria-hidden="true" className={className}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6A2.25 2.25 0 0 1 6 3.75h2.25A2.25 2.25 0 0 1 10.5 6v2.25a2.25 2.25 0 0 1-2.25 2.25H6a2.25 2.25 0 0 1-2.25-2.25V6ZM3.75 15.75A2.25 2.25 0 0 1 6 13.5h2.25a2.25 2.25 0 0 1 2.25 2.25V18a2.25 2.25 0 0 1-2.25 2.25H6A2.25 2.25 0 0 1 3.75 18v-2.25ZM13.5 6a2.25 2.25 0 0 1 2.25-2.25H18A2.25 2.25 0 0 1 20.25 6v2.25A2.25 2.25 0 0 1 18 10.5h-2.25a2.25 2.25 0 0 1-2.25-2.25V6ZM13.5 15.75a2.25 2.25 0 0 1 2.25-2.25H18a2.25 2.25 0 0 1 2.25 2.25V18A2.25 2.25 0 0 1 18 20.25h-2.25A2.25 2.25 0 0 1 13.5 18v-2.25Z" />
    </svg>
  )
}

function ListSvg({ className = 'h-3.5 w-3.5' }: { className?: string }) {
  return (
    <svg fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" aria-hidden="true" className={className}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 6.75h12M8.25 12h12m-12 5.25h12M3.75 6.75h.007v.008H3.75V6.75Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0ZM3.75 12h.007v.008H3.75V12Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Zm-.375 5.25h.007v.008H3.75v-.008Zm.375 0a.375.375 0 1 1-.75 0 .375.375 0 0 1 .75 0Z" />
    </svg>
  )
}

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

export function BranchesPage() {
  const auth = useContext(AuthContext)
  const token = auth?.session?.token
  const businessId = auth?.session?.activeBusiness.businessId
  if (token && businessId && businessId !== 'unassigned') {
    return <LiveBranchesView />
  }
  return <LegacyBranchesPage />
}

function LegacyBranchesPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const navNotice = (location.state as { notice?: string } | null)?.notice || null

  const {
    branches = [],
    staff = [],
    planMaxShops,
    currentPlan,
    toggleArchiveBranch,
    getBranchArchiveBlockers,
    subscription,
    isCreationBlocked = false,
  } = useWorkspaceData()

  const [viewMode, setViewMode] = useState<BranchViewMode>('cards')
  const [statusFilter, setStatusFilter] = useState<BranchStatusFilter>('All')
  const [cityFilter, setCityFilter] = useState('all')
  const [sortBy, setSortBy] = useState<BranchSortBy>('hq_first')
  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(9)
  const [archiveTarget, setArchiveTarget] = useState<EnrichedBranch | null>(null)
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'warning' | 'info'
    message: string
    blockers?: BranchArchiveBlocker[]
  } | null>(navNotice ? { variant: 'success', message: navNotice } : null)

  useEffect(() => {
    if (!archiveTarget) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setArchiveTarget(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [archiveTarget])

  const enriched = useMemo<EnrichedBranch[]>(() => {
    return branches.map((br) => ({
      ...br,
      assignedStaffCount: getEffectiveStaffCount(br, staff),
      blockers:
        br.status === 'Active' && getBranchArchiveBlockers
          ? getBranchArchiveBlockers(br.id)
          : [],
    }))
  }, [branches, staff, getBranchArchiveBlockers])

  const activeCount = useMemo(
    () => enriched.filter((b) => b.status === 'Active').length,
    [enriched],
  )
  const archivedCount = enriched.length - activeCount
  const atCap = activeCount >= planMaxShops
  const totalAssignedStaff = useMemo(
    () =>
      enriched
        .filter((b) => b.status === 'Active')
        .reduce((sum, b) => sum + b.assignedStaffCount, 0),
    [enriched],
  )

  const cityOptions = useMemo(() => {
    const cities = new Set<string>(enriched.map((b) => b.city).filter(Boolean))
    return [...cities].sort((a, b) => a.localeCompare(b))
  }, [enriched])

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const matches = enriched.filter((b) => {
      if (statusFilter !== 'All' && b.status !== statusFilter) return false
      if (cityFilter !== 'all' && b.city !== cityFilter) return false
      if (!q) return true
      return [b.name, b.code, b.city, b.address, b.manager]
        .join(' ')
        .toLowerCase()
        .includes(q)
    })

    return [...matches].sort((a, b) => {
      if (sortBy === 'hq_first') {
        if (a.isHeadquarters !== b.isHeadquarters) return a.isHeadquarters ? -1 : 1
        if (a.status !== b.status) return a.status === 'Active' ? -1 : 1
        return a.name.localeCompare(b.name)
      }
      if (sortBy === 'code_asc') return a.code.localeCompare(b.code)
      if (sortBy === 'staff_desc') {
        if (b.assignedStaffCount !== a.assignedStaffCount) {
          return b.assignedStaffCount - a.assignedStaffCount
        }
        return a.name.localeCompare(b.name)
      }
      return a.name.localeCompare(b.name)
    })
  }, [enriched, statusFilter, cityFilter, searchQuery, sortBy])

  const hasFilters =
    statusFilter !== 'All' || cityFilter !== 'all' || searchQuery.trim() !== ''

  const resetFilters = () => {
    setStatusFilter('All')
    setCityFilter('all')
    setSearchQuery('')
    setCurrentPage(1)
  }

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const safePage = Math.min(currentPage, totalPages)
  const paginated = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  const handleExportCsv = () => {
    if (filtered.length === 0) return
    downloadCsvFile(`shops_branches_${new Date().toISOString().slice(0, 10)}.csv`, [
      ['Code', 'Shop Name', 'HQ', 'City', 'Address', 'Manager', 'Assigned Staff', 'Status'],
      ...filtered.map((b) => [
        b.code,
        b.name,
        b.isHeadquarters ? 'Yes' : 'No',
        b.city,
        b.address,
        b.manager,
        b.assignedStaffCount,
        b.status,
      ]),
    ])
    setFeedback({
      variant: 'success',
      message: `Exported ${filtered.length} shop${filtered.length === 1 ? '' : 's'} to CSV.`,
    })
  }

  const handleReactivate = (br: EnrichedBranch) => {
    const res = toggleArchiveBranch(br.id)
    setFeedback({
      variant: res.ok ? 'success' : 'warning',
      message: res.message,
      blockers: res.blockers,
    })
  }

  const handleConfirmArchive = () => {
    if (!archiveTarget) return
    const res = toggleArchiveBranch(archiveTarget.id)
    setFeedback({
      variant: res.ok ? 'info' : 'warning',
      message: res.message,
      blockers: res.blockers,
    })
    setArchiveTarget(null)
  }

  const renderActions = (br: EnrichedBranch) => (
    <div className="inline-flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
      <Link
        to={`/branches/${encodeURIComponent(br.id)}`}
        title={`View ${br.name}`}
        aria-label={`View ${br.name}`}
        className="inline-flex h-7.5 w-7.5 items-center justify-center rounded-lg border border-sky-200/80 bg-sky-50 text-sky-700 hover:bg-sky-100 transition"
      >
        <EyeIcon className="h-3.5 w-3.5" />
      </Link>

      <Link
        to={`/branches/${encodeURIComponent(br.id)}/edit`}
        title={`Edit ${br.name}`}
        aria-label={`Edit ${br.name}`}
        className="inline-flex h-7.5 w-7.5 items-center justify-center rounded-lg border border-indigo-200/80 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 transition"
      >
        <PencilSvg className="h-3.5 w-3.5" />
      </Link>

      {br.status === 'Active' ? (
        <button
          type="button"
          onClick={() => setArchiveTarget(br)}
          title={`Archive ${br.name}`}
          aria-label={`Archive ${br.name}`}
          className="inline-flex h-7.5 w-7.5 items-center justify-center rounded-lg border border-amber-200/80 bg-amber-50 text-amber-800 hover:bg-amber-100 transition cursor-pointer"
        >
          <ArchiveBoxSvg className="h-3.5 w-3.5" />
        </button>
      ) : (
        <button
          type="button"
          onClick={() => handleReactivate(br)}
          title={`Reactivate ${br.name}`}
          aria-label={`Reactivate ${br.name}`}
          className="inline-flex h-7.5 w-7.5 items-center justify-center rounded-lg border border-emerald-200/80 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition cursor-pointer"
        >
          <RefreshCwIcon className="h-3.5 w-3.5" />
        </button>
      )}
    </div>
  )

  return (
    <div className="space-y-5 pb-10">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            Shops &amp; Branches
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Manage retail locations, branch managers, staff coverage, and plan capacity
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3 text-xs text-ink-muted">
            <span>Capacity:</span>
            <strong className="text-ink tabular-nums">
              {activeCount} / {planMaxShops}
            </strong>
            {atCap && (
              <Link to="/subscriptions" className="font-semibold text-primary hover:underline ml-1">
                Upgrade
              </Link>
            )}
          </div>

          <button
            type="button"
            disabled={filtered.length === 0}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3 text-xs sm:text-sm font-medium text-ink hover:bg-app disabled:opacity-45 disabled:pointer-events-none transition cursor-pointer whitespace-nowrap"
          >
            <DownloadIcon className="h-3.5 w-3.5 text-ink-muted" />
            <span>Export CSV</span>
          </button>

          <Link
            to="/branches/new"
            className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-primary px-3.5 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition whitespace-nowrap"
          >
            <PlusIcon className="h-4 w-4" />
            <span>Add Shop</span>
          </Link>
        </div>
      </div>

      {isCreationBlocked && (
        <Alert variant="danger" className="text-sm">
          Subscription is <strong>{subscription.status}</strong>. Creating or reactivating shops is
          paused until billing is restored.{' '}
          <Link to="/subscriptions" className="font-bold underline">
            Manage subscription &rarr;
          </Link>
        </Alert>
      )}

      {feedback && (
        <Alert variant={feedback.variant} onDismiss={() => setFeedback(null)} className="text-sm">
          <div className="space-y-2">
            <p className="font-medium">{feedback.message}</p>
            {feedback.blockers && feedback.blockers.length > 0 && (
              <ul className="space-y-1.5 pt-1">
                {feedback.blockers.map((blk) => (
                  <li
                    key={blk.kind}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-surface/85 border border-amber-200 px-3 py-2 text-xs text-ink"
                  >
                    <div>
                      <strong className="text-amber-900">{blk.label}:</strong>{' '}
                      <span className="text-ink-muted">{blk.detail}</span>
                    </div>
                    <Link to={blk.resolveHref} className="font-bold text-primary underline shrink-0">
                      Resolve &rarr;
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Alert>
      )}

      {/* 4 Compact Uniform White Clickable KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => {
            setStatusFilter((prev) => (prev === 'Active' ? 'All' : 'Active'))
            setCurrentPage(1)
          }}
          className={`text-left rounded-xl border bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 transition cursor-pointer ${
            statusFilter === 'Active'
              ? 'border-primary/60 ring-1 ring-primary/15'
              : 'border-divider hover:border-primary/40'
          }`}
        >
          <p className="text-xs sm:text-sm font-bold text-black">Active Shops</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-primary tabular-nums">
            {activeCount} / {planMaxShops}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">
            {atCap
              ? 'Plan limit reached'
              : `${planMaxShops - activeCount} slot${planMaxShops - activeCount === 1 ? '' : 's'} remaining`}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusFilter((prev) => (prev === 'Archived' ? 'All' : 'Archived'))
            setCurrentPage(1)
          }}
          className={`text-left rounded-xl border bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 transition cursor-pointer ${
            statusFilter === 'Archived'
              ? 'border-primary/60 ring-1 ring-primary/15'
              : 'border-divider hover:border-primary/40'
          }`}
        >
          <p className="text-xs sm:text-sm font-bold text-black">Archived Shops</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-ink tabular-nums">
            {archivedCount}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">Inactive locations</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusFilter('Active')
            setSortBy('staff_desc')
            setCurrentPage(1)
          }}
          className="text-left rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 hover:border-primary/40 transition cursor-pointer"
        >
          <p className="text-xs sm:text-sm font-bold text-black">Assigned Staff</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-indigo-700 tabular-nums">
            {totalAssignedStaff}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">Active shop assignments</p>
        </button>

        <Link
          to="/subscriptions"
          className="text-left rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 hover:border-primary/40 transition block"
        >
          <p className="text-xs sm:text-sm font-bold text-black">Plan Tier</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-emerald-700 truncate">
            {currentPlan.name}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">Manage plan &amp; limits</p>
        </Link>
      </div>

      {/* Directory Container */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        {/* Single Filter Toolbar */}
        <div className="flex flex-col gap-2.5 xl:flex-row xl:items-center xl:justify-between border-b border-divider px-4 py-3">
          <div className="flex flex-wrap items-center gap-2 flex-1">
            <div className="relative w-full sm:w-60">
              <SearchIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted" />
              <input
                type="text"
                placeholder="Search shop, code, city, manager..."
                value={searchQuery}
                onChange={(e) => {
                  setSearchQuery(e.target.value)
                  setCurrentPage(1)
                }}
                className="h-8.5 w-full rounded-lg border border-divider bg-surface pl-8.5 pr-7 text-xs text-ink focus:border-primary focus:outline-none"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('')
                    setCurrentPage(1)
                  }}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink cursor-pointer"
                >
                  <XIcon className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <select
              aria-label="Filter shops by status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as BranchStatusFilter)
                setCurrentPage(1)
              }}
              className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink focus:border-primary focus:outline-none cursor-pointer"
            >
              <option value="All">All Statuses</option>
              <option value="Active">Active</option>
              <option value="Archived">Archived</option>
            </select>

            {cityOptions.length > 0 && (
              <select
                aria-label="Filter shops by city"
                value={cityFilter}
                onChange={(e) => {
                  setCityFilter(e.target.value)
                  setCurrentPage(1)
                }}
                className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink focus:border-primary focus:outline-none cursor-pointer"
              >
                <option value="all">All Cities</option>
                {cityOptions.map((city) => (
                  <option key={city} value={city}>
                    {city}
                  </option>
                ))}
              </select>
            )}

            <select
              aria-label="Sort shops"
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value as BranchSortBy)
                setCurrentPage(1)
              }}
              className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink focus:border-primary focus:outline-none cursor-pointer"
            >
              <option value="hq_first">Headquarters First</option>
              <option value="name_asc">Name (A–Z)</option>
              <option value="code_asc">Branch Code</option>
              <option value="staff_desc">Most Staff</option>
            </select>

            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex h-8.5 items-center gap-1 rounded-lg border border-divider bg-app/50 px-2.5 text-xs font-medium text-ink-muted hover:text-ink transition cursor-pointer"
              >
                <XIcon className="h-3 w-3" />
                <span>Clear</span>
              </button>
            )}
          </div>

          <div className="flex items-center justify-between xl:justify-end gap-2.5 shrink-0">
            <span className="text-xs text-ink-muted tabular-nums">
              {filtered.length} shop{filtered.length === 1 ? '' : 's'}
            </span>

            <div
              className="inline-flex rounded-lg border border-divider bg-app/60 p-0.5"
              role="group"
              aria-label="View mode"
            >
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                aria-pressed={viewMode === 'cards'}
                className={`inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold transition cursor-pointer ${
                  viewMode === 'cards'
                    ? 'bg-surface text-primary shadow-2xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                <GridSvg />
                <span>Cards</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                aria-pressed={viewMode === 'list'}
                className={`inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold transition cursor-pointer ${
                  viewMode === 'list'
                    ? 'bg-surface text-primary shadow-2xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                <ListSvg />
                <span>List</span>
              </button>
            </div>
          </div>
        </div>

        {/* Empty State */}
        {filtered.length === 0 ? (
          <div className="px-6 py-12 text-center space-y-2">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-app text-ink-muted">
              <StoreIcon className="h-5 w-5" />
            </div>
            <p className="font-heading text-sm font-bold text-ink">
              {branches.length === 0 ? 'No shops configured yet' : 'No matching shops'}
            </p>
            <p className="text-xs text-ink-muted">
              {branches.length === 0
                ? 'Add your first retail shop to organize inventory, staff, and sales.'
                : 'Try adjusting your search or filter criteria.'}
            </p>
            <div className="pt-1">
              {hasFilters ? (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex h-8.5 items-center rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-primary hover:bg-app transition cursor-pointer"
                >
                  Clear Filters
                </button>
              ) : (
                <Link
                  to="/branches/new"
                  className="inline-flex h-8.5 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-on-primary hover:bg-primary-hover transition"
                >
                  <PlusIcon className="h-3.5 w-3.5" />
                  <span>Add Shop</span>
                </Link>
              )}
            </div>
          </div>
        ) : viewMode === 'cards' ? (
          /* Compact 3-per-row Shop Cards */
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 p-4">
            {paginated.map((br) => (
              <div
                key={br.id}
                onClick={() => navigate(`/branches/${encodeURIComponent(br.id)}`)}
                className="relative rounded-xl border border-divider bg-surface p-3.5 hover:border-primary/40 hover:shadow-xs transition cursor-pointer flex flex-col justify-between gap-3"
              >
                {/* Top-Right Status Pill */}
                <span
                  className={`absolute top-3 right-3 inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${branchStatusPill(
                    br.status,
                  )}`}
                >
                  {br.status}
                </span>

                {/* Header */}
                <div className="flex items-start gap-2.5 pr-18 min-w-0">
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                    <StoreIcon className="h-4.5 w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <h3 className="font-heading text-sm font-bold text-ink truncate">{br.name}</h3>
                      {br.isHeadquarters && (
                        <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold text-primary shrink-0">
                          HQ
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-ink-muted truncate mt-0.5">
                      <span className="font-mono">{br.code}</span> · {br.city}
                    </p>
                  </div>
                </div>

                {/* Compact Summary Strip */}
                <div className="rounded-lg bg-app/55 px-3 py-2 flex items-center justify-between gap-2 text-xs">
                  <span className="text-ink font-medium truncate">{br.manager}</span>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="font-semibold text-ink tabular-nums">
                      {br.assignedStaffCount} staff
                    </span>
                    {br.blockers.length > 0 && (
                      <span
                        title={`${br.blockers.length} archive blocker(s)`}
                        className="inline-flex rounded-full border border-amber-200/80 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800"
                      >
                        {br.blockers.length} blocker{br.blockers.length === 1 ? '' : 's'}
                      </span>
                    )}
                  </div>
                </div>

                {/* Footer: Address + Actions */}
                <div className="flex items-center justify-between gap-2 pt-2 border-t border-divider/60">
                  <span className="text-xs text-ink-muted truncate">{br.address}</span>
                  {renderActions(br)}
                </div>
              </div>
            ))}
          </div>
        ) : (
          /* Clean Simplified List View */
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  <th className="py-2.5 px-4">Shop</th>
                  <th className="py-2.5 px-3">Location</th>
                  <th className="py-2.5 px-3">Manager</th>
                  <th className="py-2.5 px-3 text-center">Staff</th>
                  <th className="py-2.5 px-3 text-right">Status</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider/60">
                {paginated.map((br) => (
                  <tr
                    key={br.id}
                    onClick={() => navigate(`/branches/${encodeURIComponent(br.id)}`)}
                    className="hover:bg-app/40 transition-colors cursor-pointer"
                  >
                    <td className="py-3 px-4">
                      <div className="font-semibold text-ink flex items-center gap-1.5">
                        <span>{br.name}</span>
                        {br.isHeadquarters && (
                          <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold text-primary">
                            HQ
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5 mt-0.5">
                        <span className="font-mono text-[11px] text-ink-muted">{br.code}</span>
                        {br.blockers.length > 0 && (
                          <span className="rounded-full border border-amber-200/80 bg-amber-50 px-2 py-0.2 text-[10px] font-semibold text-amber-800">
                            {br.blockers.length} blocker{br.blockers.length === 1 ? '' : 's'}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-3">
                      <div className="text-ink font-medium">{br.city}</div>
                      <div className="text-[11px] text-ink-muted truncate max-w-xs">
                        {br.address}
                      </div>
                    </td>
                    <td className="py-3 px-3 font-medium text-ink whitespace-nowrap">
                      {br.manager}
                    </td>
                    <td className="py-3 px-3 text-center font-semibold text-ink tabular-nums">
                      {br.assignedStaffCount}
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${branchStatusPill(
                          br.status,
                        )}`}
                      >
                        {br.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">{renderActions(br)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {filtered.length > pageSize && (
          <TablePagination
            currentPage={safePage}
            totalItems={filtered.length}
            pageSize={pageSize}
            pageSizeOptions={[9, 18, 27]}
            onPageChange={setCurrentPage}
            onPageSizeChange={(size) => {
              setPageSize(size)
              setCurrentPage(1)
            }}
            itemLabel="shops"
          />
        )}
      </section>

      {/* Archive Confirmation Dialog */}
      {archiveTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="archive-shop-title"
          onClick={() => setArchiveTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-divider bg-surface shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <div className="flex items-center gap-2">
                <AlertTriangleIcon className="h-4.5 w-4.5 text-amber-700" />
                <h2 id="archive-shop-title" className="font-heading text-sm font-bold text-black">
                  Archive Shop
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setArchiveTarget(null)}
                aria-label="Close dialog"
                className="text-ink-muted hover:text-ink cursor-pointer"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs sm:text-sm text-ink-muted">
              {archiveTarget.blockers.length > 0 ? (
                <>
                  <p className="text-ink font-medium">
                    <strong>{archiveTarget.name}</strong> has {archiveTarget.blockers.length} active
                    blocker{archiveTarget.blockers.length === 1 ? '' : 's'} that must be resolved
                    before archiving:
                  </p>
                  <ul className="space-y-1.5">
                    {archiveTarget.blockers.map((blk) => (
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
                          onClick={() => setArchiveTarget(null)}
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
                  Archive <strong className="text-ink">{archiveTarget.name}</strong> (
                  <span className="font-mono">{archiveTarget.code}</span>)? All historical sales,
                  stock logs, and reports are preserved, and archiving frees one active shop slot on
                  your plan.
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-divider px-5 py-3 bg-app/30">
              <button
                type="button"
                onClick={() => setArchiveTarget(null)}
                className="inline-flex h-9 items-center rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={archiveTarget.blockers.length > 0}
                onClick={handleConfirmArchive}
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

export default BranchesPage
