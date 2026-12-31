import { useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { extractErrorMessage } from '../../../shared/api/httpClient'
import { useAllPages } from '../../../shared/hooks/useAllPages'
import { formatMoney, fromMinor } from '../../../shared/lib/money'
import { downloadCsvFile } from '../../../shared/lib/exportUtils'
import { Alert } from '../../../shared/ui/Alert'
import { TablePagination } from '../../../shared/ui/TablePagination'
import {
  AlertTriangleIcon,
  BoxesIcon,
  BuildingIcon,
  DownloadIcon,
  EyeIcon,
  PlusIcon,
  SearchIcon,
  TrashIcon,
  XIcon,
} from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { can } from '../../auth/lib/permissions'
import { deleteSupplier, listSuppliers, type LiveSupplier } from '../api/suppliersApi'

type PayableFilter = 'all' | 'payable' | 'settled'
type SupplierSortBy = 'payable_desc' | 'deliveries_desc' | 'name_asc' | 'recent'
type SupplierViewMode = 'cards' | 'list'

interface EnrichedSupplier extends LiveSupplier {
  /** Major units, converted from outstandingBalanceMinor. */
  outstandingBalance: number
  deliveriesCount: number
  paymentsCount: number
}

function GridSvg({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" aria-hidden="true" className={className}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M3.75 6A2.25 2.25 0 0 1 6 3.75h2.25A2.25 2.25 0 0 1 10.5 6v2.25a2.25 2.25 0 0 1-2.25 2.25H6a2.25 2.25 0 0 1-2.25-2.25V6ZM3.75 15.75A2.25 2.25 0 0 1 6 13.5h2.25a2.25 2.25 0 0 1 2.25 2.25V18a2.25 2.25 0 0 1-2.25 2.25H6A2.25 2.25 0 0 1 3.75 18v-2.25ZM13.5 6a2.25 2.25 0 0 1 2.25-2.25H18A2.25 2.25 0 0 1 20.25 6v2.25A2.25 2.25 0 0 1 18 10.5h-2.25a2.25 2.25 0 0 1-2.25-2.25V6ZM13.5 15.75a2.25 2.25 0 0 1 2.25-2.25H18a2.25 2.25 0 0 1 2.25 2.25V18A2.25 2.25 0 0 1 18 20.25h-2.25A2.25 2.25 0 0 1 13.5 18v-2.25Z" />
    </svg>
  )
}

function ListSvg({ className = 'h-4 w-4' }: { className?: string }) {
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

function getSupplierInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  if (parts.length === 0) return 'SP'
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase()
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase()
}

export function SuppliersPage() {
  const location = useLocation()
  const navigate = useNavigate()
  const navNotice = (location.state as { notice?: string } | null)?.notice || null

  const { session } = useAuth()
  const token = session?.token || ''
  const businessId = session?.activeBusiness.businessId || ''
  const {
    items: suppliers,
    loading,
    error: loadError,
    truncated,
    reload,
  } = useAllPages(
    token && businessId ? `${businessId}:suppliers` : null,
    (cursor, signal) => listSuppliers(token, businessId, { cursor, limit: 100, signal }),
    'Unable to load suppliers.',
  )
  const [deleting, setDeleting] = useState(false)
  const currency = session?.activeBusiness.currency || 'GHS'
  const role = session?.activeBusiness.role
  const canManage = can(role, 'stock.receive')
  // DELETE /suppliers/{id} is owner-only (suppliers.delete).
  const canDelete = role === 'business_owner'
  const canExport = can(role, 'export')

  const [viewMode, setViewMode] = useState<SupplierViewMode>('cards')
  const [payableFilter, setPayableFilter] = useState<PayableFilter>('all')
  const [termsFilter, setTermsFilter] = useState('all')
  const [sortBy, setSortBy] = useState<SupplierSortBy>('payable_desc')
  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(9)
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'danger'
    message: string
  } | null>(navNotice ? { variant: 'success', message: navNotice } : null)
  const [deleteTarget, setDeleteTarget] = useState<EnrichedSupplier | null>(null)

  useEffect(() => {
    if (!deleteTarget) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setDeleteTarget(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [deleteTarget])

  const enriched = useMemo<EnrichedSupplier[]>(
    () =>
      suppliers.map((sup) => ({
        ...sup,
        outstandingBalance: fromMinor(sup.outstandingBalanceMinor),
        deliveriesCount: sup.deliveryCount ?? 0,
        paymentsCount: sup.paymentCount ?? 0,
      })),
    [suppliers],
  )

  const paymentTermsOptions = useMemo(() => {
    const terms = new Set<string>(enriched.map((s) => s.paymentTerms).filter(Boolean))
    return [...terms].sort((a, b) => a.localeCompare(b))
  }, [enriched])

  const summary = useMemo(() => {
    let withPayable = 0
    let settled = 0
    let totalPayable = 0
    let totalDeliveries = 0

    for (const s of enriched) {
      if (s.outstandingBalance > 0) withPayable += 1
      else settled += 1
      totalPayable += s.outstandingBalance
      totalDeliveries += s.deliveriesCount
    }

    return {
      total: enriched.length,
      withPayable,
      settled,
      totalPayable,
      totalDeliveries,
    }
  }, [enriched])

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const matches = enriched.filter((s) => {
      if (payableFilter === 'payable' && s.outstandingBalance <= 0) return false
      if (payableFilter === 'settled' && s.outstandingBalance > 0) return false
      if (termsFilter !== 'all' && s.paymentTerms !== termsFilter) return false
      if (!q) return true
      return [s.name, s.contactName || '', s.phone || '', s.email || '', s.paymentTerms]
        .join(' ')
        .toLowerCase()
        .includes(q)
    })

    return [...matches].sort((a, b) => {
      if (sortBy === 'payable_desc') {
        if (b.outstandingBalance !== a.outstandingBalance) {
          return b.outstandingBalance - a.outstandingBalance
        }
        return a.name.localeCompare(b.name)
      }
      if (sortBy === 'deliveries_desc') {
        if (b.deliveriesCount !== a.deliveriesCount) return b.deliveriesCount - a.deliveriesCount
        return a.name.localeCompare(b.name)
      }
      if (sortBy === 'name_asc') {
        return a.name.localeCompare(b.name)
      }
      return Date.parse(b.createdAt) - Date.parse(a.createdAt)
    })
  }, [enriched, payableFilter, termsFilter, searchQuery, sortBy])

  const hasFilters =
    payableFilter !== 'all' || termsFilter !== 'all' || searchQuery.trim().length > 0

  const resetFilters = () => {
    setPayableFilter('all')
    setTermsFilter('all')
    setSearchQuery('')
    setCurrentPage(1)
  }

  const safePage = Math.min(currentPage, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paginated = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  const handleExportCsv = () => {
    if (filtered.length === 0) return
    downloadCsvFile(`suppliers_${new Date().toISOString().slice(0, 10)}.csv`, [
      [
        'Supplier',
        'Contact',
        'Phone',
        'Email',
        'Terms',
        'Deliveries',
        'Payments',
        `Payable (${currency})`,
      ],
      ...filtered.map((s) => [
        s.name,
        s.contactName || '',
        s.phone || '',
        s.email || '',
        s.paymentTerms,
        s.deliveriesCount,
        s.paymentsCount,
        s.outstandingBalance.toFixed(2),
      ]),
    ])
    setFeedback({
      variant: 'success',
      message: `Exported ${filtered.length} supplier${filtered.length === 1 ? '' : 's'} to CSV.`,
    })
  }

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await deleteSupplier(token, businessId, deleteTarget.id)
      setFeedback({ variant: 'success', message: `Deleted supplier "${deleteTarget.name}".` })
      reload()
    } catch (cause) {
      setFeedback({ variant: 'danger', message: extractErrorMessage(cause, 'Could not delete the supplier.') })
    } finally {
      setDeleting(false)
      setDeleteTarget(null)
    }
  }

  const renderActions = (s: EnrichedSupplier) => (
    <div className="inline-flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
      <Link
        to={`/suppliers/${s.id}`}
        title={`View ${s.name}`}
        aria-label={`View ${s.name}`}
        className="inline-flex h-7.5 w-7.5 items-center justify-center rounded-lg border border-sky-200/80 bg-sky-50 text-sky-700 hover:bg-sky-100 transition"
      >
        <EyeIcon className="h-3.5 w-3.5" />
      </Link>
      {canManage && (
        <>
          <Link
            to={`/inventory/receive?supplier=${encodeURIComponent(s.id)}`}
            title={`Receive stock from ${s.name}`}
            aria-label={`Receive stock from ${s.name}`}
            className="inline-flex h-7.5 w-7.5 items-center justify-center rounded-lg border border-emerald-200/80 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition"
          >
            <BoxesIcon className="h-3.5 w-3.5" />
          </Link>
          <Link
            to={`/suppliers/${s.id}/edit`}
            title={`Edit ${s.name}`}
            aria-label={`Edit ${s.name}`}
            className="inline-flex h-7.5 w-7.5 items-center justify-center rounded-lg border border-indigo-200/80 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 transition"
          >
            <PencilSvg className="h-3.5 w-3.5" />
          </Link>
          {canDelete && (
          <button
            type="button"
            onClick={() => setDeleteTarget(s)}
            title={`Delete ${s.name}`}
            aria-label={`Delete ${s.name}`}
            className="inline-flex h-7.5 w-7.5 items-center justify-center rounded-lg border border-rose-200/80 bg-rose-50 text-rose-700 hover:bg-rose-100 transition cursor-pointer"
          >
            <TrashIcon className="h-3.5 w-3.5" />
          </button>
          )}
        </>
      )}
    </div>
  )

  return (
    <div className="space-y-5 pb-10">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            Suppliers
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Manage vendors, stock deliveries, and outstanding payables
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canExport && (
            <button
              type="button"
              disabled={filtered.length === 0}
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3 text-xs sm:text-sm font-medium text-ink hover:bg-app disabled:opacity-45 disabled:pointer-events-none transition cursor-pointer whitespace-nowrap"
            >
              <DownloadIcon className="h-3.5 w-3.5 text-ink-muted" />
              <span>Export CSV</span>
            </button>
          )}
          {canManage && (
            <Link
              to="/suppliers/new"
              className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-primary px-3.5 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition whitespace-nowrap"
            >
              <PlusIcon className="h-4 w-4" />
              <span>Add Supplier</span>
            </Link>
          )}
        </div>
      </div>

      {feedback && (
        <Alert variant={feedback.variant} onDismiss={() => setFeedback(null)} className="text-sm">
          {feedback.message}
        </Alert>
      )}

      {loadError && (
        <Alert variant="danger" className="text-sm">
          <span>{loadError}</span>{' '}
          <button type="button" onClick={reload} className="font-semibold underline cursor-pointer">
            Retry
          </button>
        </Alert>
      )}

      {truncated && (
        <Alert variant="warning" className="text-sm">
          Showing the first {suppliers.length} suppliers.
        </Alert>
      )}

      {/* 4 Compact Uniform White Clickable KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => {
            setPayableFilter('all')
            setCurrentPage(1)
          }}
          className={`text-left rounded-xl border bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 transition cursor-pointer ${
            payableFilter === 'all'
              ? 'border-primary/60 ring-1 ring-primary/15'
              : 'border-divider hover:border-primary/40'
          }`}
        >
          <p className="text-xs sm:text-sm font-bold text-black">Total Suppliers</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-ink tabular-nums">
            {summary.total}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">Registered vendors</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setPayableFilter((prev) => (prev === 'payable' ? 'all' : 'payable'))
            setCurrentPage(1)
          }}
          className={`text-left rounded-xl border bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 transition cursor-pointer ${
            payableFilter === 'payable'
              ? 'border-primary/60 ring-1 ring-primary/15'
              : 'border-divider hover:border-primary/40'
          }`}
        >
          <p className="text-xs sm:text-sm font-bold text-black">With Payable</p>
          <p
            className={`mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight tabular-nums ${
              summary.withPayable > 0 ? 'text-amber-700' : 'text-emerald-700'
            }`}
          >
            {summary.withPayable}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">{summary.settled} settled</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setPayableFilter('all')
            setSortBy('deliveries_desc')
            setCurrentPage(1)
          }}
          className="text-left rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 hover:border-primary/40 transition cursor-pointer"
        >
          <p className="text-xs sm:text-sm font-bold text-black">Posted Deliveries</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-primary tabular-nums truncate">
            {summary.totalDeliveries}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">Across all suppliers</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setPayableFilter(summary.totalPayable > 0 ? 'payable' : 'settled')
            setSortBy('payable_desc')
            setCurrentPage(1)
          }}
          className="text-left rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 hover:border-primary/40 transition cursor-pointer"
        >
          <p className="text-xs sm:text-sm font-bold text-black">Accounts Payable</p>
          <p
            className={`mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight tabular-nums truncate ${
              summary.totalPayable > 0 ? 'text-amber-700' : 'text-emerald-700'
            }`}
          >
            {currency} {formatMoney(summary.totalPayable)}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">Outstanding balance</p>
        </button>
      </div>

      {/* Directory Container */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        {/* Filter Toolbar */}
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between border-b border-divider px-4 py-3">
          <div className="flex flex-wrap items-center gap-2 flex-1">
            <div className="relative w-full sm:w-64">
              <SearchIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted" />
              <input
                type="text"
                placeholder="Search supplier, contact, phone..."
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
              aria-label="Filter by balance status"
              value={payableFilter}
              onChange={(e) => {
                setPayableFilter(e.target.value as PayableFilter)
                setCurrentPage(1)
              }}
              className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink focus:border-primary focus:outline-none cursor-pointer"
            >
              <option value="all">All Balances</option>
              <option value="payable">With Payable</option>
              <option value="settled">Settled</option>
            </select>

            <select
              aria-label="Filter by payment terms"
              value={termsFilter}
              onChange={(e) => {
                setTermsFilter(e.target.value)
                setCurrentPage(1)
              }}
              className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink focus:border-primary focus:outline-none cursor-pointer"
            >
              <option value="all">All Terms</option>
              {paymentTermsOptions.map((term) => (
                <option key={term} value={term}>
                  {term}
                </option>
              ))}
            </select>

            <select
              aria-label="Sort suppliers"
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value as SupplierSortBy)
                setCurrentPage(1)
              }}
              className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink focus:border-primary focus:outline-none cursor-pointer"
            >
              <option value="payable_desc">Highest Payable</option>
              <option value="deliveries_desc">Most Deliveries</option>
              <option value="name_asc">Name (A–Z)</option>
              <option value="recent">Newest First</option>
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

          <div className="flex items-center justify-between lg:justify-end gap-2.5 shrink-0">
            <span className="text-xs text-ink-muted tabular-nums">
              {filtered.length} supplier{filtered.length === 1 ? '' : 's'}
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
                title="Card view"
                className={`inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold transition cursor-pointer ${
                  viewMode === 'cards'
                    ? 'bg-surface text-primary shadow-2xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                <GridSvg className="h-3.5 w-3.5" />
                <span>Cards</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                aria-pressed={viewMode === 'list'}
                title="List view"
                className={`inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold transition cursor-pointer ${
                  viewMode === 'list'
                    ? 'bg-surface text-primary shadow-2xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                <ListSvg className="h-3.5 w-3.5" />
                <span>List</span>
              </button>
            </div>
          </div>
        </div>

        {/* Empty State */}
        {filtered.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-app text-ink-muted">
              <BuildingIcon className="h-5 w-5" />
            </div>
            <p className="mt-3 font-heading text-sm font-bold text-ink">
              {loading ? 'Loading suppliers…' : suppliers.length === 0 ? 'No suppliers added yet' : 'No matching suppliers'}
            </p>
            <p className="mt-1 text-xs text-ink-muted">
              {suppliers.length === 0
                ? 'Add your first vendor to track stock deliveries and payables.'
                : 'Try adjusting your search or filter criteria.'}
            </p>
            <div className="mt-4 flex items-center justify-center gap-2">
              {hasFilters ? (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex h-8.5 items-center rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
                >
                  Clear Filters
                </button>
              ) : (
                canManage && (
                  <Link
                    to="/suppliers/new"
                    className="inline-flex h-8.5 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-on-primary hover:bg-primary-hover transition"
                  >
                    <PlusIcon className="h-3.5 w-3.5" />
                    <span>Add Supplier</span>
                  </Link>
                )
              )}
            </div>
          </div>
        ) : viewMode === 'cards' ? (
          /* Compact 3-per-row Cards */
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 p-4">
            {paginated.map((s) => {
              const hasPayable = s.outstandingBalance > 0
              return (
                <div
                  key={s.id}
                  onClick={() => navigate(`/suppliers/${s.id}`)}
                  className="relative rounded-xl border border-divider bg-surface p-3.5 hover:border-primary/40 hover:shadow-xs transition cursor-pointer flex flex-col justify-between gap-3"
                >
                  {/* Top-Right Status Pill */}
                  <span
                    className={`absolute top-3 right-3 inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-semibold ${
                      hasPayable
                        ? 'bg-amber-50 text-amber-800 border border-amber-200/80'
                        : 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                    }`}
                  >
                    {hasPayable ? 'Payable' : 'Settled'}
                  </span>

                  {/* Header */}
                  <div className="flex items-start gap-2.5 pr-16 min-w-0">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary font-heading text-xs font-bold">
                      {getSupplierInitials(s.name)}
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-heading text-sm font-bold text-ink truncate">{s.name}</h3>
                      <p className="text-[11px] text-ink-muted truncate mt-0.5">
                        {s.paymentTerms} · {s.deliveriesCount} deliver
                        {s.deliveriesCount === 1 ? 'y' : 'ies'}
                      </p>
                    </div>
                  </div>

                  {/* Compact Financial Summary */}
                  <div className="grid grid-cols-2 gap-2 rounded-lg bg-app/55 px-3 py-2">
                    <div className="min-w-0">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                        Payable
                      </p>
                      <p
                        className={`text-xs sm:text-sm font-bold tabular-nums truncate mt-0.5 ${
                          hasPayable ? 'text-amber-700' : 'text-emerald-700'
                        }`}
                      >
                        {hasPayable ? `${currency} ${formatMoney(s.outstandingBalance)}` : 'Settled'}
                      </p>
                    </div>
                    <div className="min-w-0 text-right">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
                        Payments
                      </p>
                      <p className="text-xs sm:text-sm font-bold text-ink tabular-nums truncate mt-0.5">
                        {s.paymentsCount}
                      </p>
                    </div>
                  </div>

                  {/* Footer: Primary Contact + Actions */}
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-divider/60">
                    <span className="text-xs text-ink-muted truncate">
                      {s.contactName || s.phone || 'No contact on file'}
                    </span>
                    {renderActions(s)}
                  </div>
                </div>
              )
            })}
          </div>
        ) : (
          /* Simplified List View */
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  <th className="px-4 py-2.5">Supplier</th>
                  <th className="px-3 py-2.5">Contact</th>
                  <th className="px-3 py-2.5 text-right">Payments</th>
                  <th className="px-3 py-2.5 text-right">Payable</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider/60">
                {paginated.map((s) => {
                  const hasPayable = s.outstandingBalance > 0
                  return (
                    <tr
                      key={s.id}
                      onClick={() => navigate(`/suppliers/${s.id}`)}
                      className="hover:bg-app/40 transition-colors cursor-pointer"
                    >
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary font-heading text-[11px] font-bold">
                            {getSupplierInitials(s.name)}
                          </div>
                          <div className="min-w-0">
                            <div className="font-semibold text-ink truncate">{s.name}</div>
                            <div className="text-[11px] text-ink-muted">
                              {s.paymentTerms} · {s.deliveriesCount} deliver
                              {s.deliveriesCount === 1 ? 'y' : 'ies'}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="px-3 py-3 text-ink-muted">
                        <div className="text-ink font-medium truncate">
                          {s.contactName || s.phone || '—'}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right font-semibold text-ink tabular-nums whitespace-nowrap">
                        {s.paymentsCount}
                      </td>
                      <td className="px-3 py-3 text-right whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                            hasPayable
                              ? 'bg-amber-50 text-amber-800 border border-amber-200/80'
                              : 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                          }`}
                        >
                          {hasPayable
                            ? `${currency} ${formatMoney(s.outstandingBalance)}`
                            : 'Settled'}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right whitespace-nowrap">{renderActions(s)}</td>
                    </tr>
                  )
                })}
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
            onPageSizeChange={(s) => {
              setPageSize(s)
              setCurrentPage(1)
            }}
            itemLabel="suppliers"
          />
        )}
      </section>

      {/* Delete Confirmation Dialog */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="delete-supplier-title"
          onClick={() => setDeleteTarget(null)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-divider bg-surface shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <div className="flex items-center gap-2">
                <AlertTriangleIcon className="h-4.5 w-4.5 text-rose-700" />
                <h2 id="delete-supplier-title" className="font-heading text-sm font-bold text-black">
                  Delete Supplier
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                aria-label="Close dialog"
                className="text-ink-muted hover:text-ink cursor-pointer"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-sm text-ink">
              {deleteTarget.deliveriesCount > 0 || deleteTarget.outstandingBalance > 0 ? (
                <Alert variant="warning" className="text-xs">
                  <strong>{deleteTarget.name}</strong> cannot be deleted yet because it has{' '}
                  {deleteTarget.deliveriesCount > 0
                    ? `${deleteTarget.deliveriesCount} posted deliver${
                        deleteTarget.deliveriesCount === 1 ? 'y' : 'ies'
                      }`
                    : ''}
                  {deleteTarget.deliveriesCount > 0 && deleteTarget.outstandingBalance > 0
                    ? ' and '
                    : ''}
                  {deleteTarget.outstandingBalance > 0
                    ? `an unpaid balance of ${currency} ${formatMoney(deleteTarget.outstandingBalance)}`
                    : ''}
                  .
                </Alert>
              ) : (
                <p className="text-xs sm:text-sm text-ink-muted">
                  Remove <strong className="text-ink">{deleteTarget.name}</strong> from your supplier
                  directory? This action cannot be undone.
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-divider px-5 py-3 bg-app/30">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="inline-flex h-9 items-center rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={
                  deleting ||
                  deleteTarget.deliveriesCount > 0 ||
                  deleteTarget.paymentsCount > 0 ||
                  deleteTarget.outstandingBalance > 0
                }
                onClick={() => void handleConfirmDelete()}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-45 disabled:pointer-events-none transition cursor-pointer"
              >
                <TrashIcon className="h-3.5 w-3.5" />
                <span>Delete Supplier</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default SuppliersPage
