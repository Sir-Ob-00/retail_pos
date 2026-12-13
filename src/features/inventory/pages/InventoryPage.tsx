import { useContext, useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { AuthContext } from '../../auth/context/authContextDef'
import { LiveInventoryView } from '../components/LiveInventoryView'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import type { StockBalanceRow } from '../../../app/context/workspaceDataDef'
import { downloadCsvFile } from '../../../shared/lib/exportUtils'
import { Alert } from '../../../shared/ui/Alert'
import { TablePagination } from '../../../shared/ui/TablePagination'
import { ThumbnailImage } from '../../../shared/ui/ThumbnailImage'
import {
  CheckCircleIcon,
  CheckIcon,
  DownloadIcon,
  EyeIcon,
  PlusIcon,
  SearchIcon,
  SlidersIcon,
  StoreIcon,
  XIcon,
} from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { can } from '../../auth/lib/permissions'
import { canonicalBranchId } from '../../branches/lib/archive'

type CountFilter = 'all' | 'counted' | 'differences' | 'alerts'
type CountSortBy = 'lowest' | 'highest' | 'difference' | 'name'
type InventoryViewMode = 'cards' | 'list'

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

function parseCountInput(raw: string | undefined): number | null {
  if (raw === undefined) return null
  const trimmed = raw.trim()
  if (!trimmed || !/^\d+$/.test(trimmed)) return null
  return Number.parseInt(trimmed, 10)
}

function signed(n: number): string {
  return n > 0 ? `+${n}` : String(n)
}

function rowPill(row: StockBalanceRow, counted: number | null) {
  if (counted !== null) {
    const diff = counted - row.onHand
    if (diff === 0) {
      return {
        label: 'Matched',
        cls: 'bg-emerald-50 text-emerald-800 border border-emerald-200/80',
      }
    }
    if (diff > 0) {
      return {
        label: `+${diff} Surplus`,
        cls: 'bg-sky-50 text-sky-800 border border-sky-200/80',
      }
    }
    return {
      label: `${diff} Missing`,
      cls: 'bg-rose-50 text-rose-700 border border-rose-200/80',
    }
  }

  if (row.onHand < 0) {
    return {
      label: 'Negative',
      cls: 'bg-rose-100 text-rose-800 border border-rose-200',
    }
  }
  if (row.onHand === 0) {
    return {
      label: 'Out of Stock',
      cls: 'bg-rose-50 text-rose-700 border border-rose-200/80',
    }
  }
  if (row.onHand <= row.reorder) {
    return {
      label: 'Low Stock',
      cls: 'bg-amber-50 text-amber-800 border border-amber-200/80',
    }
  }
  return {
    label: 'In Stock',
    cls: 'bg-emerald-50 text-emerald-800 border border-emerald-200/80',
  }
}

export function InventoryPage() {
  const auth = useContext(AuthContext)
  const token = auth?.session?.token
  const businessId = auth?.session?.activeBusiness?.businessId
  if (token && businessId && businessId !== 'unassigned') {
    return <LiveInventoryView />
  }
  return <LegacyInventoryPage />
}

function LegacyInventoryPage() {
  const location = useLocation()
  const navNotice = (location.state as { notice?: string } | null)?.notice || null

  const { session } = useAuth()
  const {
    catalogue = [],
    balances = [],
    reconcileStockCount,
  } = useWorkspaceData()

  const branches = session?.activeBusiness.branches || []
  const role = session?.activeBusiness.role
  const canExport = can(role, 'export')
  const canReceive = can(role, 'stock.receive')
  const canPrepare = can(role, 'stock.prepare')
  const canApprove = can(role, 'stock.approve')

  const [viewMode, setViewMode] = useState<InventoryViewMode>('cards')
  const [branchFilter, setBranchFilter] = useState('all')
  const [activeFilter, setActiveFilter] = useState<CountFilter>('all')
  const [sortBy, setSortBy] = useState<CountSortBy>('lowest')
  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(9)
  const [countedInputs, setCountedInputs] = useState<Record<string, string>>({})
  const [countNote, setCountNote] = useState('')
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'info' | 'warning'
    message: string
  } | null>(navNotice ? { variant: 'success', message: navNotice } : null)

  // Exclude untracked/service & retired products when catalogue is present
  const productMap = useMemo(() => new Map(catalogue.map((p) => [p.id, p])), [catalogue])

  const trackedBalances = useMemo(() => {
    if (productMap.size === 0) return balances
    return balances.filter((b) => {
      if (!b.productId) return true
      const product = productMap.get(b.productId)
      if (!product) return true
      return product.trackStock && product.status === 'Active'
    })
  }, [balances, productMap])

  const canonicalSelectedBranch = branchFilter === 'all' ? 'all' : canonicalBranchId(branchFilter)

  const branchScopedBalances = useMemo(() => {
    return trackedBalances.filter(
      (b) => canonicalSelectedBranch === 'all' || canonicalBranchId(b.branchId) === canonicalSelectedBranch,
    )
  }, [trackedBalances, canonicalSelectedBranch])

  const countStats = useMemo(() => {
    let counted = 0
    let matched = 0
    let withVariance = 0
    let netDelta = 0
    const entries: { balanceId: string; counted: number; delta: number }[] = []

    for (const row of branchScopedBalances) {
      const val = parseCountInput(countedInputs[row.id])
      if (val === null) continue
      counted += 1
      const delta = val - row.onHand
      if (delta === 0) {
        matched += 1
      } else {
        withVariance += 1
        netDelta += delta
      }
      entries.push({ balanceId: row.id, counted: val, delta })
    }

    return { counted, matched, withVariance, netDelta, entries }
  }, [branchScopedBalances, countedInputs])

  const kpis = useMemo(() => {
    const totalUnits = branchScopedBalances.reduce((s, b) => s + Math.max(0, b.onHand), 0)
    const outCount = branchScopedBalances.filter((b) => b.onHand <= 0).length
    const lowOnlyCount = branchScopedBalances.filter((b) => b.onHand > 0 && b.onHand <= b.reorder).length
    return {
      totalUnits,
      itemCount: branchScopedBalances.length,
      outCount,
      lowOnlyCount,
      alertCount: outCount + lowOnlyCount,
    }
  }, [branchScopedBalances])

  const visibleRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const filtered = branchScopedBalances.filter((row) => {
      if (q) {
        const hit =
          row.productName.toLowerCase().includes(q) ||
          row.sku.toLowerCase().includes(q) ||
          row.branchName.toLowerCase().includes(q)
        if (!hit) return false
      }
      const val = parseCountInput(countedInputs[row.id])
      if (activeFilter === 'counted') return val !== null
      if (activeFilter === 'differences') return val !== null && val !== row.onHand
      if (activeFilter === 'alerts') return row.onHand <= row.reorder
      return true
    })

    return [...filtered].sort((a, b) => {
      if (sortBy === 'highest') return b.onHand - a.onHand || a.productName.localeCompare(b.productName)
      if (sortBy === 'name') return a.productName.localeCompare(b.productName) || a.branchName.localeCompare(b.branchName)
      if (sortBy === 'difference') {
        const valA = parseCountInput(countedInputs[a.id])
        const valB = parseCountInput(countedInputs[b.id])
        const diffA = valA === null ? -1 : Math.abs(valA - a.onHand)
        const diffB = valB === null ? -1 : Math.abs(valB - b.onHand)
        return diffB - diffA || a.productName.localeCompare(b.productName)
      }
      return a.onHand - b.onHand || a.productName.localeCompare(b.productName)
    })
  }, [branchScopedBalances, searchQuery, activeFilter, sortBy, countedInputs])

  const hasFilters =
    activeFilter !== 'all' ||
    branchFilter !== 'all' ||
    searchQuery.trim() !== '' ||
    sortBy !== 'lowest'

  const resetFilters = () => {
    setActiveFilter('all')
    setBranchFilter('all')
    setSearchQuery('')
    setSortBy('lowest')
    setCurrentPage(1)
  }

  const clearCounts = () => {
    setCountedInputs({})
    setCountNote('')
    if (activeFilter === 'counted' || activeFilter === 'differences') {
      setActiveFilter('all')
    }
  }

  const handleSetCount = (balanceId: string, raw: string) => {
    setCountedInputs((prev) => {
      if (raw === '') {
        const next = { ...prev }
        delete next[balanceId]
        return next
      }
      return { ...prev, [balanceId]: raw }
    })
  }

  const handleMatchItem = (row: StockBalanceRow) => {
    handleSetCount(row.id, String(Math.max(0, row.onHand)))
  }

  const handleApplyCount = () => {
    if (!reconcileStockCount || countStats.entries.length === 0) return
    try {
      const result = reconcileStockCount({
        entries: countStats.entries.map(({ balanceId, counted }) => ({ balanceId, counted })),
        note: countNote.trim() || 'Physical shop stock count',
      })
      setCountedInputs({})
      setCountNote('')
      if (activeFilter === 'counted' || activeFilter === 'differences') {
        setActiveFilter('all')
      }
      if (result.adjustedItems === 0) {
        setFeedback({
          variant: 'success',
          message: `Verified ${result.countedItems} item${result.countedItems === 1 ? '' : 's'} — all shop counts matched the app.`,
        })
      } else if (result.pendingApproval) {
        setFeedback({
          variant: 'info',
          message: `Submitted ${result.adjustedItems} count difference${result.adjustedItems === 1 ? '' : 's'} (${result.ref}) for manager approval.`,
        })
      } else {
        setFeedback({
          variant: 'success',
          message: `Posted stock count ${result.ref}: ${result.adjustedItems} updated, ${result.matchedItems} matched.`,
        })
      }
    } catch (cause) {
      setFeedback({
        variant: 'warning',
        message: cause instanceof Error ? cause.message : 'Unable to save stock count.',
      })
    }
  }

  const handleExportCsv = () => {
    if (!canExport || visibleRows.length === 0) return
    downloadCsvFile(`stock_count_${branchFilter}.csv`, [
      ['Product', 'SKU', 'Shop', 'Unit', 'In App', 'In Shop (Counted)', 'Difference', 'Status'],
      ...visibleRows.map((row) => {
        const counted = parseCountInput(countedInputs[row.id])
        const diff = counted === null ? '' : counted - row.onHand
        const pill = rowPill(row, counted)
        return [
          row.productName,
          row.sku,
          row.branchName,
          row.unit || 'Each',
          row.onHand,
          counted === null ? '' : counted,
          diff,
          pill.label,
        ]
      }),
    ])
    setFeedback({
      variant: 'success',
      message: `Exported ${visibleRows.length} stock count rows to CSV.`,
    })
  }

  const totalPages = Math.max(1, Math.ceil(visibleRows.length / pageSize))
  const safePage = Math.min(currentPage, totalPages)
  const start = (safePage - 1) * pageSize
  const paginatedRows = visibleRows.slice(start, start + pageSize)

  const renderRowActions = (row: StockBalanceRow) => {
    const viewHref = `/inventory/balances/${encodeURIComponent(row.id)}`
    return (
      <div className="inline-flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
        <Link
          to={viewHref}
          title={`View ${row.productName} stock details`}
          aria-label={`View ${row.productName} stock details`}
          className="inline-flex h-7.5 w-7.5 items-center justify-center rounded-lg border border-sky-200/80 bg-sky-50 text-sky-700 hover:bg-sky-100 transition"
        >
          <EyeIcon className="h-3.5 w-3.5" />
        </Link>
        {canReceive && (
          <Link
            to={`/inventory/receive?item=${encodeURIComponent(row.id)}`}
            title={`Receive stock for ${row.productName}`}
            aria-label={`Receive stock for ${row.productName}`}
            className="inline-flex h-7.5 w-7.5 items-center justify-center rounded-lg border border-emerald-200/80 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition"
          >
            <PlusIcon className="h-3.5 w-3.5" />
          </Link>
        )}
        {canPrepare && (
          <Link
            to={`/inventory/adjust?item=${encodeURIComponent(row.id)}`}
            title={`Adjust stock for ${row.productName}`}
            aria-label={`Adjust stock for ${row.productName}`}
            className="inline-flex h-7.5 w-7.5 items-center justify-center rounded-lg border border-amber-200/80 bg-amber-50 text-amber-800 hover:bg-amber-100 transition"
          >
            <SlidersIcon className="h-3.5 w-3.5" />
          </Link>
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
            Stock Counts
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Count physical stock in your shops and compare it against what is recorded in the app
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {canExport && (
            <button
              type="button"
              disabled={visibleRows.length === 0}
              onClick={handleExportCsv}
              className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3 text-xs sm:text-sm font-medium text-ink hover:bg-app disabled:opacity-45 transition cursor-pointer whitespace-nowrap"
            >
              <DownloadIcon className="h-3.5 w-3.5 text-ink-muted" />
              <span>Export Sheet</span>
            </button>
          )}

          {canReceive && (
            <Link
              to="/inventory/receive"
              className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-primary px-3.5 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition whitespace-nowrap"
            >
              <PlusIcon className="h-4 w-4" />
              <span>Receive Goods</span>
            </Link>
          )}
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
          <p className="text-xs sm:text-sm font-bold text-black">In App</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-ink tabular-nums">
            {kpis.totalUnits} units
          </p>
          <p className="mt-1 text-[11px] text-ink-muted tabular-nums">
            {kpis.itemCount} shop item{kpis.itemCount === 1 ? '' : 's'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveFilter('counted')
            setCurrentPage(1)
          }}
          className={`text-left rounded-xl border bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 transition cursor-pointer ${
            activeFilter === 'counted'
              ? 'border-primary/60 ring-1 ring-primary/15'
              : 'border-divider hover:border-primary/40'
          }`}
        >
          <p className="text-xs sm:text-sm font-bold text-black">Counted</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-primary tabular-nums">
            {countStats.counted} / {kpis.itemCount}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted tabular-nums">
            {countStats.matched} matched in shop
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveFilter('differences')
            setSortBy('difference')
            setCurrentPage(1)
          }}
          className={`text-left rounded-xl border bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 transition cursor-pointer ${
            activeFilter === 'differences'
              ? 'border-primary/60 ring-1 ring-primary/15'
              : 'border-divider hover:border-primary/40'
          }`}
        >
          <p className="text-xs sm:text-sm font-bold text-black">Differences</p>
          <p
            className={`mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight tabular-nums ${
              countStats.withVariance > 0 ? 'text-rose-700' : 'text-emerald-700'
            }`}
          >
            {countStats.withVariance}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted tabular-nums">
            {countStats.withVariance > 0
              ? `Net ${signed(countStats.netDelta)} units`
              : 'No differences entered'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveFilter('alerts')
            setSortBy('lowest')
            setCurrentPage(1)
          }}
          className={`text-left rounded-xl border bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 transition cursor-pointer ${
            activeFilter === 'alerts'
              ? 'border-primary/60 ring-1 ring-primary/15'
              : 'border-divider hover:border-primary/40'
          }`}
        >
          <p className="text-xs sm:text-sm font-bold text-black">Low &amp; Out of Stock</p>
          <p
            className={`mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight tabular-nums ${
              kpis.alertCount > 0 ? 'text-amber-700' : 'text-emerald-700'
            }`}
          >
            {kpis.alertCount}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted tabular-nums">
            {kpis.outCount} out · {kpis.lowOnlyCount} low
          </p>
        </button>
      </div>

      {/* Live Reconciliation Bar (appears as soon as you enter any shop count) */}
      {countStats.counted > 0 && (
        <div className="rounded-xl border border-primary/30 bg-selected/45 p-3.5 sm:px-4 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-0.5 text-xs sm:text-sm">
            <p className="font-bold text-ink tabular-nums">
              {countStats.counted} item{countStats.counted === 1 ? '' : 's'} counted ·{' '}
              <span className="text-emerald-700">{countStats.matched} matched</span>
              {countStats.withVariance > 0 && (
                <>
                  {' '}
                  ·{' '}
                  <span className="text-rose-700">
                    {countStats.withVariance} difference{countStats.withVariance === 1 ? '' : 's'} (Net{' '}
                    {signed(countStats.netDelta)})
                  </span>
                </>
              )}
            </p>
            <p className="text-[11px] text-ink-muted">
              {countStats.withVariance > 0
                ? canApprove
                  ? 'Add a brief note and click Update App Stock to sync app quantities with your shop count.'
                  : 'Add a brief note and submit count differences for manager approval.'
                : 'Every counted item matches what is recorded in the app.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {countStats.withVariance > 0 && canPrepare && (
              <input
                type="text"
                aria-label="Count variance note"
                placeholder="Reason for difference (e.g. Damaged unit)..."
                value={countNote}
                onChange={(e) => setCountNote(e.target.value)}
                className="h-9 w-full sm:w-64 rounded-lg border border-divider bg-surface px-3 text-xs text-ink placeholder:text-ink-muted/70 focus:border-primary focus:outline-none"
              />
            )}
            <button
              type="button"
              onClick={clearCounts}
              className="h-9 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
            >
              Clear Counts
            </button>
            {canPrepare && (
              <button
                type="button"
                onClick={handleApplyCount}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer whitespace-nowrap"
              >
                <CheckCircleIcon className="h-4 w-4" />
                <span>
                  {countStats.withVariance === 0
                    ? 'Finish Count'
                    : canApprove
                      ? 'Update App Stock'
                      : 'Submit for Approval'}
                </span>
              </button>
            )}
          </div>
        </div>
      )}

      {/* Main Count Card */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        {/* Clean Filter Toolbar */}
        <div className="border-b border-divider px-4 py-3">
          <div className="flex flex-wrap items-center justify-between gap-2.5">
            <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
              {branches.length > 0 && (
                <div className="relative flex items-center">
                  <StoreIcon className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-ink-muted" />
                  <select
                    aria-label="Filter stock counts by shop"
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
                aria-label="Sort stock counts"
                value={sortBy}
                onChange={(e) => {
                  setSortBy(e.target.value as CountSortBy)
                  setCurrentPage(1)
                }}
                className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
              >
                <option value="lowest">Sort: Lowest Stock</option>
                <option value="highest">Sort: Highest Stock</option>
                <option value="difference">Sort: Biggest Difference</option>
                <option value="name">Sort: Name A–Z</option>
              </select>

              <div className="relative flex-1 sm:max-w-xs min-w-[165px]">
                <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted" />
                <input
                  type="text"
                  placeholder="Search product, shop..."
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
              aria-label="Stock count view mode"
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
        {paginatedRows.length === 0 ? (
          <div className="px-4 py-12 text-center space-y-2">
            <p className="text-sm font-semibold text-ink">No stock items match this view</p>
            <p className="text-xs text-ink-muted">
              {activeFilter === 'counted'
                ? 'Enter a shop count on any product card to see counted items here.'
                : activeFilter === 'differences'
                  ? 'No differences found between app stock and your entered shop counts.'
                  : 'Try clearing your filters or searching another product or shop.'}
            </p>
            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="mt-1 inline-flex items-center h-8 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-primary hover:bg-app cursor-pointer"
              >
                Show All Items
              </button>
            )}
          </div>
        ) : viewMode === 'cards' ? (
          /* COMPACT 3-PER-ROW STOCK COUNT CARDS */
          <div className="p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {paginatedRows.map((row) => {
              const countedVal = parseCountInput(countedInputs[row.id])
              const pill = rowPill(row, countedVal)
              const unitLabel = row.unit || 'Each'
              const viewHref = `/inventory/balances/${encodeURIComponent(row.id)}`
              const isMatched = countedVal !== null && countedVal === row.onHand
              return (
                <article
                  key={row.id}
                  className={`group flex flex-col justify-between gap-3 rounded-xl border bg-surface p-3 transition-colors ${
                    countedVal !== null
                      ? countedVal === row.onHand
                        ? 'border-emerald-300/90'
                        : 'border-amber-300'
                      : 'border-divider hover:border-primary/40'
                  }`}
                >
                  {/* Top: Photo + Name + Status/Difference Top-Right + Shop */}
                  <div className="flex items-start gap-3 min-w-0">
                    <Link
                      to={viewHref}
                      className="h-13 w-13 shrink-0 overflow-hidden rounded-lg border border-divider/70 bg-app"
                    >
                      <img
                        src={row.image}
                        alt={row.productName}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-200 group-hover:scale-105"
                      />
                    </Link>

                    <div className="min-w-0 flex-1 space-y-0.5">
                      <div className="flex items-start justify-between gap-2">
                        <Link
                          to={viewHref}
                          className="min-w-0 font-heading text-sm font-bold text-ink hover:text-primary hover:underline truncate"
                        >
                          {row.productName}
                        </Link>
                        <span
                          className={`shrink-0 inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold whitespace-nowrap ${pill.cls}`}
                        >
                          {pill.label}
                        </span>
                      </div>
                      <p className="text-[11px] text-ink-muted truncate">{row.branchName}</p>
                    </div>
                  </div>

                  {/* Side-by-side App Stock vs Physical Shop Count */}
                  <div className="grid grid-cols-2 gap-2 rounded-lg border border-divider/70 bg-app/45 p-2">
                    <div className="px-1">
                      <p className="text-[10px] font-semibold uppercase tracking-wide text-ink-muted">
                        In App
                      </p>
                      <p className="mt-0.5 font-heading text-sm font-extrabold text-ink tabular-nums">
                        <span className={row.onHand < 0 ? 'text-rose-700' : 'text-ink'}>
                          {row.onHand}
                        </span>{' '}
                        <span className="font-sans text-[11px] font-medium text-ink-muted">
                          {unitLabel}
                        </span>
                      </p>
                    </div>

                    <div>
                      <label
                        htmlFor={`count-card-${row.id}`}
                        className="block text-[10px] font-semibold uppercase tracking-wide text-ink-muted mb-0.5"
                      >
                        In Shop
                      </label>
                      <div className="flex items-center gap-1">
                        <input
                          id={`count-card-${row.id}`}
                          type="number"
                          min="0"
                          step="1"
                          disabled={!canPrepare}
                          placeholder="Count"
                          value={countedInputs[row.id] ?? ''}
                          onChange={(e) => handleSetCount(row.id, e.target.value)}
                          className="h-7.5 min-w-0 flex-1 rounded-md border border-divider bg-surface px-2 text-xs font-bold text-ink tabular-nums focus:border-primary focus:outline-none disabled:opacity-50"
                        />
                        {canPrepare && (
                          <button
                            type="button"
                            onClick={() => handleMatchItem(row)}
                            title="Matches app stock"
                            aria-label={`Confirm ${row.productName} matches app stock`}
                            className={`flex h-7.5 w-7.5 shrink-0 items-center justify-center rounded-md border transition cursor-pointer ${
                              isMatched
                                ? 'border-emerald-500 bg-emerald-600 text-white'
                                : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                            }`}
                          >
                            <CheckIcon className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Footer: View details + Semantic Icon Actions */}
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-divider/60">
                    <Link
                      to={viewHref}
                      className="text-[11px] font-semibold text-primary hover:underline truncate"
                    >
                      View details
                    </Link>
                    {renderRowActions(row)}
                  </div>
                </article>
              )
            })}
          </div>
        ) : (
          /* SIMPLIFIED LIST VIEW */
          <>
            <div className="divide-y divide-divider md:hidden">
              {paginatedRows.map((row) => {
                const countedVal = parseCountInput(countedInputs[row.id])
                const pill = rowPill(row, countedVal)
                const viewHref = `/inventory/balances/${encodeURIComponent(row.id)}`
                const isMatched = countedVal !== null && countedVal === row.onHand
                return (
                  <div key={row.id} className="p-3.5 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <Link to={viewHref} className="flex items-center gap-2.5 min-w-0">
                        <ThumbnailImage src={row.image} alt={row.productName} className="h-9 w-9 shrink-0" />
                        <div className="min-w-0">
                          <p className="font-semibold text-ink text-sm truncate">{row.productName}</p>
                          <p className="text-xs text-ink-muted truncate">{row.branchName}</p>
                        </div>
                      </Link>
                      <span
                        className={`shrink-0 inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${pill.cls}`}
                      >
                        {pill.label}
                      </span>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-divider/50">
                      <span className="text-xs text-ink-muted tabular-nums">
                        In App:{' '}
                        <strong className="text-ink">
                          {row.onHand} {row.unit || 'Each'}
                        </strong>
                      </span>
                      <div className="flex items-center gap-1.5">
                        <input
                          type="number"
                          min="0"
                          step="1"
                          disabled={!canPrepare}
                          aria-label={`Shop count for ${row.productName}`}
                          placeholder="In shop"
                          value={countedInputs[row.id] ?? ''}
                          onChange={(e) => handleSetCount(row.id, e.target.value)}
                          className="h-8 w-20 rounded-md border border-divider bg-surface px-2 text-xs font-bold text-ink tabular-nums focus:border-primary focus:outline-none"
                        />
                        {canPrepare && (
                          <button
                            type="button"
                            onClick={() => handleMatchItem(row)}
                            aria-label={`Confirm ${row.productName} matches app stock`}
                            className={`flex h-8 w-8 items-center justify-center rounded-md border cursor-pointer ${
                              isMatched
                                ? 'border-emerald-500 bg-emerald-600 text-white'
                                : 'border-emerald-200 bg-emerald-50 text-emerald-700'
                            }`}
                          >
                            <CheckIcon className="h-3.5 w-3.5" />
                          </button>
                        )}
                        {renderRowActions(row)}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full min-w-[660px] text-left text-sm">
                <thead>
                  <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                    <th className="py-2.5 px-4">Product</th>
                    <th className="py-2.5 px-3 text-right">In App</th>
                    <th className="py-2.5 px-3">In Shop</th>
                    <th className="py-2.5 px-3 text-center">Status / Diff</th>
                    <th className="py-2.5 px-4 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider/60">
                  {paginatedRows.map((row) => {
                    const countedVal = parseCountInput(countedInputs[row.id])
                    const pill = rowPill(row, countedVal)
                    const unitLabel = row.unit || 'Each'
                    const viewHref = `/inventory/balances/${encodeURIComponent(row.id)}`
                    const isMatched = countedVal !== null && countedVal === row.onHand
                    return (
                      <tr key={row.id} className="hover:bg-app/40 transition-colors">
                        <td className="py-3 px-4">
                          <Link to={viewHref} className="flex items-center gap-3 min-w-0">
                            <ThumbnailImage src={row.image} alt={row.productName} className="h-9 w-9 shrink-0" />
                            <div className="min-w-0">
                              <div className="font-semibold text-ink hover:text-primary text-sm truncate max-w-[240px]">
                                {row.productName}
                              </div>
                              <div className="text-[11px] text-ink-muted">{row.branchName}</div>
                            </div>
                          </Link>
                        </td>
                        <td className="py-3 px-3 text-right font-heading text-sm font-extrabold tabular-nums whitespace-nowrap">
                          <span className={row.onHand < 0 ? 'text-rose-700' : 'text-ink'}>
                            {row.onHand}
                          </span>{' '}
                          <span className="font-sans text-xs font-normal text-ink-muted">{unitLabel}</span>
                        </td>
                        <td className="py-3 px-3 whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <input
                              type="number"
                              min="0"
                              step="1"
                              disabled={!canPrepare}
                              aria-label={`Physical shop count for ${row.productName}`}
                              placeholder="Count"
                              value={countedInputs[row.id] ?? ''}
                              onChange={(e) => handleSetCount(row.id, e.target.value)}
                              className="h-8 w-24 rounded-lg border border-divider bg-surface px-2.5 text-xs font-bold text-ink tabular-nums focus:border-primary focus:outline-none disabled:opacity-50"
                            />
                            {canPrepare && (
                              <button
                                type="button"
                                onClick={() => handleMatchItem(row)}
                                title="Matches app stock"
                                aria-label={`Confirm ${row.productName} matches app stock`}
                                className={`flex h-8 w-8 items-center justify-center rounded-lg border transition cursor-pointer ${
                                  isMatched
                                    ? 'border-emerald-500 bg-emerald-600 text-white'
                                    : 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                }`}
                              >
                                <CheckIcon className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                        <td className="py-3 px-3 text-center whitespace-nowrap">
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${pill.cls}`}
                          >
                            {pill.label}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {renderRowActions(row)}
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
          totalItems={visibleRows.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={(s) => {
            setPageSize(s)
            setCurrentPage(1)
          }}
          itemLabel="items"
          pageSizeOptions={[9, 18, 27]}
        />
      </section>
    </div>
  )
}

export default InventoryPage
