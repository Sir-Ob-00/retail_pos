import { useContext, useMemo, useState, type FormEvent } from 'react'
import { Link, useSearchParams } from 'react-router'
import { AuthContext } from '../../auth/context/authContextDef'
import { LiveStockDocumentsView } from '../components/LiveStockDocumentsView'
import { Alert } from '../../../shared/ui/Alert'
import { TablePagination } from '../../../shared/ui/TablePagination'
import { ThumbnailImage } from '../../../shared/ui/ThumbnailImage'
import {
  CheckCircleIcon,
  EyeIcon,
  PlusIcon,
  SearchIcon,
  StoreIcon,
  XIcon,
} from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { StockDocumentDetail } from '../components/StockDocumentDetail'
import { useInventory } from '../context/useInventory'
import type { StockDocumentKind, StockDocumentStatus } from '../types'

type DocViewMode = 'cards' | 'list'
type DocStatusFilter = 'all' | 'pending' | StockDocumentStatus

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

function docStatusPill(status: StockDocumentStatus) {
  if (status === 'Posted') return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
  if (status === 'Approved') return 'bg-indigo-50 text-indigo-800 border border-indigo-200/80'
  if (status === 'In Review') return 'bg-amber-50 text-amber-800 border border-amber-200/80'
  if (status === 'Cancelled') return 'bg-rose-50 text-rose-700 border border-rose-200/80'
  return 'bg-slate-100 text-slate-700 border border-slate-200'
}

