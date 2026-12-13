import { useContext, useEffect, useMemo, useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { AuthContext } from '../../auth/context/authContextDef'
import { LiveTransfersView } from '../components/LiveTransfersView'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import type { StockTransfer, TransferStatus } from '../../../app/context/workspaceDataDef'
import { downloadCsvFile } from '../../../shared/lib/exportUtils'
import { Alert } from '../../../shared/ui/Alert'
import { TablePagination } from '../../../shared/ui/TablePagination'
import { ThumbnailImage } from '../../../shared/ui/ThumbnailImage'
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  CheckIcon,
  DownloadIcon,
  EyeIcon,
  PlusIcon,
  SearchIcon,
  StoreIcon,
  XIcon,
} from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { can } from '../../auth/lib/permissions'

type TransferFilter = 'all' | 'transit' | 'completed' | 'shortfall'
type TransferSortBy = 'recent' | 'qty_desc' | 'status'
type TransferViewMode = 'cards' | 'list'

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

function formatTimestamp(raw: string): string {
  const parsed = Date.parse(raw)
  if (!Number.isFinite(parsed)) return raw
  return new Date(parsed).toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

function statusPill(status: TransferStatus) {
  if (status === 'Received') return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
  if (status === 'Dispatched') return 'bg-indigo-50 text-indigo-800 border border-indigo-200/80'
  if (status === 'Shortfall') return 'bg-rose-50 text-rose-700 border border-rose-200/80'
  return 'bg-slate-100 text-slate-700 border border-slate-200'
}

const STATUS_ORDER: Record<TransferStatus, number> = {
  Shortfall: 0,
  Dispatched: 1,
  Draft: 2,
  Received: 3,
}

export function TransfersPage() {
  const auth = useContext(AuthContext)
  const token = auth?.session?.token
  const businessId = auth?.session?.activeBusiness?.businessId
  if (token && businessId && businessId !== 'unassigned') {
    return <LiveTransfersView />
  }
  return <LegacyTransfersPage />
}

function LegacyTransfersPage() {
  const { session } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const navNotice = (location.state as { notice?: string } | null)?.notice || null

  const canApprove = can(session?.activeBusiness.role, 'transfer.writeoff')
  const canExport = can(session?.activeBusiness.role, 'export')

  const {
    transfers = [],
    dispatchTransfer,
    receiveTransfer,
    resolveShortfall,
  } = useWorkspaceData()

  const [viewMode, setViewMode] = useState<TransferViewMode>('cards')
  const [activeFilter, setActiveFilter] = useState<TransferFilter>('all')
  const [shopFilter, setShopFilter] = useState('all')
  const [sortBy, setSortBy] = useState<TransferSortBy>('recent')
  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(9)
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'info' | 'warning'
    message: string
  } | null>(navNotice ? { variant: 'success', message: navNotice } : null)

  // Quick Receive dialog
  const [receivingTransfer, setReceivingTransfer] = useState<StockTransfer | null>(null)
  const [acceptedQty, setAcceptedQty] = useState('')
  const [receiveError, setReceiveError] = useState<string | null>(null)

  // Resolve Shortfall dialog
  const [resolving, setResolving] = useState<StockTransfer | null>(null)
  const [resolutionAction, setResolutionAction] = useState<'additional' | 'return' | 'writeoff'>('additional')
  const [resolutionQty, setResolutionQty] = useState('')
  const [resolutionReason, setResolutionReason] = useState('')
  const [resolutionError, setResolutionError] = useState<string | null>(null)

  const unresolved = (t: StockTransfer) =>
    t.dispatchedQty - (t.receivedQty ?? 0) - (t.returnedQty ?? 0) - (t.writtenOffQty ?? 0)

  useEffect(() => {
    if (!receivingTransfer && !resolving) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (resolving) setResolving(null)
        else setReceivingTransfer(null)
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [receivingTransfer, resolving])

  const shopNames = useMemo(() => {
    const names = new Set<string>((session?.activeBusiness.branches || []).map((b) => b.name))
    for (const t of transfers) {
      if (t.fromBranch) names.add(t.fromBranch)
      if (t.toBranch) names.add(t.toBranch)
    }
    return [...names].sort()
  }, [session?.activeBusiness.branches, transfers])

  const shopScoped = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return transfers.filter((t) => {
      if (shopFilter !== 'all' && t.fromBranch !== shopFilter && t.toBranch !== shopFilter) {
        return false
      }
      if (!q) return true
      return (
        t.id.toLowerCase().includes(q) ||
        t.productName.toLowerCase().includes(q) ||
        t.sku.toLowerCase().includes(q) ||
        t.fromBranch.toLowerCase().includes(q) ||
        t.toBranch.toLowerCase().includes(q) ||
        t.actor.toLowerCase().includes(q)
      )
    })
  }, [transfers, shopFilter, searchQuery])

  const counts = useMemo(
    () => ({
      all: shopScoped.length,
      transit: shopScoped.filter((t) => t.status === 'Draft' || t.status === 'Dispatched').length,
      completed: shopScoped.filter((t) => t.status === 'Received').length,
      shortfall: shopScoped.filter((t) => t.status === 'Shortfall').length,
    }),
    [shopScoped],
  )

  const visibleTransfers = useMemo(() => {
    const sliced =
      activeFilter === 'transit'
        ? shopScoped.filter((t) => t.status === 'Draft' || t.status === 'Dispatched')
        : activeFilter === 'completed'
          ? shopScoped.filter((t) => t.status === 'Received')
          : activeFilter === 'shortfall'
            ? shopScoped.filter((t) => t.status === 'Shortfall')
            : shopScoped

    if (sortBy === 'recent') return sliced
    return [...sliced].sort((a, b) => {
      if (sortBy === 'qty_desc') return b.dispatchedQty - a.dispatchedQty || a.productName.localeCompare(b.productName)
      return STATUS_ORDER[a.status] - STATUS_ORDER[b.status] || a.productName.localeCompare(b.productName)
    })
  }, [shopScoped, activeFilter, sortBy])

  const hasFilters =
    activeFilter !== 'all' ||
    shopFilter !== 'all' ||
    sortBy !== 'recent' ||
    searchQuery.trim() !== ''

  const resetFilters = () => {
    setActiveFilter('all')
    setShopFilter('all')
    setSortBy('recent')
    setSearchQuery('')
    setCurrentPage(1)
  }

  const totalPages = Math.max(1, Math.ceil(visibleTransfers.length / pageSize))
  const safePage = Math.min(currentPage, totalPages)
  const paginated = visibleTransfers.slice((safePage - 1) * pageSize, safePage * pageSize)

  const handleDispatch = (trf: StockTransfer) => {
    try {
      dispatchTransfer(trf.id)
      setFeedback({
        variant: 'info',
        message: `${trf.id} dispatched (${trf.dispatchedQty} units in transit to ${trf.toBranch}).`,
      })
    } catch (cause) {
      setFeedback({
        variant: 'warning',
        message: cause instanceof Error ? cause.message : 'Unable to dispatch transfer.',
      })
    }
  }

  const handleOpenReceive = (trf: StockTransfer) => {
    setReceivingTransfer(trf)
    setAcceptedQty(String(trf.dispatchedQty))
    setReceiveError(null)
  }

  const handleConfirmReceive = (e: React.FormEvent) => {
    e.preventDefault()
    if (!receivingTransfer) return
    const accepted = Number(acceptedQty)
    if (!Number.isSafeInteger(accepted) || accepted < 0 || accepted > receivingTransfer.dispatchedQty) {
      setReceiveError(`Enter a whole quantity between 0 and ${receivingTransfer.dispatchedQty}.`)
      return
    }
    try {
      const { isShortfall, shortfall } = receiveTransfer(receivingTransfer.id, accepted)
      setFeedback({
        variant: isShortfall ? 'info' : 'success',
        message: isShortfall
          ? `${receivingTransfer.id} received with shortfall of ${shortfall} unit(s).`
          : `${receivingTransfer.id} received in full.`,
      })
      setReceivingTransfer(null)
    } catch (cause) {
      setReceiveError(cause instanceof Error ? cause.message : 'Unable to receive transfer.')
    }
  }

  const handleResolveShortfall = (trf: StockTransfer) => {
    setResolving(trf)
    setResolutionAction(trf.productId ? 'additional' : 'writeoff')
    setResolutionQty(String(unresolved(trf)))
    setResolutionReason('')
    setResolutionError(null)
  }

  const confirmResolution = (event: React.FormEvent) => {
    event.preventDefault()
    if (!resolving) return
    try {
      resolveShortfall(resolving.id, resolutionAction, Number(resolutionQty), resolutionReason)
      setFeedback({
        variant: 'success',
        message: `${resolving.id}: recorded ${resolutionQty} units as ${
          resolutionAction === 'additional'
            ? 'an additional receipt'
            : resolutionAction === 'return'
              ? 'returned to source'
              : 'written off'
        }.`,
      })
      setResolving(null)
    } catch (cause) {
      setResolutionError(cause instanceof Error ? cause.message : 'Unable to resolve shortfall.')
    }
  }

  const handleExportCsv = () => {
    if (!canExport || visibleTransfers.length === 0) return
    downloadCsvFile('stock_transfers.csv', [
      ['Transfer ID', 'Product', 'SKU', 'From Shop', 'To Shop', 'Dispatched', 'Received', 'Returned', 'Written Off', 'Status', 'Handled By', 'Updated'],
      ...visibleTransfers.map((t) => [
        t.id,
        t.productName,
        t.sku,
        t.fromBranch,
        t.toBranch,
        t.dispatchedQty,
        t.receivedQty ?? '',
        t.returnedQty ?? 0,
        t.writtenOffQty ?? 0,
        t.status,
        t.actor,
        t.updatedAt,
      ]),
    ])
    setFeedback({
      variant: 'success',
      message: `Exported ${visibleTransfers.length} transfer${visibleTransfers.length === 1 ? '' : 's'} to CSV.`,
    })
  }

  const renderResolutionTag = (trf: StockTransfer) => {
    if (!trf.resolutions || trf.resolutions.length === 0) return null
    const parts: string[] = []
    if ((trf.returnedQty ?? 0) > 0) parts.push(`returned ${trf.returnedQty}`)
    if ((trf.writtenOffQty ?? 0) > 0) parts.push(`written off ${trf.writtenOffQty}`)
    const reasons = trf.resolutions.map((r) => r.reason).filter(Boolean).join(' · ')
    return (
      <p className="text-[11px] text-ink-muted truncate" title={reasons}>
        {parts.join(' · ')}
        {parts.length > 0 && reasons ? ' · ' : ''}
        {reasons}
      </p>
    )
  }

  const renderActions = (trf: StockTransfer) => {
    const viewHref = `/inventory/transfers/${encodeURIComponent(trf.id)}`
    return (
      <div className="inline-flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
        <Link
          to={viewHref}
          title={`View ${trf.id}`}
          aria-label={`View ${trf.id}`}
          className="inline-flex h-7.5 w-7.5 items-center justify-center rounded-lg border border-sky-200/80 bg-sky-50 text-sky-700 hover:bg-sky-100 transition"
        >
          <EyeIcon className="h-3.5 w-3.5" />
        </Link>
        {trf.status === 'Draft' && (
          <button
            type="button"
            onClick={() => handleDispatch(trf)}
            title={`Dispatch ${trf.id}`}
            aria-label={`Dispatch ${trf.id}`}
            className="inline-flex h-7.5 w-7.5 items-center justify-center rounded-lg border border-indigo-200/80 bg-indigo-50 text-indigo-700 hover:bg-indigo-100 transition cursor-pointer"
          >
            <ArrowRightIcon className="h-3.5 w-3.5" />
          </button>
        )}
        {trf.status === 'Dispatched' && (
          <button
            type="button"
            onClick={() => handleOpenReceive(trf)}
            title={`Receive ${trf.id}`}
            aria-label={`Receive ${trf.id}`}
            className="inline-flex h-7.5 w-7.5 items-center justify-center rounded-lg border border-emerald-200/80 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition cursor-pointer"
          >
            <CheckIcon className="h-3.5 w-3.5" />
          </button>
        )}
        {trf.status === 'Shortfall' && (trf.productId || canApprove) && (
          <button
            type="button"
            onClick={() => handleResolveShortfall(trf)}
            title={`Resolve shortfall on ${trf.id}`}
            aria-label={`Resolve shortfall on ${trf.id}`}
            className="inline-flex h-7.5 w-7.5 items-center justify-center rounded-lg border border-rose-200/80 bg-rose-50 text-rose-700 hover:bg-rose-100 transition cursor-pointer"
          >
            <AlertTriangleIcon className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-5 pb-10">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            Stock Transfers
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Move stock between shops, confirm receipts on arrival, and resolve any transit shortfalls
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canExport && (
            <button
              type="button"
              disabled={visibleTransfers.length === 0}
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3 text-xs sm:text-sm font-medium text-ink hover:bg-app disabled:opacity-45 transition cursor-pointer whitespace-nowrap"
            >
              <DownloadIcon className="h-3.5 w-3.5 text-ink-muted" />
              <span>Export CSV</span>
            </button>
          )}

          <Link
            to="/inventory/transfers/new"
            className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-primary px-3.5 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition whitespace-nowrap"
          >
            <PlusIcon className="h-4 w-4" />
            <span>New Transfer</span>
          </Link>
        </div>
      </div>

      {feedback && (
        <Alert variant={feedback.variant} onDismiss={() => setFeedback(null)} className="text-sm">
          {feedback.message}
        </Alert>
      )}

      {/* 4 Compact Uniform White Clickable KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => {
            setActiveFilter('all')
            setCurrentPage(1)
          }}
          className={`text-left rounded-xl border bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 transition cursor-pointer ${
            activeFilter === 'all'
              ? 'border-primary/60 ring-1 ring-primary/15'
              : 'border-divider hover:border-primary/40'
          }`}
        >
          <p className="text-xs sm:text-sm font-bold text-black">All Transfers</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-ink tabular-nums">
            {counts.all}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">Total inter-shop moves</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveFilter('transit')
            setCurrentPage(1)
          }}
          className={`text-left rounded-xl border bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 transition cursor-pointer ${
            activeFilter === 'transit'
              ? 'border-primary/60 ring-1 ring-primary/15'
              : 'border-divider hover:border-primary/40'
          }`}
        >
          <p className="text-xs sm:text-sm font-bold text-black">In Transit</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-indigo-700 tabular-nums">
            {counts.transit}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">Drafts &amp; dispatched</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveFilter('completed')
            setCurrentPage(1)
          }}
          className={`text-left rounded-xl border bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 transition cursor-pointer ${
            activeFilter === 'completed'
              ? 'border-primary/60 ring-1 ring-primary/15'
              : 'border-divider hover:border-primary/40'
          }`}
        >
          <p className="text-xs sm:text-sm font-bold text-black">Received</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-emerald-700 tabular-nums">
            {counts.completed}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">Settled transfers</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveFilter('shortfall')
            setCurrentPage(1)
          }}
          className={`text-left rounded-xl border bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 transition cursor-pointer ${
            activeFilter === 'shortfall'
              ? 'border-primary/60 ring-1 ring-primary/15'
              : 'border-divider hover:border-primary/40'
          }`}
        >
          <p className="text-xs sm:text-sm font-bold text-black">Shortfalls</p>
          <p
            className={`mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight tabular-nums ${
              counts.shortfall > 0 ? 'text-rose-700' : 'text-emerald-700'
            }`}
          >
            {counts.shortfall}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">
            {counts.shortfall > 0 ? 'Needs resolution' : 'No open discrepancies'}
          </p>
        </button>
      </div>

      {/* Main Transfers Card */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        {/* Clean Filter Toolbar */}
        <div className="border-b border-divider px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
              {shopNames.length > 0 && (
                <div className="relative flex items-center">
                  <StoreIcon className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-ink-muted" />
                  <select
                    aria-label="Filter transfers by shop"
                    value={shopFilter}
                    onChange={(e) => {
                      setShopFilter(e.target.value)
                      setCurrentPage(1)
                    }}
                    className="h-8.5 rounded-lg border border-divider bg-surface pl-8 pr-3 text-xs font-medium text-ink cursor-pointer"
                  >
                    <option value="all">All Shops</option>
                    {shopNames.map((name) => (
                      <option key={name} value={name}>
                        {name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <select
                aria-label="Sort transfers"
                value={sortBy}
                onChange={(e) => {
                  setSortBy(e.target.value as TransferSortBy)
                  setCurrentPage(1)
                }}
                className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
              >
                <option value="recent">Sort: Newest First</option>
                <option value="qty_desc">Sort: Quantity High–Low</option>
                <option value="status">Sort: Needs Action First</option>
              </select>

              <div className="relative flex-1 sm:max-w-xs min-w-[165px]">
                <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted" />
                <input
                  type="text"
                  placeholder="Search product, shop, ID..."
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
              aria-label="Transfers view mode"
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
        {paginated.length === 0 ? (
          <div className="px-4 py-12 text-center space-y-2">
            <p className="text-sm font-semibold text-ink">No stock transfers found</p>
            <p className="text-xs text-ink-muted">
              {hasFilters
                ? 'Try clearing your filters or switching to All Transfers.'
                : 'Create a transfer to move available stock from one shop to another.'}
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
              <Link
                to="/inventory/transfers/new"
                className="mt-1 inline-flex items-center gap-1.5 h-8.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-on-primary"
              >
                <PlusIcon className="h-3.5 w-3.5" />
                <span>New Transfer</span>
              </Link>
            )}
          </div>
        ) : viewMode === 'cards' ? (
          /* COMPACT 3-PER-ROW CARD VIEW */
          <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {paginated.map((trf) => {
              const viewHref = `/inventory/transfers/${encodeURIComponent(trf.id)}`
              return (
                <article
                  key={trf.id}
                  className="group flex flex-col justify-between gap-2.5 rounded-xl border border-divider bg-surface p-3 hover:border-primary/40 transition-colors"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <Link
                      to={viewHref}
                      className="h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-divider/70 bg-app"
                    >
                      <img
                        src={trf.image}
                        alt={trf.productName}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                      />
                    </Link>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          to={viewHref}
                          className="min-w-0 font-heading text-sm font-bold text-ink hover:text-primary hover:underline truncate"
                        >
                          {trf.productName}
                        </Link>
                        <span
                          className={`shrink-0 inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap ${statusPill(
                            trf.status,
                          )}`}
                        >
                          {trf.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-ink-muted truncate">
                        {trf.fromBranch} &rarr; {trf.toBranch}
                      </p>
                      <p className="font-heading text-sm font-extrabold text-primary tabular-nums pt-0.5">
                        {trf.receivedQty !== null
                          ? `${trf.receivedQty} / ${trf.dispatchedQty} received`
                          : `${trf.dispatchedQty} units`}
                      </p>
                      {renderResolutionTag(trf)}
                    </div>
                  </div>

                  {/* Card Footer */}
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-divider/60">
                    <span className="text-[11px] text-ink-muted truncate tabular-nums">
                      {formatTimestamp(trf.updatedAt)}
                    </span>
                    {renderActions(trf)}
                  </div>
                </article>
              )
            })}
          </div>
        ) : (
          /* SIMPLIFIED LIST VIEW */
          <>
            <div className="divide-y divide-divider md:hidden">
              {paginated.map((trf) => {
                const viewHref = `/inventory/transfers/${encodeURIComponent(trf.id)}`
                return (
                  <div key={trf.id} className="p-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <Link to={viewHref} className="flex items-center gap-2.5 min-w-0">
                        <ThumbnailImage src={trf.image} alt={trf.productName} className="h-9 w-9 shrink-0" />
                        <div className="min-w-0">
                          <div className="font-semibold text-ink text-sm truncate">{trf.productName}</div>
                          <div className="text-xs text-ink-muted truncate">
                            {trf.fromBranch} &rarr; {trf.toBranch}
                          </div>
                        </div>
                      </Link>
                      <span
                        className={`shrink-0 inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${statusPill(
                          trf.status,
                        )}`}
                      >
                        {trf.status}
                      </span>
                    </div>
                    {renderResolutionTag(trf)}
                    <div className="flex items-center justify-between pt-2 border-t border-divider/50 text-xs">
                      <span className="font-bold text-ink tabular-nums">
                        {trf.receivedQty !== null
                          ? `${trf.receivedQty} / ${trf.dispatchedQty}`
                          : `${trf.dispatchedQty} units`}
                      </span>
                      {renderActions(trf)}
                    </div>
                  </div>
                )
              })}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full min-w-[620px] text-left text-sm">
                <thead>
                  <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    <th className="py-2.5 px-4">Item</th>
                    <th className="py-2.5 px-3">Route</th>
                    <th className="py-2.5 px-3 text-right">Qty</th>
                    <th className="py-2.5 px-3 text-center">Status</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider/60">
                  {paginated.map((trf) => {
                    const viewHref = `/inventory/transfers/${encodeURIComponent(trf.id)}`
                    return (
                      <tr
                        key={trf.id}
                        onClick={() => navigate(viewHref)}
                        className="hover:bg-app/40 transition-colors cursor-pointer"
                      >
                        <td className="py-3 px-4">
                          <div className="flex items-center gap-3">
                            <ThumbnailImage src={trf.image} alt={trf.productName} className="h-9 w-9 shrink-0" />
                            <div className="min-w-0">
                              <div className="font-semibold text-ink text-sm truncate max-w-[220px]">
                                {trf.productName}
                              </div>
                              {renderResolutionTag(trf)}
                            </div>
                          </div>
                        </td>
                        <td className="py-3 px-3 text-xs sm:text-sm text-ink whitespace-nowrap">
                          {trf.fromBranch} <span className="text-ink-muted">&rarr;</span> {trf.toBranch}
                        </td>
                        <td className="py-3 px-3 text-right font-bold text-ink tabular-nums whitespace-nowrap">
                          {trf.receivedQty !== null
                            ? `${trf.receivedQty} / ${trf.dispatchedQty}`
                            : trf.dispatchedQty}
                        </td>
                        <td className="py-3 px-3 text-center whitespace-nowrap">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusPill(
                              trf.status,
                            )}`}
                          >
                            {trf.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {renderActions(trf)}
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        <TablePagination
          currentPage={safePage}
          totalItems={visibleTransfers.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={(s) => {
            setPageSize(s)
            setCurrentPage(1)
          }}
          itemLabel="transfers"
          pageSizeOptions={[9, 18, 27]}
        />
      </section>

      {/* Resolve Shortfall Dialog */}
      {resolving && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="resolve-title"
          onClick={() => setResolving(null)}
        >
          <form
            onSubmit={confirmResolution}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-xl border border-divider bg-surface shadow-2xl max-h-[90vh] flex flex-col"
          >
            <div className="flex items-center justify-between gap-3 border-b border-divider bg-gray-200/80 px-5 py-3.5">
              <h2 id="resolve-title" className="font-heading text-sm font-bold text-ink">
                Resolve {resolving.id}
              </h2>
              <button
                type="button"
                onClick={() => setResolving(null)}
                aria-label="Close dialog"
                className="flex h-7 w-7 items-center justify-center rounded-lg bg-surface border border-divider text-ink-muted hover:text-ink cursor-pointer"
              >
                <XIcon className="h-3.5 w-3.5" />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto">
              <p className="text-xs sm:text-sm text-ink">
                <strong>{resolving.productName}</strong>: {unresolved(resolving)} unit(s) unresolved.
              </p>
              {!resolving.productId && (
                <Alert variant="info" className="text-xs">
                  Historical sample without a stock-ledger link.{' '}
                  <Link to="/inventory/transfers/new" className="underline font-semibold">
                    Create a new transfer
                  </Link>{' '}
                  to demonstrate additional receipts and returns.
                </Alert>
              )}
              {resolutionError && <Alert variant="danger" className="text-xs">{resolutionError}</Alert>}

              <div>
                <label htmlFor="res-action" className="block text-xs font-semibold text-ink mb-1.5">
                  Resolution
                </label>
                <select
                  id="res-action"
                  value={resolutionAction}
                  onChange={(e) => setResolutionAction(e.target.value as typeof resolutionAction)}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
                >
                  <option value="additional" disabled={!resolving.productId}>
                    Additional receipt at destination
                  </option>
                  {canApprove && (
                    <option value="return" disabled={!resolving.productId}>
                      Return missing units to source
                    </option>
                  )}
                  {canApprove && <option value="writeoff">Write off missing units</option>}
                </select>
                <p className="mt-1 text-[11px] text-ink-muted">
                  {resolutionAction === 'additional'
                    ? 'Confirm units that have now arrived. Only destination stock increases.'
                    : resolutionAction === 'return'
                      ? 'Confirm missing units physically returned to source.'
                      : 'Records a transit loss for units already deducted at dispatch.'}
                </p>
              </div>

              <div>
                <label htmlFor="res-qty" className="block text-xs font-semibold text-ink mb-1.5">
                  Quantity
                </label>
                <input
                  id="res-qty"
                  type="number"
                  min="1"
                  step="1"
                  max={unresolved(resolving)}
                  required
                  value={resolutionQty}
                  onChange={(e) => setResolutionQty(e.target.value)}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm font-bold text-ink tabular-nums focus:border-primary focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="res-reason" className="block text-xs font-semibold text-ink mb-1.5">
                  Reason / evidence
                </label>
                <textarea
                  id="res-reason"
                  rows={2}
                  required
                  value={resolutionReason}
                  onChange={(e) => setResolutionReason(e.target.value)}
                  placeholder="Describe what happened to the missing units..."
                  className="w-full rounded-lg border border-divider bg-surface px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none resize-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-divider bg-app/40 px-5 py-3">
              <button
                type="button"
                onClick={() => setResolving(null)}
                className="h-9 rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-9 rounded-lg bg-rose-600 px-3.5 text-xs font-semibold text-white hover:bg-rose-700 transition cursor-pointer"
              >
                Record Resolution
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Receive Transfer Dialog */}
      {receivingTransfer && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
          role="dialog"
          aria-modal="true"
          aria-labelledby="receive-transfer-title"
          onClick={() => setReceivingTransfer(null)}
        >
          <form
            onSubmit={handleConfirmReceive}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm overflow-hidden rounded-xl border border-divider bg-surface shadow-2xl"
          >
            <div className="flex items-center justify-between gap-3 border-b border-divider bg-gray-200/80 px-5 py-3.5">
              <h2 id="receive-transfer-title" className="font-heading text-sm font-bold text-ink">
                Receive {receivingTransfer.id}
              </h2>
              <button
                type="button"
                onClick={() => setReceivingTransfer(null)}
                aria-label="Close dialog"
                className="flex h-7 w-7 items-center justify-center rounded-lg bg-surface border border-divider text-ink-muted hover:text-ink cursor-pointer"
              >
                <XIcon className="h-3.5 w-3.5" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <p className="text-sm font-semibold text-ink">{receivingTransfer.productName}</p>
                <p className="text-xs text-ink-muted">
                  {receivingTransfer.fromBranch} &rarr; {receivingTransfer.toBranch}
                </p>
              </div>
              {receiveError && <Alert variant="danger" className="text-xs">{receiveError}</Alert>}
              <div>
                <label htmlFor="accept-qty" className="block text-xs font-semibold text-ink mb-1.5">
                  Accepted Qty (Dispatched: {receivingTransfer.dispatchedQty})
                </label>
                <input
                  id="accept-qty"
                  type="number"
                  min="0"
                  max={receivingTransfer.dispatchedQty}
                  step="1"
                  required
                  value={acceptedQty}
                  onChange={(e) => {
                    setAcceptedQty(e.target.value)
                    setReceiveError(null)
                  }}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm font-bold text-ink tabular-nums focus:border-primary focus:outline-none"
                />
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 border-t border-divider bg-app/40 px-5 py-3">
              <button
                type="button"
                onClick={() => setReceivingTransfer(null)}
                className="h-9 rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="h-9 rounded-lg bg-emerald-600 px-4 text-xs font-semibold text-white hover:bg-emerald-700 transition cursor-pointer"
              >
                Confirm Receipt
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}

export default TransfersPage
