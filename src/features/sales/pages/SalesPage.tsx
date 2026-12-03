import { useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import { useSettings } from '../../settings'
import { printSaleReceipt } from '../lib/printReceipt'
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
  ReceiptIcon,
  SearchIcon,
  StoreIcon,
  TrendingUpIcon,
} from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { RefundModal, type RefundSubmitPayload } from '../components/RefundModal'
import { SaleDetailDrawer } from '../components/SaleDetailDrawer'
import { useSales } from '../context/useSales'
import { exportSalesToCsv, formatMoney } from '../data/mockSales'
import { dateRange, inRange, saleDate } from '../../demo/lib/reporting'
import { useDemo } from '../../demo/context/useDemo'
import { requestApproval } from '../../demo/lib/approvals'
import { can } from '../../auth/lib/permissions'
import type { PaymentTender, SaleRecord, SalesDateFilter } from '../types'

type StatusFilterTab = 'all' | 'confirmed' | 'refunded' | 'exceptions'

export function SalesPage() {
  const { session } = useAuth()
  return <SalesWorkspace key={session?.activeBusiness.businessId} />
}

function SalesWorkspace() {
  const { settings } = useSettings()
  const [params] = useSearchParams()
  const { addException } = useWorkspaceData()
  const { session, user } = useAuth()
  const activeBusiness = session?.activeBusiness
  const branches = activeBusiness?.branches || []
  const [currencySelection, setCurrencySelection] = useState('')
  const currency = currencySelection || activeBusiness?.currency || 'GHS'
  const currentRole = activeBusiness?.role || 'business_owner'
  const canRefund = can(currentRole, 'refund')
  const canRequestRefund = currentRole === 'cashier'
  const canExport = can(currentRole, 'export')
  const { mutate } = useDemo()

  // Shared live sales state (stays in sync with Make a Sale / POS page)
  const navigate = useNavigate()
  const { sales, reprintSale, refundSale } = useSales()

  // Filters
  const [selectedBranchId, setSelectedBranchId] = useState<string>('all')
  const [dateFilter, setDateFilter] = useState<SalesDateFilter>('all')
  const [tenderFilter, setTenderFilter] = useState<'all' | PaymentTender>('all')
  const [statusTab, setStatusTab] = useState<StatusFilterTab>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(5)

  // Active drawer / modal states
  const [selectedSaleId, setSelectedSaleId] = useState<string | null>(params.get('receipt'))
  const [drawerInitialTab, setDrawerInitialTab] = useState<'details' | 'receipt'>('details')
  const [refundTargetId, setRefundTargetId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{ variant: 'success' | 'info' | 'danger'; message: string } | null>(
    null,
  )

  // Base filtered set (by branch, date, payment, search — before status tab split so tab counts stay accurate)
  const baseFilteredSales = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return sales.filter((sale) => {
      if ((sale.currency || 'GHS') !== currency) return false
      if (selectedBranchId !== 'all' && sale.branchId !== selectedBranchId) return false
      if (!inRange(saleDate(sale, activeBusiness?.timezone || 'Africa/Accra'), dateRange(dateFilter, activeBusiness?.timezone))) return false
      if (tenderFilter !== 'all' && sale.tender !== tenderFilter) return false
      if (q) {
        const matchesMeta =
          sale.id.toLowerCase().includes(q) ||
          sale.cashierName.toLowerCase().includes(q) ||
          sale.branchName.toLowerCase().includes(q) ||
          sale.tillCode.toLowerCase().includes(q) ||
          sale.shiftId.toLowerCase().includes(q)
        const matchesLine = sale.lines.some(
          (l) => l.name.toLowerCase().includes(q) || l.sku.toLowerCase().includes(q),
        )
        if (!matchesMeta && !matchesLine) return false
      }
      return true
    })
  }, [sales, selectedBranchId, dateFilter, tenderFilter, searchQuery, activeBusiness?.timezone, currency])

  // Status tab counts
  const tabCounts = useMemo(() => {
    let confirmed = 0
    let refunded = 0
    let exceptions = 0
    for (const s of baseFilteredSales) {
      if (s.status === 'Confirmed') confirmed++
      if (s.status === 'Refunded' || s.status === 'Partially Refunded') refunded++
      if (s.status === 'Pending Sync' || s.status === 'Review Required') exceptions++
    }
    return {
      all: baseFilteredSales.length,
      confirmed,
      refunded,
      exceptions,
    }
  }, [baseFilteredSales])

  // Final displayed sales
  const visibleSales = useMemo(() => {
    if (statusTab === 'all') return baseFilteredSales
    if (statusTab === 'confirmed') {
      return baseFilteredSales.filter((s) => s.status === 'Confirmed')
    }
    if (statusTab === 'refunded') {
      return baseFilteredSales.filter(
        (s) => s.status === 'Refunded' || s.status === 'Partially Refunded',
      )
    }
    return baseFilteredSales.filter(
      (s) => s.status === 'Pending Sync' || s.status === 'Review Required',
    )
  }, [baseFilteredSales, statusTab])

  // Paginated slice (clamped safely to totalPages without effects)
  const totalPages = Math.max(1, Math.ceil(visibleSales.length / pageSize))
  const safePage = Math.min(currentPage, totalPages)
  const paginatedSales = useMemo(() => {
    const start = (safePage - 1) * pageSize
    return visibleSales.slice(start, start + pageSize)
  }, [visibleSales, safePage, pageSize])

  // Live KPI aggregates from visible scope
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
    searchQuery.trim() !== ''

  const handleResetFilters = () => {
    setSelectedBranchId('all')
    setDateFilter('all')
    setTenderFilter('all')
    setSearchQuery('')
    setStatusTab('all')
    setCurrentPage(1)
  }

  const handleOpenSale = (sale: SaleRecord, tab: 'details' | 'receipt' = 'details') => {
    setDrawerInitialTab(tab)
    setSelectedSaleId(sale.id)
  }

  const handleReprint = (sale: SaleRecord) => {
    const nextCount = reprintSale(sale.id)
    printSaleReceipt({ ...sale, reprintCount: nextCount }, currency, settings)
    setDrawerInitialTab('receipt')
    setSelectedSaleId(sale.id)
    setFeedback({
      variant: 'info',
      message: `Receipt ${sale.id} sent to the print dialog (Copy #${nextCount}) using original reference.`,
    })
  }

  const handleConfirmRefund = (payload: RefundSubmitPayload) => {
    if (!refundTargetSale) return
    if (canRequestRefund) {
      try {
        mutate((current, actor) => requestApproval(current, { id: `APR-${crypto.randomUUID().slice(0, 8).toUpperCase()}`, branchId: refundTargetSale.branchId, summary: `Refund ${refundTargetSale.currency || currency} ${formatMoney(payload.totalRefunded)} · ${refundTargetSale.id}`, reason: payload.reason, payload: { kind: 'refund', saleId: refundTargetSale.id, refund: payload } }, actor, new Date().toISOString()))
        setRefundTargetId(null)
        setFeedback({ variant: 'info', message: 'Refund approval requested. A manager must review it; then process the approved refund from Approvals & requests.' })
      } catch (err) {
        setRefundTargetId(null)
        setFeedback({ variant: 'danger', message: err instanceof Error ? err.message : 'Could not request refund.' })
      }
      return
    }
    const actorName = user?.fullName || 'Store Manager'
    let refundId: string
    try { refundId = refundSale(refundTargetSale.id, payload, actorName) } catch (err) {
      setRefundTargetId(null)
      setFeedback({ variant: 'danger', message: err instanceof Error ? err.message : 'Could not post refund.' })
      return
    }

    setRefundTargetId(null)
    setFeedback({
      variant: 'success',
      message: `Refund ${refundId} (${refundTargetSale.currency || currency} ${formatMoney(payload.totalRefunded)}) posted for ${refundTargetSale.id} · ${
        payload.disposition === 'sellable' ? 'Units restocked' : 'Damaged write-off'
      }.`,
    })
  }

  const handleApproveReview = (sale: SaleRecord) => {
    navigate('/sync?review=' + encodeURIComponent(sale.id))
  }

  const handleExport = () => {
    if (!canExport) {
      setFeedback({ variant: 'danger', message: 'Your role can reprint its own receipts. Report exports require a manager or owner.' })
      return
    }
    const prefix = (activeBusiness?.businessName || 'retail_pos').replace(/\s+/g, '_')
    exportSalesToCsv(visibleSales, currency, prefix)
    setFeedback({
      variant: 'success',
      message: `Exported ${visibleSales.length} receipt${visibleSales.length === 1 ? '' : 's'} to CSV.`,
    })
  }

  // Dynamic background & accent palette per active status tab
  const tabThemes: Record<
    StatusFilterTab,
    {
      card: string
      headerBar: string
      thead: string
      row: string
      mobileCard: string
      activeTab: string
      badge: string
    }
  > = {
    all: {
      card: 'border-primary/20 bg-surface',
      headerBar: 'bg-selected/55 border-primary/15',
      thead: 'bg-selected/85 text-primary border-primary/15',
      row: 'even:bg-selected/25 hover:bg-selected/55',
      mobileCard: 'even:bg-selected/25 hover:bg-selected/50',
      activeTab: 'bg-primary text-on-primary shadow-xs',
      badge: 'bg-white/20 text-on-primary',
    },
    confirmed: {
      card: 'border-emerald-200/80 bg-surface',
      headerBar: 'bg-emerald-50/75 border-emerald-200/60',
      thead: 'bg-emerald-50 text-emerald-900 border-emerald-200/60',
      row: 'even:bg-emerald-50/35 hover:bg-emerald-50/70',
      mobileCard: 'even:bg-emerald-50/35 hover:bg-emerald-50/65',
      activeTab: 'bg-emerald-600 text-white shadow-xs',
      badge: 'bg-white/20 text-white',
    },
    refunded: {
      card: 'border-rose-200/80 bg-surface',
      headerBar: 'bg-rose-50/70 border-rose-200/60',
      thead: 'bg-rose-50 text-rose-900 border-rose-200/60',
      row: 'even:bg-rose-50/30 hover:bg-rose-50/65',
      mobileCard: 'even:bg-rose-50/30 hover:bg-rose-50/60',
      activeTab: 'bg-rose-600 text-white shadow-xs',
      badge: 'bg-white/20 text-white',
    },
    exceptions: {
      card: 'border-amber-200/80 bg-surface',
      headerBar: 'bg-amber-50/75 border-amber-200/60',
      thead: 'bg-amber-50 text-amber-900 border-amber-200/60',
      row: 'even:bg-amber-50/35 hover:bg-amber-50/70',
      mobileCard: 'even:bg-amber-50/35 hover:bg-amber-50/65',
      activeTab: 'bg-amber-600 text-white shadow-xs',
      badge: 'bg-white/20 text-white',
    },
  }

  const currentTheme = tabThemes[statusTab]

  const getStatusBadge = (status: SaleRecord['status']) => {
    switch (status) {
      case 'Confirmed':
        return {
          pill: 'bg-emerald-100/90 text-emerald-800',
          dot: 'bg-emerald-600',
        }
      case 'Partially Refunded':
        return {
          pill: 'bg-amber-100/90 text-amber-900',
          dot: 'bg-amber-600',
        }
      case 'Refunded':
        return {
          pill: 'bg-rose-100/90 text-rose-800',
          dot: 'bg-rose-600',
        }
      case 'Pending Sync':
        return {
          pill: 'bg-sky-100/90 text-sky-800',
          dot: 'bg-sky-600',
        }
      case 'Review Required':
        return {
          pill: 'bg-orange-100/90 text-orange-900',
          dot: 'bg-orange-600',
        }
    }
  }

  return (
    <div className="space-y-4 pb-8">
      <label className="flex flex-wrap items-center gap-2 text-sm">Receipt currency
        <select aria-label="Receipt currency" value={currency} onChange={(e) => { setCurrencySelection(e.target.value); setCurrentPage(1) }} className="rounded-lg border border-divider bg-surface p-2">
          {[...new Set([activeBusiness?.currency || 'GHS', ...sales.map((s) => s.currency || 'GHS')])].map((code) => <option key={code} value={code}>{code}</option>)}
        </select><span className="text-xs text-ink-muted">Historical receipts keep their original currency.</span>
      </label>
      {canRequestRefund && <Alert variant="info">You are viewing only your own receipts in your assigned shops. Refunds need manager approval. <Link to="/approvals" className="font-semibold underline">View my requests</Link></Alert>}
      {/* Feedback Banner */}
      {feedback && (
        <Alert
          variant={feedback.variant}
          onDismiss={() => setFeedback(null)}
          className="shadow-2xs py-2.5 text-sm"
        >
          {feedback.message}
        </Alert>
      )}

      {/* Simple Filter Toolbar */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 min-w-0">
          {/* Branch Select */}
          <div className="relative flex items-center min-w-0 sm:w-44">
            <StoreIcon className="pointer-events-none absolute left-3 h-4 w-4 text-ink-muted shrink-0" />
            <select
              aria-label="Filter sales by branch"
              value={selectedBranchId}
              onChange={(e) => setSelectedBranchId(e.target.value)}
              className="h-9.5 sm:h-9 w-full appearance-none rounded-lg border border-divider/90 bg-surface pl-9 pr-7 text-xs sm:text-sm font-medium text-ink shadow-2xs transition hover:border-primary/40 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15 cursor-pointer truncate"
            >
              <option value="all">All Branches</option>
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

          {/* Date Filter */}
          <div className="relative flex items-center min-w-0 sm:w-36">
            <CalendarIcon className="pointer-events-none absolute left-3 h-4 w-4 text-ink-muted shrink-0" />
            <select
              aria-label="Filter sales by date"
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value as SalesDateFilter)}
              className="h-9.5 sm:h-9 w-full appearance-none rounded-lg border border-divider/90 bg-surface pl-9 pr-7 text-xs sm:text-sm font-medium text-ink shadow-2xs transition hover:border-primary/40 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15 cursor-pointer truncate"
            >
              <option value="all">All Dates</option>
              <option value="today">Today</option>
              <option value="yesterday">Yesterday</option>
              <option value="7days">Last 7 Days</option>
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

          {/* Payment Tender Filter */}
          <div className="relative flex items-center col-span-2 sm:col-span-1 sm:w-40 min-w-0">
            <select
              aria-label="Filter sales by payment method"
              value={tenderFilter}
              onChange={(e) => setTenderFilter(e.target.value as 'all' | PaymentTender)}
              className="h-9.5 sm:h-9 w-full appearance-none rounded-lg border border-divider/90 bg-surface pl-3 pr-7 text-xs sm:text-sm font-medium text-ink shadow-2xs transition hover:border-primary/40 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15 cursor-pointer truncate"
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

          {isFiltered && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="hidden sm:inline-flex items-center px-2 py-1 text-xs font-medium text-ink-muted hover:text-primary transition cursor-pointer shrink-0"
            >
              Reset
            </button>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 shrink-0">
          {isFiltered && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="sm:hidden px-2.5 py-1.5 text-xs font-medium text-ink-muted hover:text-primary transition cursor-pointer"
            >
              Reset
            </button>
          )}

          <button
            type="button"
            onClick={handleExport}
            disabled={!canExport || visibleSales.length === 0}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 h-9.5 sm:h-9 rounded-lg border border-divider/90 bg-surface px-3.5 text-xs sm:text-sm font-medium text-ink shadow-2xs hover:border-primary/40 focus:outline-none focus:ring-2 focus:ring-primary/15 transition disabled:opacity-45 cursor-pointer whitespace-nowrap"
          >
            <DownloadIcon className="h-4 w-4 text-ink-muted shrink-0" />
            <span>Export CSV</span>
          </button>

          <Link
            to="/pos"
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 h-9.5 sm:h-9 rounded-lg bg-primary px-3.5 text-xs sm:text-sm font-semibold text-on-primary shadow-2xs hover:bg-primary-hover transition whitespace-nowrap"
          >
            <PlusIcon className="h-4 w-4 shrink-0" />
            <span>New Sale</span>
          </Link>
        </div>
      </div>

      {/* Compact 4-Card Summary KPI Strip */}
      <div className="grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        {/* Net Sales */}
        <div className="rounded-xl border border-divider/90 border-l-4 border-l-emerald-500 bg-surface p-3.5 sm:p-4 xl:p-5 shadow-2xs flex flex-col justify-between min-h-[96px] sm:min-h-[108px] min-w-0">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs xl:text-sm leading-snug">
              Net Sales
            </span>
            <span className="flex h-7 w-7 xl:h-8 xl:w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 border border-emerald-200/80 text-emerald-700">
              <TrendingUpIcon className="h-3.5 w-3.5 xl:h-4 xl:w-4" />
            </span>
          </div>
          <div className="flex flex-wrap items-baseline gap-x-1.5 tabular-nums">
            <span className="text-[11px] sm:text-xs text-ink-muted font-medium">{currency}</span>
            <span className="font-heading text-base sm:text-lg xl:text-xl font-bold text-ink">
              {formatMoney(kpis.net)}
            </span>
          </div>
        </div>

        {/* Receipts */}
        <div className="rounded-xl border border-divider/90 border-l-4 border-l-primary bg-surface p-3.5 sm:p-4 xl:p-5 shadow-2xs flex flex-col justify-between min-h-[96px] sm:min-h-[108px] min-w-0">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs xl:text-sm leading-snug">
              Receipts
            </span>
            <span className="flex h-7 w-7 xl:h-8 xl:w-8 shrink-0 items-center justify-center rounded-lg bg-selected border border-primary/25 text-primary">
              <ReceiptIcon className="h-3.5 w-3.5 xl:h-4 xl:w-4" />
            </span>
          </div>
          <div className="flex flex-wrap items-baseline gap-x-1.5 tabular-nums">
            <span className="font-heading text-base sm:text-lg xl:text-xl font-bold text-ink">
              {kpis.count}
            </span>
          </div>
        </div>

        {/* Refunds */}
        <div className="rounded-xl border border-divider/90 border-l-4 border-l-amber-500 bg-surface p-3.5 sm:p-4 xl:p-5 shadow-2xs flex flex-col justify-between min-h-[96px] sm:min-h-[108px] min-w-0">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs xl:text-sm leading-snug">
              Refunds
            </span>
            <span className="flex h-7 w-7 xl:h-8 xl:w-8 shrink-0 items-center justify-center rounded-lg bg-amber-50 border border-amber-200/80 text-amber-700">
              <ArrowRightLeftIcon className="h-3.5 w-3.5 xl:h-4 xl:w-4" />
            </span>
          </div>
          <div className="flex flex-wrap items-baseline gap-x-1.5 tabular-nums">
            <span className="text-[11px] sm:text-xs text-ink-muted font-medium">
              {kpis.refunded > 0 ? `-${currency}` : currency}
            </span>
            <span className="font-heading text-base sm:text-lg xl:text-xl font-bold text-ink">
              {formatMoney(kpis.refunded)}
            </span>
          </div>
        </div>

        {/* Avg. Basket */}
        <div className="rounded-xl border border-divider/90 border-l-4 border-l-indigo-500 bg-surface p-3.5 sm:p-4 xl:p-5 shadow-2xs flex flex-col justify-between min-h-[96px] sm:min-h-[108px] min-w-0">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs xl:text-sm leading-snug">
              Avg. Basket
            </span>
            <span className="flex h-7 w-7 xl:h-8 xl:w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 border border-indigo-200/80 text-indigo-700">
              <ReceiptIcon className="h-3.5 w-3.5 xl:h-4 xl:w-4" />
            </span>
          </div>
          <div className="flex flex-wrap items-baseline gap-x-1.5 tabular-nums">
            <span className="text-[11px] sm:text-xs text-ink-muted font-medium">{currency}</span>
            <span className="font-heading text-base sm:text-lg xl:text-xl font-bold text-ink">
              {formatMoney(kpis.avgBasket)}
            </span>
          </div>
        </div>
      </div>

      {/* Main Dynamic-Tinted Sales & Receipts Table Card */}
      <div
        className={`rounded-xl border shadow-2xs overflow-hidden min-w-0 transition-colors duration-200 ${currentTheme.card}`}
      >
        {/* Tinted Table Header: Status Tabs & Live Search */}
        <div
          className={`flex flex-col gap-2.5 border-b px-3 sm:px-4 py-3 xl:flex-row xl:items-center xl:justify-between transition-colors duration-200 ${currentTheme.headerBar}`}
        >
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            <button
              type="button"
              onClick={() => {
                setStatusTab('all')
                setCurrentPage(1)
              }}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs sm:text-sm font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                statusTab === 'all'
                  ? tabThemes.all.activeTab
                  : 'bg-surface/80 text-ink-muted hover:bg-surface hover:text-ink border border-divider/60'
              }`}
            >
              <span>All</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                  statusTab === 'all' ? tabThemes.all.badge : 'bg-app text-ink-muted'
                }`}
              >
                {tabCounts.all}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setStatusTab('confirmed')
                setCurrentPage(1)
              }}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs sm:text-sm font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                statusTab === 'confirmed'
                  ? tabThemes.confirmed.activeTab
                  : 'bg-surface/80 text-ink-muted hover:bg-surface hover:text-ink border border-divider/60'
              }`}
            >
              <span>Confirmed</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                  statusTab === 'confirmed' ? tabThemes.confirmed.badge : 'bg-app text-ink-muted'
                }`}
              >
                {tabCounts.confirmed}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setStatusTab('refunded')
                setCurrentPage(1)
              }}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs sm:text-sm font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                statusTab === 'refunded'
                  ? tabThemes.refunded.activeTab
                  : 'bg-surface/80 text-ink-muted hover:bg-surface hover:text-ink border border-divider/60'
              }`}
            >
              <span>Refunded</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                  statusTab === 'refunded' ? tabThemes.refunded.badge : 'bg-app text-ink-muted'
                }`}
              >
                {tabCounts.refunded}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                setStatusTab('exceptions')
                setCurrentPage(1)
              }}
              className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs sm:text-sm font-semibold transition-all cursor-pointer whitespace-nowrap shrink-0 ${
                statusTab === 'exceptions'
                  ? tabThemes.exceptions.activeTab
                  : 'bg-surface/80 text-ink-muted hover:bg-surface hover:text-ink border border-divider/60'
              }`}
            >
              <AlertTriangleIcon className="h-3.5 w-3.5 shrink-0" />
              <span>Pending</span>
              <span
                className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                  statusTab === 'exceptions' ? tabThemes.exceptions.badge : 'bg-app text-ink-muted'
                }`}
              >
                {tabCounts.exceptions}
              </span>
            </button>
          </div>

          {/* Search Input */}
          <div className="relative flex items-center w-full xl:w-60 shrink-0">
            <SearchIcon className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-ink-muted" />
            <input
              type="text"
              placeholder="Search receipts..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-9 sm:h-8.5 w-full rounded-lg border border-divider/80 bg-surface pl-8.5 pr-3 text-xs sm:text-sm text-ink placeholder:text-xs placeholder:text-ink-muted/70 focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        {/* Mobile Card View (< md) */}
        <div className="divide-y divide-divider/50 md:hidden">
          {paginatedSales.length === 0 ? (
            <div className="p-8 text-center text-xs text-ink-muted">
              No receipts found.
            </div>
          ) : (
            paginatedSales.map((sale) => {
              const primaryLine = sale.lines[0]
              const badge = getStatusBadge(sale.status)

              return (
                <div
                  key={sale.id}
                  onClick={() => handleOpenSale(sale, 'details')}
                  className={`p-3.5 space-y-2 transition-colors cursor-pointer ${currentTheme.mobileCard}`}
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <ThumbnailImage
                        src={primaryLine?.image}
                        alt={primaryLine?.name || sale.id}
                        className="h-10 w-10 shrink-0"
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
                        <div className="text-xs text-ink-muted font-mono mt-0.5 truncate">
                          {sale.id}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="font-bold text-ink text-sm tabular-nums whitespace-nowrap">
                        {currency} {formatMoney(sale.totalAmount)}
                      </div>
                      <span
                        className={`mt-1 inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-semibold ${badge.pill}`}
                      >
                        <span className={`h-1.5 w-1.5 rounded-full ${badge.dot}`} />
                        {sale.status}
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-divider/40 text-xs text-ink-muted">
                    <span className="truncate">
                      {sale.cashierName} &middot; {sale.dateLabel}
                    </span>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="rounded bg-surface border border-divider/70 px-1.5 py-0.5 text-[11px] font-medium text-ink">
                        {sale.tender}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation()
                          handleReprint(sale)
                        }}
                        className="flex h-7 w-7 items-center justify-center rounded-lg border border-divider/80 bg-surface text-ink-muted hover:text-primary cursor-pointer"
                        aria-label={`Reprint receipt ${sale.id}`}
                        title="Reprint receipt"
                      >
                        <PrinterIcon className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              )
            })
          )}
        </div>

        {/* Tablet & Desktop Table (md+) */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead>
              <tr
                className={`border-b uppercase tracking-wider text-[11px] font-bold transition-colors ${currentTheme.thead}`}
              >
                <th className="py-3 px-4 font-bold whitespace-nowrap">Item</th>
                <th className="py-3 px-3 font-bold whitespace-nowrap">Cashier</th>
                <th className="py-3 px-3 font-bold whitespace-nowrap">Date</th>
                <th className="py-3 px-3 font-bold whitespace-nowrap">Payment</th>
                <th className="py-3 px-3 font-bold text-right whitespace-nowrap">
                  Total ({currency})
                </th>
                <th className="py-3 px-3 font-bold text-right whitespace-nowrap">Status</th>
                <th className="py-3 px-4 font-bold text-right whitespace-nowrap">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/40">
              {paginatedSales.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-ink-muted">
                    No receipts found.
                  </td>
                </tr>
              ) : (
                paginatedSales.map((sale) => {
                  const primaryLine = sale.lines[0]
                  const badge = getStatusBadge(sale.status)

                  return (
                    <tr
                      key={sale.id}
                      onClick={() => handleOpenSale(sale, 'details')}
                      className={`transition-colors cursor-pointer ${currentTheme.row}`}
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <ThumbnailImage
                            src={primaryLine?.image}
                            alt={primaryLine?.name || sale.id}
                            className="h-9 w-9 shrink-0"
                          />
                          <div className="min-w-0">
                            <div className="font-semibold text-ink text-sm truncate max-w-[200px]">
                              {primaryLine?.name}
                              {sale.lines.length > 1 && (
                                <span className="text-xs font-normal text-ink-muted">
                                  {' '}
                                  +{sale.lines.length - 1}
                                </span>
                              )}
                            </div>
                            <div className="font-mono text-xs text-ink-muted mt-0.5">
                              {sale.id}
                            </div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          <ThumbnailImage
                            src={sale.cashierAvatar}
                            alt={sale.cashierName}
                            className="h-7 w-7 rounded-full shrink-0"
                            isAvatar
                          />
                          <div>
                            <div className="font-medium text-ink text-sm">
                              {sale.cashierName}
                            </div>
                            <div className="text-xs text-ink-muted">{sale.branchName}</div>
                          </div>
                        </div>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="text-sm text-ink">{sale.dateLabel}</div>
                        <div className="text-xs text-ink-muted">{sale.time}</div>
                      </td>

                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="inline-flex items-center rounded-md bg-surface border border-divider/70 px-2 py-0.5 text-xs font-medium text-ink">
                          {sale.tender}
                        </span>
                      </td>

                      <td className="py-3 px-3 text-right whitespace-nowrap tabular-nums">
                        <div className="font-bold text-ink text-sm">
                          {formatMoney(sale.totalAmount)}
                        </div>
                        {sale.refundedAmount > 0 && (
                          <div className="text-[11px] font-semibold text-rose-700">
                            -{formatMoney(sale.refundedAmount)}
                          </div>
                        )}
                      </td>

                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${badge.pill}`}
                        >
                          <span className={`h-1.5 w-1.5 rounded-full ${badge.dot}`} />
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
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-divider/80 bg-surface text-ink-muted hover:border-primary/40 hover:text-primary transition cursor-pointer"
                            title="View details"
                            aria-label={`Inspect ${sale.id}`}
                          >
                            <EyeIcon className="h-4 w-4" />
                          </button>

                          <button
                            type="button"
                            onClick={() => handleReprint(sale)}
                            className="flex h-8 w-8 items-center justify-center rounded-lg border border-divider/80 bg-surface text-ink-muted hover:border-primary/40 hover:text-primary transition cursor-pointer"
                            title="Reprint receipt"
                            aria-label={`Reprint ${sale.id}`}
                          >
                            <PrinterIcon className="h-4 w-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Table Pagination Footer */}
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
      </div>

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
            addException({ type: 'Disputed Sale', severity: 'Medium', branchId: sale.branchId, branchName: sale.branchName, referenceId: sale.id, summary: `Customer dispute: ${sale.id}`, details: reason, reportedBy: user?.fullName || 'Staff' })
            setSelectedSaleId(null)
            setFeedback({ variant: 'info', message: 'Sale dispute recorded. A manager can investigate it in Audit → Exceptions & Reviews.' })
          } catch (cause) { setFeedback({ variant: 'danger', message: cause instanceof Error ? cause.message : 'Unable to report dispute.' }) }
        }}
        onClose={() => setSelectedSaleId(null)}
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