function shortDate(at: string, timezone?: string) {
  const parsed = Date.parse(at)
  if (!Number.isFinite(parsed)) return at
  return new Date(parsed).toLocaleString('en-GB', {
    timeZone: timezone,
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function StockDocumentsPage({ kind }: { kind: StockDocumentKind }) {
  const auth = useContext(AuthContext)
  const token = auth?.session?.token
  const businessId = auth?.session?.activeBusiness?.businessId
  if (token && businessId && businessId !== 'unassigned') {
    return <LiveStockDocumentsView />
  }
  return <LegacyStockDocumentsPage kind={kind} />
}

function LegacyStockDocumentsPage({ kind }: { kind: StockDocumentKind }) {
  const { session } = useAuth()
  const [query] = useSearchParams()
  return (
    <StockDocumentsWorkspace
      key={`${session?.user?.id}-${session?.activeBusiness.businessId}-${kind}-${query.get('entry')}-${query.get('branchId')}`}
      kind={kind}
    />
  )
}

function StockDocumentsWorkspace({ kind }: { kind: StockDocumentKind }) {
  const [query] = useSearchParams()
  const { session } = useAuth()
  const { balances, documents, createDocument, canEdit } = useInventory()
  const branches = session?.activeBusiness.branches ?? []
  const timezone = session?.activeBusiness.timezone

  const linked = documents.find((d) => d.id === query.get('entry') && d.kind === kind)
  const defaultCreateBranchId =
    linked?.branchId ||
    branches.find((b) => b.id === query.get('branchId'))?.id ||
    session?.activeBranch?.id ||
    branches[0]?.id ||
    ''

  const [branchFilter, setBranchFilter] = useState<string>(
    linked?.branchId || query.get('branchId') || 'all',
  )
  const [createBranchId, setCreateBranchId] = useState<string>(defaultCreateBranchId)
  const [statusFilter, setStatusFilter] = useState<DocStatusFilter>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [productSearch, setProductSearch] = useState('')
  const [viewMode, setViewMode] = useState<DocViewMode>('cards')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(9)

  const [creating, setCreating] = useState(false)
  const [selectedProducts, setSelectedProducts] = useState<string[]>([])
  const [reference, setReference] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(linked?.id || null)
  const [error, setError] = useState('')

  const isOpening = kind === 'opening'
  const pageTitle = isOpening ? 'Opening Stock' : 'Count Sheets'
  const pageSubtitle = isOpening
    ? 'Set initial stock quantities for products without history, then approve and post'
    : 'Formal printable count sheets with variance review and manager approval before updating stock'

  const eligibleForCreate = useMemo(() => {
    return balances.filter(
      (b) =>
        b.branchId === createBranchId &&
        (isOpening ? !b.initialized && b.onHand === 0 : b.initialized),
    )
  }, [balances, createBranchId, isOpening])

  const filteredEligible = useMemo(() => {
    const q = productSearch.trim().toLowerCase()
    if (!q) return eligibleForCreate
    return eligibleForCreate.filter(
      (b) => b.productName.toLowerCase().includes(q) || b.sku.toLowerCase().includes(q),
    )
  }, [eligibleForCreate, productSearch])

  const scopedDocs = useMemo(() => {
    return documents.filter(
      (d) => d.kind === kind && (branchFilter === 'all' || d.branchId === branchFilter),
    )
  }, [documents, kind, branchFilter])

  const kpis = useMemo(() => {
    const drafts = scopedDocs.filter((d) => d.status === 'Draft').length
    const pending = scopedDocs.filter((d) => d.status === 'In Review' || d.status === 'Approved').length
    const posted = scopedDocs.filter((d) => d.status === 'Posted').length
    const eligibleTotal = balances.filter(
      (b) =>
        (branchFilter === 'all' || b.branchId === branchFilter) &&
        (isOpening ? !b.initialized && b.onHand === 0 : b.initialized),
    ).length
    return { total: scopedDocs.length, drafts, pending, posted, eligibleTotal }
  }, [scopedDocs, balances, branchFilter, isOpening])

  const visibleDocs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return scopedDocs.filter((d) => {
      if (statusFilter === 'pending') {
        if (d.status !== 'In Review' && d.status !== 'Approved') return false
      } else if (statusFilter !== 'all' && d.status !== statusFilter) {
        return false
      }
      if (!q) return true
      return (
        d.id.toLowerCase().includes(q) ||
        d.reference.toLowerCase().includes(q) ||
        d.branchName.toLowerCase().includes(q) ||
        d.createdBy.toLowerCase().includes(q) ||
        d.lines.some((l) => l.productName.toLowerCase().includes(q) || l.sku.toLowerCase().includes(q))
      )
    })
  }, [scopedDocs, statusFilter, searchQuery])

  const selectedDoc = documents.find((d) => d.id === selectedId && d.kind === kind)

  const hasFilters = branchFilter !== 'all' || statusFilter !== 'all' || searchQuery.trim() !== ''
  const resetFilters = () => {
    setBranchFilter('all')
    setStatusFilter('all')
    setSearchQuery('')
    setCurrentPage(1)
  }

  const totalPages = Math.max(1, Math.ceil(visibleDocs.length / pageSize))
  const safePage = Math.min(currentPage, totalPages)
  const paginatedDocs = visibleDocs.slice((safePage - 1) * pageSize, safePage * pageSize)

  const handleOpenCreate = () => {
    setCreating((prev) => {
      const next = !prev
      if (next) {
        setSelectedId(null)
        if (branchFilter !== 'all') setCreateBranchId(branchFilter)
      }
      return next
    })
    setSelectedProducts([])
    setProductSearch('')
    setError('')
  }

  const handleCreate = (event: FormEvent) => {
    event.preventDefault()
    setError('')
    try {
      const id = createDocument(kind, createBranchId, reference, selectedProducts)
      setSelectedId(id)
      setCreating(false)
      setReference('')
      setSelectedProducts([])
      setProductSearch('')
      setStatusFilter('all')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not create a stock entry.')
    }
  }

  return (
    <div className="space-y-5 pb-10">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            {pageTitle}
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">{pageSubtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            to="/inventory"
            className="inline-flex h-9 items-center rounded-lg border border-divider bg-surface px-3 text-xs sm:text-sm font-medium text-ink hover:border-primary/40 hover:text-primary transition whitespace-nowrap"
          >
            Stock Counts
          </Link>
          <button
            type="button"
            disabled={!canEdit || branches.length === 0}
            onClick={handleOpenCreate}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer whitespace-nowrap"
          >
            <PlusIcon className="h-4 w-4" />
            <span>
              {creating
                ? 'Close Builder'
                : isOpening
                  ? 'New opening-stock entry'
                  : 'Start stock count'}
            </span>
          </button>
        </div>
      </div>

      {!canEdit && (
        <Alert variant="info" className="text-xs sm:text-sm">
          Your current role can view {pageTitle.toLowerCase()}. A stockkeeper, manager, or owner can
          create new entries.
        </Alert>
      )}

      {error && (
        <Alert variant="danger" onDismiss={() => setError('')} className="text-sm">
          {error}
        </Alert>
      )}

      {/* 4 Compact Uniform White Clickable KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => {
            setStatusFilter('all')
            setCurrentPage(1)
          }}
          className={`text-left rounded-xl border bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 transition cursor-pointer ${
            statusFilter === 'all'
              ? 'border-primary/60 ring-1 ring-primary/15'
              : 'border-divider hover:border-primary/40'
          }`}
        >
          <p className="text-xs sm:text-sm font-bold text-black">
            {isOpening ? 'All Entries' : 'All Count Sheets'}
          </p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-ink tabular-nums">
            {kpis.total}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted tabular-nums">
            {kpis.eligibleTotal} eligible item{kpis.eligibleTotal === 1 ? '' : 's'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusFilter('Draft')
            setCurrentPage(1)
          }}
          className={`text-left rounded-xl border bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 transition cursor-pointer ${
            statusFilter === 'Draft'
              ? 'border-primary/60 ring-1 ring-primary/15'
              : 'border-divider hover:border-primary/40'
          }`}
        >
          <p className="text-xs sm:text-sm font-bold text-black">Drafts</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-indigo-700 tabular-nums">
            {kpis.drafts}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">Open for counting</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusFilter('pending')
            setCurrentPage(1)
          }}
          className={`text-left rounded-xl border bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 transition cursor-pointer ${
            statusFilter === 'pending'
              ? 'border-primary/60 ring-1 ring-primary/15'
              : 'border-divider hover:border-primary/40'
          }`}
        >
          <p className="text-xs sm:text-sm font-bold text-black">Awaiting Approval</p>
          <p
            className={`mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight tabular-nums ${
              kpis.pending > 0 ? 'text-amber-700' : 'text-emerald-700'
            }`}
          >
            {kpis.pending}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">In Review &amp; Approved</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusFilter('Posted')
            setCurrentPage(1)
          }}
          className={`text-left rounded-xl border bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 transition cursor-pointer ${
            statusFilter === 'Posted'
              ? 'border-primary/60 ring-1 ring-primary/15'
              : 'border-divider hover:border-primary/40'
          }`}
        >
          <p className="text-xs sm:text-sm font-bold text-black">Posted</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-emerald-700 tabular-nums">
            {kpis.posted}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">Applied to live stock</p>
        </button>
      </div>

      {/* Create New Count Sheet / Opening Stock Builder */}
      {creating && (
        <form
          onSubmit={handleCreate}
          className="overflow-hidden rounded-xl border border-primary/30 bg-surface shadow-2xs"
        >
          <div className="flex items-center justify-between gap-2 bg-gray-200/80 px-5 py-3.5 border-b border-divider">
            <div>
              <h2 className="text-sm font-bold text-ink">
                {isOpening ? 'Prepare Opening Stock Entry' : 'Prepare New Count Sheet'}
              </h2>
              <p className="text-xs text-ink-muted">
                {isOpening
                  ? 'Pick a shop and select new products with zero stock history'
                  : 'Pick a shop and select the products you want to count'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setCreating(false)}
              aria-label="Close builder"
              className="flex h-7.5 w-7.5 items-center justify-center rounded-lg border border-divider bg-surface text-ink-muted hover:text-ink cursor-pointer"
            >
              <XIcon className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="p-5 space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label htmlFor="create-doc-branch" className="block text-xs font-semibold text-ink mb-1.5">
                  Shop
                </label>
                <select
                  id="create-doc-branch"
                  value={createBranchId}
                  required
                  onChange={(e) => {
                    setCreateBranchId(e.target.value)
                    setSelectedProducts([])
                    setError('')
                  }}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
                >
                  {branches.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="create-doc-ref" className="block text-xs font-semibold text-ink mb-1.5">
                  {isOpening ? 'Opening-stock reference' : 'Count sheet reference'}
                </label>
                <input
                  id="create-doc-ref"
                  type="text"
                  required
                  maxLength={120}
                  placeholder={
                    isOpening
                      ? 'e.g. Initial stock — December setup'
                      : 'e.g. Weekly shelf count — Friday'
                  }
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm text-ink focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
                />
              </div>
            </div>

            {eligibleForCreate.length === 0 ? (
              <Alert variant="info" className="text-xs sm:text-sm">
                {isOpening
                  ? 'All products in this shop already have stock history. Use a Count Sheet to reconcile them.'
                  : 'No stocked products are available in this shop yet. Receive goods first to start counting.'}
                <Link
                  to={isOpening ? '/inventory/counts' : '/inventory/receive'}
                  className="mt-1.5 block font-bold underline"
                >
                  {isOpening ? 'Go to Count Sheets' : 'Receive Goods'}
                </Link>
              </Alert>
            ) : (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-ink">
                    Products ({selectedProducts.length} of {eligibleForCreate.length} selected)
                  </span>
                  <div className="flex items-center gap-2">
                    <div className="relative w-48">
                      <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted" />
                      <input
                        type="text"
                        placeholder="Filter products..."
                        value={productSearch}
                        onChange={(e) => setProductSearch(e.target.value)}
                        className="h-8 w-full rounded-lg border border-divider bg-surface pl-8 pr-2.5 text-xs text-ink focus:border-primary focus:outline-none"
                      />
                    </div>
                    <button
                      type="button"
                      className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                      onClick={() =>
                        setSelectedProducts(
                          selectedProducts.length === eligibleForCreate.length
                            ? []
                            : eligibleForCreate.map((b) => b.id),
                        )
                      }
                    >
                      {selectedProducts.length === eligibleForCreate.length
                        ? 'Clear all'
                        : 'Select all'}
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 max-h-64 overflow-y-auto rounded-lg border border-divider p-2.5 bg-app/25">
                  {filteredEligible.map((b) => {
                    const checked = selectedProducts.includes(b.id)
                    return (
                      <label
                        key={b.id}
                        className={`flex items-center gap-2.5 rounded-lg border p-2.5 cursor-pointer transition ${
                          checked
                            ? 'border-primary/50 bg-selected/45'
                            : 'border-divider/70 bg-surface hover:bg-app/50'
                        }`}
                      >
                        <input
                          type="checkbox"
                          className="accent-primary h-4 w-4 shrink-0"
                          checked={checked}
                          onChange={(e) =>
                            setSelectedProducts((prev) =>
                              e.target.checked ? [...prev, b.id] : prev.filter((id) => id !== b.id),
                            )
                          }
                        />
                        <ThumbnailImage
                          src={b.image}
                          alt={b.productName}
                          className="h-8 w-8 shrink-0 rounded-md"
                        />
                        <div className="min-w-0">
                          <span className="block text-xs font-semibold text-ink truncate">
                            {b.productName}
                          </span>
                          <span className="block text-[11px] text-ink-muted tabular-nums truncate">
                            {b.onHand} {b.unit || 'Each'} in app
                          </span>
                        </div>
                      </label>
                    )
                  })}
                </div>
              </div>
            )}

            <div className="flex items-center justify-end gap-2 pt-2 border-t border-divider/60">
              <button
                type="button"
                onClick={() => setCreating(false)}
                className="h-9 rounded-lg border border-divider bg-surface px-4 text-xs sm:text-sm font-semibold text-ink hover:bg-app transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={selectedProducts.length === 0}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
              >
                <CheckCircleIcon className="h-4 w-4" />
                <span>Create draft &amp; enter quantities</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* Active Opened Sheet (shown at top for zero scrolling friction) */}
      {selectedDoc && (
        <StockDocumentDetail
          key={selectedDoc.id}
          document={selectedDoc}
          onClose={() => setSelectedId(null)}
        />
      )}

      {/* History List / Cards Container */}
      <section aria-label="Stock entry history" className="rounded-xl border border-divider bg-surface overflow-hidden">
        {/* Clean Toolbar */}
        <div className="border-b border-divider px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
              {branches.length > 0 && (
                <div className="relative flex items-center">
                  <StoreIcon className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-ink-muted" />
                  <select
                    id="stock-entry-branch"
                    aria-label="Filter sheets by shop"
                    value={branchFilter}
                    onChange={(e) => {
                      setBranchFilter(e.target.value)
                      setCurrentPage(1)
                    }}
                    className="h-8.5 rounded-lg border border-divider bg-surface pl-8 pr-3 text-xs font-medium text-ink cursor-pointer"
                  >
                    <option value="all">All Shops</option>
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <select
                id="stock-entry-status"
                aria-label="Filter sheets by status"
                value={statusFilter}
                onChange={(e) => {
                  setStatusFilter(e.target.value as DocStatusFilter)
                  setCurrentPage(1)
                }}
                className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
              >
                <option value="all">All Statuses</option>
                <option value="Draft">Draft</option>
                <option value="pending">Awaiting Approval</option>
                <option value="In Review">In Review</option>
                <option value="Approved">Approved</option>
                <option value="Posted">Posted</option>
                <option value="Cancelled">Cancelled</option>
              </select>

              <div className="relative flex-1 sm:max-w-xs min-w-[165px]">
                <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted" />
                <input
                  type="text"
                  placeholder="Search reference, shop, ID..."
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value)
                    setCurrentPage(1)
                  }}
                  className="h-8.5 w-full rounded-lg border border-divider bg-surface pl-8 pr-7 text-xs text-ink placeholder:text-ink-muted/70 focus:border-primary focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('')
                      setCurrentPage(1)
                    }}
                    aria-label="Clear search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 flex h-5 w-5 items-center justify-center rounded text-ink-muted hover:text-ink cursor-pointer"
                  >
                    <XIcon className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              {hasFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="h-8.5 rounded-lg px-2 text-xs font-semibold text-primary hover:bg-selected/40 transition cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>

            {/* Card / List Switcher */}
            <div
              role="group"
              aria-label="Sheets view mode"
              className="inline-flex items-center rounded-lg border border-divider bg-app/50 p-0.5 h-8.5 shrink-0"
            >
              <button
                type="button"
                onClick={() => setViewMode('cards')}
                title="Card view"
                aria-label="Card view"
                aria-pressed={viewMode === 'cards'}
                className={`flex h-7 w-7 items-center justify-center rounded-md transition cursor-pointer ${
                  viewMode === 'cards'
                    ? 'bg-primary text-on-primary shadow-2xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                <GridSvg className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('list')}
                title="List view"
                aria-label="List view"
                aria-pressed={viewMode === 'list'}
                className={`flex h-7 w-7 items-center justify-center rounded-md transition cursor-pointer ${
                  viewMode === 'list'
                    ? 'bg-primary text-on-primary shadow-2xs'
                    : 'text-ink-muted hover:text-ink'
                }`}
              >
                <ListSvg className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Empty State */}
        {paginatedDocs.length === 0 ? (
          <div className="px-4 py-12 text-center space-y-2">
            <p className="text-sm font-semibold text-ink">
              No {isOpening ? 'opening-stock entries' : 'count sheets'} found
            </p>
            <p className="text-xs text-ink-muted">
              {hasFilters
                ? 'Try clearing your shop, status, or search filter.'
                : isOpening
                  ? 'Create an opening-stock entry to initialize new products.'
                  : 'Start a count sheet to run a formal shelf count with approval tracking.'}
            </p>
            {hasFilters ? (
              <button
                type="button"
                onClick={resetFilters}
                className="mt-1 inline-flex items-center h-8 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-primary hover:bg-app cursor-pointer"
              >
                Reset Filters
              </button>
            ) : (
              canEdit &&
              branches.length > 0 && (
                <button
                  type="button"
                  onClick={handleOpenCreate}
                  className="mt-1 inline-flex items-center gap-1.5 h-8.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-on-primary cursor-pointer"
                >
                  <PlusIcon className="h-3.5 w-3.5" />
                  <span>{isOpening ? 'New opening-stock entry' : 'Start stock count'}</span>
                </button>
              )
            )}
          </div>
        ) : viewMode === 'cards' ? (
          /* COMPACT 3-PER-ROW CARD VIEW */
          <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {paginatedDocs.map((entry) => {
              const countedCount = entry.lines.filter((l) => l.counted !== null).length
              const isSelected = entry.id === selectedId
              return (
                <article
                  key={entry.id}
                  onClick={() => {
                    setSelectedId(entry.id)
                    setCreating(false)
                    setError('')
                  }}
                  className={`flex flex-col justify-between gap-2.5 rounded-xl border bg-surface p-3.5 transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-primary ring-1 ring-primary/20'
                      : 'border-divider hover:border-primary/40'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-heading text-sm font-bold text-ink truncate">
                        {entry.reference}
                      </p>
                      <span
                        className={`shrink-0 inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap ${docStatusPill(
                          entry.status,
                        )}`}
                      >
                        {entry.status}
                      </span>
                    </div>
                    <p className="text-[11px] text-ink-muted truncate">
                      {entry.branchName} &middot; {countedCount}/{entry.lines.length} products
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-divider/60">
                    <span className="font-mono text-[11px] text-ink-muted truncate">
                      {entry.id} &middot; {shortDate(entry.createdAt, timezone)}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation()
                        setSelectedId(entry.id)
                        setCreating(false)
                        setError('')
                      }}
                      title={`Open ${entry.id}`}
                      aria-label={`Open ${entry.id}`}
                      className="inline-flex h-7.5 w-7.5 items-center justify-center rounded-lg border border-sky-200/80 bg-sky-50 text-sky-700 hover:bg-sky-100 transition cursor-pointer shrink-0"
                    >
                      <EyeIcon className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </article>
              )
            })}
          </div>
        ) : (
          /* SIMPLIFIED LIST VIEW */
          <div className="overflow-x-auto">
            <table className="w-full min-w-[580px] text-left text-sm">
              <thead>
                <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  <th className="py-2.5 px-4">Sheet</th>
                  <th className="py-2.5 px-3">Shop</th>
                  <th className="py-2.5 px-3 text-right">Progress</th>
                  <th className="py-2.5 px-3 text-center">Status</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider/60">
                {paginatedDocs.map((entry) => {
                  const countedCount = entry.lines.filter((l) => l.counted !== null).length
                  return (
                    <tr
                      key={entry.id}
                      onClick={() => {
                        setSelectedId(entry.id)
                        setCreating(false)
                        setError('')
                      }}
                      className="hover:bg-app/40 transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-4">
                        <div className="font-semibold text-ink text-sm truncate max-w-[240px]">
                          {entry.reference}
                        </div>
                        <div className="font-mono text-[11px] text-ink-muted">{entry.id}</div>
                      </td>
                      <td className="py-3 px-3 text-sm text-ink whitespace-nowrap">
                        {entry.branchName}
                      </td>
                      <td className="py-3 px-3 text-right font-semibold text-ink tabular-nums whitespace-nowrap">
                        {countedCount} / {entry.lines.length}
                      </td>
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${docStatusPill(
                            entry.status,
                          )}`}
                        >
                          {entry.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation()
                            setSelectedId(entry.id)
                            setCreating(false)
                            setError('')
                          }}
                          title={`Open ${entry.id}`}
                          aria-label={`Open ${entry.id}`}
                          className="inline-flex h-7.5 w-7.5 items-center justify-center rounded-lg border border-sky-200/80 bg-sky-50 text-sky-700 hover:bg-sky-100 transition cursor-pointer"
                        >
                          <EyeIcon className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        <TablePagination
          currentPage={safePage}
          totalItems={visibleDocs.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={(s) => {
            setPageSize(s)
            setCurrentPage(1)
          }}
          itemLabel={isOpening ? 'entries' : 'sheets'}
          pageSizeOptions={[9, 18, 27]}
        />
      </section>
    </div>
  )
}
