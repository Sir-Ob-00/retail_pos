import { useContext, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { AuthContext } from '../../auth/context/authContextDef'
import { LiveSalesView } from '../components/LiveSalesView'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import { Alert } from '../../../shared/ui/Alert'
import { TablePagination } from '../../../shared/ui/TablePagination'
import { ThumbnailImage } from '../../../shared/ui/ThumbnailImage'
import {
  AlertTriangleIcon,
  ArrowRightLeftIcon,
  CalendarIcon,
  DownloadIcon,
  EyeIcon,
  PlusIcon,
  PrinterIcon,
  SearchIcon,
  StoreIcon,
  XIcon,
} from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { can } from '../../auth/lib/permissions'
import { canonicalBranchId } from '../../branches/lib/archive'
import { useDemo } from '../../demo/context/useDemo'
import { requestApproval } from '../../demo/lib/approvals'
import { dateRange, inRange, saleDate } from '../../demo/lib/reporting'
import { useSettings } from '../../settings'
import { RefundModal, type RefundSubmitPayload } from '../components/RefundModal'
import { SaleDetailDrawer } from '../components/SaleDetailDrawer'
import { useSales } from '../context/useSales'
import { exportSalesToCsv, formatMoney } from '../data/mockSales'
import { printSaleReceipt } from '../lib/printReceipt'
import type { PaymentTender, SaleRecord, SalesDateFilter } from '../types'

type StatusFilterTab = 'all' | 'confirmed' | 'refunded' | 'exceptions'
type SalesSortBy = 'newest' | 'highest' | 'lowest' | 'refunded'

export function SalesPage() {
  const auth = useContext(AuthContext)
  const token = auth?.session?.token
  const businessId = auth?.session?.activeBusiness?.businessId
  if (token && businessId && businessId !== 'unassigned') {
    return <LiveSalesView />
  }
  return <LegacySalesPage />
}

function LegacySalesPage() {
  const { session } = useAuth()
  return <SalesWorkspace key={session?.activeBusiness.businessId} />
}

function SalesWorkspace() {
  const { settings } = useSettings()
  const [params, setSearchParams] = useSearchParams()
  const { addException } = useWorkspaceData()
  const { session, user } = useAuth()
  const activeBusiness = session?.activeBusiness
  const branches = activeBusiness?.branches || []
  const timezone = activeBusiness?.timezone || 'Africa/Accra'
  const [currencySelection, setCurrencySelection] = useState('')
  const currency = currencySelection || activeBusiness?.currency || 'GHS'
  const currentRole = activeBusiness?.role || 'business_owner'
  const canRefund = can(currentRole, 'refund')
  const canRequestRefund = currentRole === 'cashier' || currentRole === 'sales_person'
  const canExport = can(currentRole, 'export')
  const { mutate } = useDemo()

  const { sales, reprintSale, refundSale, approveReview } = useSales()

  const availableCurrencies = useMemo(
    () => [
      ...new Set([activeBusiness?.currency || 'GHS', ...sales.map((s) => s.currency || 'GHS')]),
    ],
    [activeBusiness?.currency, sales],
  )

  const availableCashiers = useMemo(
    () => [...new Set(sales.map((s) => s.cashierName).filter(Boolean))].sort(),
    [sales],
  )

  // Filters & sorting
  const [selectedBranchId, setSelectedBranchId] = useState<string>('all')
  const [dateFilter, setDateFilter] = useState<SalesDateFilter>('all')
  const defaultCustom = useMemo(() => dateRange('7days', timezone), [timezone])
  const [customStart, setCustomStart] = useState(defaultCustom.start)
  const [customEnd, setCustomEnd] = useState(defaultCustom.end)
  const [tenderFilter, setTenderFilter] = useState<'all' | PaymentTender>('all')
  const [cashierFilter, setCashierFilter] = useState<string>('all')
  const [sortBy, setSortBy] = useState<SalesSortBy>('newest')
  const [statusTab, setStatusTab] = useState<StatusFilterTab>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(8)

  // Active drawer / modal states (synced with ?receipt= URL param)
  const urlReceiptId = params.get('receipt')
  const [manualSelectedSaleId, setManualSelectedSaleId] = useState<string | null>(null)
  const selectedSaleId = manualSelectedSaleId ?? urlReceiptId
  const [drawerInitialTab, setDrawerInitialTab] = useState<'details' | 'receipt'>('details')
  const [refundTargetId, setRefundTargetId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'info' | 'danger'
    message: string
  } | null>(null)

  const activeRange = useMemo(
    () =>
      dateFilter === 'custom' && customStart && customEnd && customStart <= customEnd
        ? dateRange('custom', timezone, { start: customStart, end: customEnd })
        : dateRange(dateFilter === 'custom' ? 'all' : dateFilter, timezone),
    [dateFilter, customStart, customEnd, timezone],
  )

  const baseFilteredSales = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const canonicalSelected =
      selectedBranchId === 'all' ? 'all' : canonicalBranchId(selectedBranchId)

    return sales.filter((sale) => {
      if ((sale.currency || 'GHS') !== currency) return false
      if (
        canonicalSelected !== 'all' &&
        canonicalBranchId(sale.branchId) !== canonicalSelected
      ) {
        return false
      }
      if (!inRange(saleDate(sale, timezone), activeRange)) {
        return false
      }
      if (tenderFilter !== 'all' && sale.tender !== tenderFilter) return false
      if (cashierFilter !== 'all' && sale.cashierName !== cashierFilter) return false
      if (q) {
        const matchesMeta =
          sale.id.toLowerCase().includes(q) ||
          sale.cashierName.toLowerCase().includes(q) ||
          sale.branchName.toLowerCase().includes(q) ||
          sale.tillCode.toLowerCase().includes(q) ||
          sale.shiftId.toLowerCase().includes(q) ||
          (sale.customerName && sale.customerName.toLowerCase().includes(q)) ||
          (sale.customerPhone && sale.customerPhone.toLowerCase().includes(q))
        const matchesLine = sale.lines.some(
          (l) => l.name.toLowerCase().includes(q) || l.sku.toLowerCase().includes(q),
        )
        if (!matchesMeta && !matchesLine) return false
      }
      return true
    })
  }, [
    sales,
    selectedBranchId,
    activeRange,
    tenderFilter,
    cashierFilter,
    searchQuery,
    timezone,
    currency,
  ])

  const tabCounts = useMemo(() => {
    let confirmed = 0
    let refunded = 0
    let exceptions = 0
    for (const s of baseFilteredSales) {
      if (s.status === 'Confirmed') confirmed++
      if (s.status === 'Refunded' || s.status === 'Partially Refunded') refunded++
      if (s.status === 'Pending Sync' || s.status === 'Review Required') exceptions++
    }
    return { all: baseFilteredSales.length, confirmed, refunded, exceptions }
  }, [baseFilteredSales])

  const visibleSales = useMemo(() => {
    const tabbed =
      statusTab === 'all'
        ? baseFilteredSales
        : statusTab === 'confirmed'
          ? baseFilteredSales.filter((s) => s.status === 'Confirmed')
          : statusTab === 'refunded'
            ? baseFilteredSales.filter(
                (s) => s.status === 'Refunded' || s.status === 'Partially Refunded',
              )
            : baseFilteredSales.filter(
                (s) => s.status === 'Pending Sync' || s.status === 'Review Required',
              )

    if (sortBy === 'newest') return tabbed
    return [...tabbed].sort((a, b) => {
      if (sortBy === 'highest') return b.totalAmount - a.totalAmount
      if (sortBy === 'lowest') return a.totalAmount - b.totalAmount
      return b.refundedAmount - a.refundedAmount
    })
  }, [baseFilteredSales, statusTab, sortBy])

  const totalPages = Math.max(1, Math.ceil(visibleSales.length / pageSize))
  const safePage = Math.min(currentPage, totalPages)
  const paginatedSales = useMemo(() => {
    const start = (safePage - 1) * pageSize
    return visibleSales.slice(start, start + pageSize)
  }, [visibleSales, safePage, pageSize])

  const kpis = useMemo(() => {
    const gross = baseFilteredSales.reduce((sum, s) => sum + s.totalAmount, 0)
    const refunded = baseFilteredSales.reduce((sum, s) => sum + s.refundedAmount, 0)
    const net = Math.max(0, gross - refunded)
    const count = baseFilteredSales.length
    const avgBasket = count > 0 ? net / count : 0
    return { net, refunded, count, avgBasket }
  }, [baseFilteredSales])

  const selectedSale = useMemo(
    () => sales.find((s) => s.id === selectedSaleId) || null,
    [sales, selectedSaleId],
  )
  const refundTargetSale = useMemo(
    () => sales.find((s) => s.id === refundTargetId) || null,
    [sales, refundTargetId],
  )

  const isFiltered =
    selectedBranchId !== 'all' ||
    dateFilter !== 'all' ||
    tenderFilter !== 'all' ||
    cashierFilter !== 'all' ||
    sortBy !== 'newest' ||
    statusTab !== 'all' ||
    searchQuery.trim() !== ''

  const handleResetFilters = () => {
    setSelectedBranchId('all')
    setDateFilter('all')
    setTenderFilter('all')
    setCashierFilter('all')
    setSortBy('newest')
    setSearchQuery('')
    setStatusTab('all')
    setCurrentPage(1)
  }

  const handleOpenSale = (sale: SaleRecord, tab: 'details' | 'receipt' = 'details') => {
    setDrawerInitialTab(tab)
    setManualSelectedSaleId(sale.id)
  }

  const handleCloseDrawer = () => {
    setManualSelectedSaleId(null)
    if (params.has('receipt')) {
      const nextParams = new URLSearchParams(params)
      nextParams.delete('receipt')
      setSearchParams(nextParams, { replace: true })
    }
  }

  const handleReprint = (sale: SaleRecord) => {
    try {
      const nextCount = reprintSale(sale.id)
      try {
        printSaleReceipt({ ...sale, reprintCount: nextCount }, sale.currency || currency, settings)
        setFeedback({
          variant: 'info',
          message: `Receipt ${sale.id} sent to print (Copy #${nextCount}).`,
        })
      } catch {
        setFeedback({
          variant: 'info',
          message: `Receipt copy #${nextCount} recorded for ${sale.id}. Print dialog could not open — use Print Receipt inside the drawer to retry.`,
        })
      }
      setDrawerInitialTab('receipt')
      setManualSelectedSaleId(sale.id)
    } catch (err) {
      setFeedback({
        variant: 'danger',
        message: err instanceof Error ? err.message : 'Could not reprint this receipt.',
      })
    }
  }

  const handleConfirmRefund = (payload: RefundSubmitPayload) => {
    if (!refundTargetSale) return
    if (canRequestRefund) {
      try {
        mutate((current, actor) =>
          requestApproval(
            current,
            {
              id: `APR-${crypto.randomUUID().slice(0, 8).toUpperCase()}`,
              branchId: refundTargetSale.branchId,
              summary: `Refund ${refundTargetSale.currency || currency} ${formatMoney(payload.totalRefunded)} · ${refundTargetSale.id}`,
              reason: payload.reason,
              payload: { kind: 'refund', saleId: refundTargetSale.id, refund: payload },
            },
            actor,
            new Date().toISOString(),
          ),
        )
        setRefundTargetId(null)
        setFeedback({
          variant: 'info',
          message: 'Refund approval requested. A manager can review it in Approvals.',
        })
      } catch (err) {
        setRefundTargetId(null)
        setFeedback({
          variant: 'danger',
          message: err instanceof Error ? err.message : 'Could not request refund.',
        })
      }
      return
    }

    const actorName = user?.fullName || 'Store Manager'
    let refundId: string
    try {
      refundId = refundSale(refundTargetSale.id, payload, actorName)
    } catch (err) {
      setRefundTargetId(null)
      setFeedback({
        variant: 'danger',
        message: err instanceof Error ? err.message : 'Could not post refund.',
      })
      return
    }

    setRefundTargetId(null)
    setFeedback({
      variant: 'success',
      message: `Refund ${refundId} (${refundTargetSale.currency || currency} ${formatMoney(payload.totalRefunded)}) posted for ${refundTargetSale.id}.`,
    })
  }

  const handleApproveReview = (sale: SaleRecord) => {
    try {
      approveReview(sale.id, 'Verified and confirmed by manager.')
      setFeedback({
        variant: 'success',
        message: `Receipt ${sale.id} verified and marked confirmed.`,
      })
    } catch (err) {
      setFeedback({
        variant: 'danger',
        message: err instanceof Error ? err.message : 'Could not confirm this sale.',
      })
    }
  }

  const handleExport = () => {
    if (!canExport) {
      setFeedback({ variant: 'danger', message: 'Report exports require a manager or owner.' })
      return
    }
    const prefix = (activeBusiness?.businessName || 'retail_pos').replace(/\s+/g, '_')
    exportSalesToCsv(visibleSales, currency, prefix)
    setFeedback({
      variant: 'success',
      message: `Exported ${visibleSales.length} receipt${visibleSales.length === 1 ? '' : 's'} to CSV.`,
    })
  }

  const statusPillClass = (status: SaleRecord['status']) => {
    if (status === 'Confirmed') return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
    if (status === 'Refunded') return 'bg-rose-50 text-rose-800 border border-rose-200/80'
    if (status === 'Partially Refunded')
      return 'bg-amber-50 text-amber-900 border border-amber-200/80'
    if (status === 'Pending Sync') return 'bg-sky-50 text-sky-800 border border-sky-200/80'
    return 'bg-orange-50 text-orange-900 border border-orange-200/80'
  }

  const tabs: { key: StatusFilterTab; label: string; count: number }[] = [
    { key: 'all', label: 'All Receipts', count: tabCounts.all },
    { key: 'confirmed', label: 'Confirmed', count: tabCounts.confirmed },
    { key: 'refunded', label: 'Refunded', count: tabCounts.refunded },
    { key: 'exceptions', label: 'Exceptions', count: tabCounts.exceptions },
  ]

  const isSaleRefundEligible = (sale: SaleRecord) => {
    if (!canRefund && !canRequestRefund) return false
    if (sale.syncState !== 'synced') return false
    return sale.lines.some((line) => line.quantity - line.refundedQty > 0)
  }

  return (
    <div className="space-y-5 pb-10">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            Sales &amp; Receipts
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Inspect receipts, reprint thermal copies, and manage refunds across your shops
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExport}
            disabled={!canExport || visibleSales.length === 0}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3.5 text-xs sm:text-sm font-medium text-ink hover:bg-app transition disabled:opacity-45 cursor-pointer whitespace-nowrap"
          >
            <DownloadIcon className="h-3.5 w-3.5 text-ink-muted shrink-0" />
            <span>Export CSV</span>
          </button>

          <Link
            to="/pos"
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 h-9 rounded-lg bg-primary px-3.5 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition whitespace-nowrap"
          >
            <PlusIcon className="h-4 w-4 shrink-0" />
            <span>New Sale</span>
          </Link>
        </div>
      </div>

      {canRequestRefund && (
        <Alert variant="info" className="text-sm">
          Viewing your own receipts. Refunds require manager approval.
        </Alert>
      )}

      {feedback && (
        <Alert variant={feedback.variant} onDismiss={() => setFeedback(null)} className="text-sm">
          {feedback.message}
        </Alert>
      )}

      {/* Filter & Sort Toolbar */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative flex items-center flex-1 sm:flex-none sm:w-44 min-w-[140px]">
            <StoreIcon className="pointer-events-none absolute left-3 h-4 w-4 text-ink-muted shrink-0" />
            <select
              aria-label="Filter sales by branch"
              value={selectedBranchId}
              onChange={(e) => {
                setSelectedBranchId(e.target.value)
                setCurrentPage(1)
              }}
              className="h-9 w-full appearance-none rounded-lg border border-divider bg-surface pl-9 pr-7 text-xs sm:text-sm font-medium text-ink focus:border-primary focus:outline-none cursor-pointer truncate"
            >
              <option value="all">All Shops</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
            <svg
              className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-ink-muted"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          </div>

          <div className="relative flex items-center flex-1 sm:flex-none sm:w-38 min-w-[125px]">
            <CalendarIcon className="pointer-events-none absolute left-3 h-4 w-4 text-ink-muted shrink-0" />
            <select
              aria-label="Filter sales by date"
              value={dateFilter}
              onChange={(e) => {
                setDateFilter(e.target.value as SalesDateFilter)
                setCurrentPage(1)
              }}
              className="h-9 w-full appearance-none rounded-lg border border-divider bg-surface pl-9 pr-7 text-xs sm:text-sm font-medium text-ink focus:border-primary focus:outline-none cursor-pointer truncate"
            >
              <option value="all">All Dates</option>
              <option value="today">Today</option>
              <option value="yesterday">Yesterday</option>
              <option value="7days">Last 7 Days</option>
              <option value="mtd">This Month</option>
              <option value="30days">Last 30 Days</option>
              <option value="custom">Custom Range</option>
            </select>
            <svg
              className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-ink-muted"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          </div>

          <div className="relative flex items-center flex-1 sm:flex-none sm:w-38 min-w-[125px]">
            <select
              aria-label="Filter sales by payment method"
              value={tenderFilter}
              onChange={(e) => {
                setTenderFilter(e.target.value as 'all' | PaymentTender)
                setCurrentPage(1)
              }}
              className="h-9 w-full appearance-none rounded-lg border border-divider bg-surface pl-3 pr-7 text-xs sm:text-sm font-medium text-ink focus:border-primary focus:outline-none cursor-pointer truncate"
            >
              <option value="all">All Payments</option>
              <option value="Cash">Cash</option>
              <option value="Mobile Money">Mobile Money</option>
              <option value="Card">Card</option>
            </select>
            <svg
              className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-ink-muted"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          </div>

          {availableCashiers.length > 1 && (
            <div className="relative flex items-center flex-1 sm:flex-none sm:w-40 min-w-[130px]">
              <select
                aria-label="Filter sales by cashier"
                value={cashierFilter}
                onChange={(e) => {
                  setCashierFilter(e.target.value)
                  setCurrentPage(1)
                }}
                className="h-9 w-full appearance-none rounded-lg border border-divider bg-surface pl-3 pr-7 text-xs sm:text-sm font-medium text-ink focus:border-primary focus:outline-none cursor-pointer truncate"
              >
                <option value="all">All Cashiers</option>
                {availableCashiers.map((name) => (
                  <option key={name} value={name}>
                    {name}
                  </option>
                ))}
              </select>
              <svg
                className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-ink-muted"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </div>
          )}

          <div className="relative flex items-center flex-1 sm:flex-none sm:w-40 min-w-[130px]">
            <select
              aria-label="Sort receipts"
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value as SalesSortBy)
                setCurrentPage(1)
              }}
              className="h-9 w-full appearance-none rounded-lg border border-divider bg-surface pl-3 pr-7 text-xs sm:text-sm font-medium text-ink focus:border-primary focus:outline-none cursor-pointer truncate"
            >
              <option value="newest">Sort: Newest</option>
              <option value="highest">Sort: Highest Total</option>
              <option value="lowest">Sort: Lowest Total</option>
              <option value="refunded">Sort: Most Refunded</option>
            </select>
            <svg
              className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-ink-muted"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          </div>

          {availableCurrencies.length > 1 && (
            <select
              aria-label="Receipt currency"
              value={currency}
              onChange={(e) => {
                setCurrencySelection(e.target.value)
                setCurrentPage(1)
              }}
              className="h-9 rounded-lg border border-divider bg-surface px-3 text-xs sm:text-sm font-medium text-ink focus:border-primary focus:outline-none cursor-pointer"
            >
              {availableCurrencies.map((code) => (
                <option key={code} value={code}>
                  {code}
                </option>
              ))}
            </select>
          )}

          {isFiltered && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="h-9 rounded-lg px-2.5 text-xs font-semibold text-primary hover:bg-selected/40 transition cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>

        {dateFilter === 'custom' && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-divider bg-surface p-2.5">
            <input
              aria-label="Custom start date"
              type="date"
              value={customStart}
              onChange={(e) => {
                setCustomStart(e.target.value)
                setCurrentPage(1)
              }}
              className="h-8.5 rounded-md border border-divider bg-surface px-2.5 text-xs font-medium text-ink focus:border-primary focus:outline-none"
            />
            <span className="text-xs text-ink-muted">to</span>
            <input
              aria-label="Custom end date"
              type="date"
              value={customEnd}
              onChange={(e) => {
                setCustomEnd(e.target.value)
                setCurrentPage(1)
              }}
              className="h-8.5 rounded-md border border-divider bg-surface px-2.5 text-xs font-medium text-ink focus:border-primary focus:outline-none"
            />
            {customStart > customEnd && (
              <span className="text-xs font-medium text-rose-700">
                Start date must be on or before end date.
              </span>
            )}
          </div>
        )}
      </div>

      {/* 4 Uniform White Clickable KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => {
            setStatusTab('all')
            setCurrentPage(1)
          }}
          className="text-left rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 min-w-0 hover:border-primary/40 transition cursor-pointer"
        >
          <p className="text-xs sm:text-sm font-bold text-black">Net Sales</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-primary tabular-nums truncate">
            {currency} {formatMoney(kpis.net)}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">After refunds</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusTab('all')
            setCurrentPage(1)
          }}
          className="text-left rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 min-w-0 hover:border-primary/40 transition cursor-pointer"
        >
          <p className="text-xs sm:text-sm font-bold text-black">Receipts</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-ink tabular-nums">
            {kpis.count}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">Matched sales</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusTab((cur) => (cur === 'refunded' ? 'all' : 'refunded'))
            setCurrentPage(1)
          }}
          className="text-left rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 min-w-0 hover:border-primary/40 transition cursor-pointer"
        >
          <p className="text-xs sm:text-sm font-bold text-black">Refunds</p>
          <p
            className={`mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight tabular-nums truncate ${
              kpis.refunded > 0 ? 'text-rose-700' : 'text-ink'
            }`}
          >
            {kpis.refunded > 0 ? `-${currency} ` : `${currency} `}
            {formatMoney(kpis.refunded)}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">
            {tabCounts.refunded} refunded {tabCounts.refunded === 1 ? 'sale' : 'sales'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setStatusTab('all')
            setCurrentPage(1)
          }}
          className="text-left rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 min-w-0 hover:border-primary/40 transition cursor-pointer"
        >
          <p className="text-xs sm:text-sm font-bold text-black">Avg. Basket</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-ink tabular-nums truncate">
            {currency} {formatMoney(kpis.avgBasket)}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">Per transaction</p>
        </button>
      </div>

      {/* Main Sales & Receipts Table */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        {/* Underline Tabs + Search */}
        <div className="flex flex-col gap-3 border-b border-divider px-4 pt-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-5 overflow-x-auto no-scrollbar">
            {tabs.map((tab) => {
              const active = statusTab === tab.key
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setStatusTab(tab.key)
                    setCurrentPage(1)
                  }}
                  className={`relative flex items-center gap-1.5 pb-3 pt-1 text-xs sm:text-sm font-medium whitespace-nowrap transition cursor-pointer ${
                    active ? 'text-ink font-semibold' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <span>{tab.label}</span>
                  <span
                    className={`text-[11px] tabular-nums ${
                      tab.key === 'exceptions' && tab.count > 0
                        ? 'font-semibold text-amber-700'
                        : 'text-ink-muted'
                    }`}
                  >
                    {tab.count}
                  </span>
                  {active && (
                    <span className="absolute inset-x-0 bottom-0 h-0.5 bg-primary rounded-full" />
                  )}
                </button>
              )
            })}
          </div>

          <div className="relative w-full sm:w-64 pb-2.5 sm:pb-2">
            <SearchIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted" />
            <input
              type="text"
              placeholder="Search receipt, product, customer..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setCurrentPage(1)
              }}
              className="h-8.5 w-full rounded-lg border border-divider bg-surface pl-8.5 pr-8 text-xs text-ink placeholder:text-ink-muted/70 focus:border-primary focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('')
                  setCurrentPage(1)
                }}
                aria-label="Clear search"
                className="absolute right-2 top-[calc(50%-4px)] -translate-y-1/2 flex h-5 w-5 items-center justify-center rounded text-ink-muted hover:text-ink cursor-pointer"
              >
                <XIcon className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Mobile Cards */}
        <div className="divide-y divide-divider/60 md:hidden">
          {paginatedSales.length === 0 ? (
            <p className="px-4 py-10 text-center text-sm text-ink-muted">
              No receipts match your filters.
            </p>
          ) : (
            paginatedSales.map((sale) => {
              const primaryLine = sale.lines[0]
              return (
                <div
                  key={sale.id}
                  onClick={() => handleOpenSale(sale, 'details')}
                  className="p-4 space-y-2.5 hover:bg-app/40 transition-colors cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ThumbnailImage
                        src={primaryLine?.image}
                        alt={primaryLine?.name || sale.id}
                        className="h-9 w-9 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="font-semibold text-ink text-sm truncate">
                          {primaryLine?.name}
                          {sale.lines.length > 1 && (
                            <span className="text-xs font-normal text-ink-muted">
                              {' '}
                              +{sale.lines.length - 1}
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-ink-muted truncate">
                          <span className="font-mono">{sale.id}</span>
                          {sale.customerName ? ` · ${sale.customerName}` : ''}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0 tabular-nums">
                      <div className="font-bold text-ink text-sm">
                        {currency} {formatMoney(sale.totalAmount)}
                      </div>
                      {sale.refundedAmount > 0 && (
                        <div className="text-[11px] font-semibold text-rose-700">
                          -{formatMoney(sale.refundedAmount)}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-ink-muted truncate">
                      {sale.branchName} · {sale.tender} · {sale.dateLabel}, {sale.time}
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold shrink-0 ${statusPillClass(
                        sale.status,
                      )}`}
                    >
                      {sale.status}
                    </span>
                  </div>
                </div>
              )
            })
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full min-w-[780px] text-left text-sm">
            <thead>
              <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                <th className="py-2.5 px-4">Receipt / Product</th>
                <th className="py-2.5 px-3">Customer / Cashier</th>
                <th className="py-2.5 px-3">Date</th>
                <th className="py-2.5 px-3">Payment</th>
                <th className="py-2.5 px-3 text-right">Total</th>
                <th className="py-2.5 px-3 text-right">Status</th>
                <th className="py-2.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/60">
              {paginatedSales.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-4 py-10 text-center text-sm text-ink-muted">
                    No receipts match your filters.
                  </td>
                </tr>
              ) : (
                paginatedSales.map((sale) => {
                  const primaryLine = sale.lines[0]
                  const refundEligible = isSaleRefundEligible(sale)
                  return (
                    <tr
                      key={sale.id}
                      onClick={() => handleOpenSale(sale, 'details')}
                      className="hover:bg-app/40 transition-colors cursor-pointer"
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <ThumbnailImage
                            src={primaryLine?.image}
                            alt={primaryLine?.name || sale.id}
                            className="h-9 w-9 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="font-semibold text-ink text-sm truncate max-w-[210px]">
                              {primaryLine?.name}
                              {sale.lines.length > 1 && (
                                <span className="text-xs font-normal text-ink-muted">
                                  {' '}
                                  +{sale.lines.length - 1}
                                </span>
                              )}
                            </div>
                            <div className="font-mono text-xs text-ink-muted mt-0.5">{sale.id}</div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="font-medium text-ink text-sm">
                          {sale.customerName || 'Walk-in'}
                        </div>
                        <div className="text-xs text-ink-muted">
                          {sale.cashierName} · {sale.branchName}
                        </div>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="text-sm text-ink">{sale.dateLabel}</div>
                        <div className="text-xs text-ink-muted">{sale.time}</div>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="inline-flex items-center rounded-md bg-app border border-divider/70 px-2 py-0.5 text-xs font-medium text-ink">
                          {sale.tender}
                        </span>
                      </td>

                      <td className="py-3 px-3 text-right whitespace-nowrap tabular-nums">
                        <div className="font-bold text-ink text-sm">
                          {currency} {formatMoney(sale.totalAmount)}
                        </div>
                        {sale.refundedAmount > 0 && (
                          <div className="text-[11px] font-semibold text-rose-700">
                            -{formatMoney(sale.refundedAmount)}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <span
                          className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusPillClass(
                            sale.status,
                          )}`}
                        >
                          {sale.status}
                        </span>
                      </td>

                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div
                          className="inline-flex items-center gap-1"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => handleOpenSale(sale, 'details')}
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-sky-200/80 bg-sky-50 text-sky-700 hover:bg-sky-100 hover:border-sky-300 transition cursor-pointer"
                            title="View details"
                            aria-label={`Inspect ${sale.id}`}
                          >
                            <EyeIcon className="h-4 w-4" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleReprint(sale)}
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-violet-200/80 bg-violet-50 text-violet-700 hover:bg-violet-100 hover:border-violet-300 transition cursor-pointer"
                            title="Print receipt"
                            aria-label={`Reprint ${sale.id}`}
                          >
                            <PrinterIcon className="h-4 w-4" />
                          </button>

                          {sale.syncState === 'review' && canRefund && (
                            <button
                              type="button"
                              onClick={() => handleApproveReview(sale)}
                              className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-200/80 bg-amber-50 text-amber-800 hover:bg-amber-100 hover:border-amber-300 transition cursor-pointer"
                              title="Verify & confirm sale"
                              aria-label={`Review ${sale.id}`}
                            >
                              <AlertTriangleIcon className="h-4 w-4" />
                            </button>
                          )}

                          {refundEligible && (
                            <button
                              type="button"
                              onClick={() => setRefundTargetId(sale.id)}
                              className="flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200/80 bg-rose-50 text-rose-700 hover:bg-rose-100 hover:border-rose-300 transition cursor-pointer"
                              title={
                                canRequestRefund && !canRefund
                                  ? 'Request refund approval'
                                  : 'Issue refund'
                              }
                              aria-label={`Refund ${sale.id}`}
                            >
                              <ArrowRightLeftIcon className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        <TablePagination
          currentPage={safePage}
          totalItems={visibleSales.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={(size) => {
            setPageSize(size)
            setCurrentPage(1)
          }}
          itemLabel="receipts"
        />
      </section>

      {/* Sale Detail & 80mm Thermal Receipt Slide-Over Drawer */}
      <SaleDetailDrawer
        sale={selectedSale}
        activeView={drawerInitialTab}
        onChangeView={setDrawerInitialTab}
        currency={selectedSale?.currency || currency}
        canRefund={canRefund}
        canRequestRefund={canRequestRefund}
        onReportDispute={(sale, reason) => {
          try {
            addException({
              type: 'Disputed Sale',
              severity: 'Medium',
              branchId: sale.branchId,
              branchName: sale.branchName,
              referenceId: sale.id,
              summary: `Customer dispute: ${sale.id}`,
              details: reason,
              reportedBy: user?.fullName || 'Staff',
            })
            handleCloseDrawer()
            setFeedback({
              variant: 'info',
              message: 'Sale dispute recorded in Audit → Exceptions & Reviews.',
            })
          } catch (cause) {
            setFeedback({
              variant: 'danger',
              message: cause instanceof Error ? cause.message : 'Unable to report dispute.',
            })
          }
        }}
        onClose={handleCloseDrawer}
        onReprint={handleReprint}
        onOpenRefund={(sale) => setRefundTargetId(sale.id)}
        onApproveReview={handleApproveReview}
      />

      {/* Online Manager Refund Modal */}
      {refundTargetSale && (
        <RefundModal
          sale={refundTargetSale}
          currency={refundTargetSale.currency || currency}
          onClose={() => setRefundTargetId(null)}
          onConfirmRefund={handleConfirmRefund}
        />
      )}
    </div>
  )
}

export default SalesPage
