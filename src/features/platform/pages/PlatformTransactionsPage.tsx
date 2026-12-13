import { useContext, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { AuthContext } from '../../auth/context/authContextDef'
import { LivePlatformInvoicesView } from '../components/LivePlatformInvoicesView'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import type { PlatformInvoiceStatus } from '../../../app/context/workspaceDataDef'
import type {
  PlatformSettlementStatus,
  PlatformTransaction,
  PlatformTxPaymentMethod,
  PlatformTxStatus,
} from '../data/platformOperations'
import { downloadCsvFile } from '../../../shared/lib/exportUtils'
import { Alert } from '../../../shared/ui/Alert'
import { TablePagination } from '../../../shared/ui/TablePagination'
import {
  CheckCircleIcon,
  DownloadIcon,
  EyeIcon,
  SearchIcon,
  XIcon,
} from '../../../shared/ui/icons'
import { formatMoney } from '../../sales/data/mockSales'

type LedgerTab = 'pos' | 'subscriptions'
type DateRangeFilter = 'all' | 'today' | 'earlier'
type SortOption = 'newest' | 'amount_desc' | 'amount_asc'

const GATEWAY_FEE_PCT: Record<PlatformTxPaymentMethod, number> = {
  Card: 1.95,
  'Mobile Money': 1.0,
  'Bank Transfer': 0.5,
  Cash: 0,
}

export function PlatformTransactionsPage() {
  const auth = useContext(AuthContext)
  if (auth?.session?.token) {
    return <LivePlatformInvoicesView />
  }
  return <LegacyPlatformTransactionsPage />
}

function LegacyPlatformTransactionsPage() {
  const {
    platformTransactions,
    platformInvoices,
    platformBusinesses,
    flagPlatformTransaction,
    settlePlatformTransaction,
    markPlatformInvoicePaid,
    voidPlatformInvoice,
  } = useWorkspaceData()

  const [activeTab, setActiveTab] = useState<LedgerTab>('pos')
  const [merchantFilter, setMerchantFilter] = useState('All')
  const [methodFilter, setMethodFilter] = useState<'All' | PlatformTxPaymentMethod>('All')
  const [statusFilter, setStatusFilter] = useState<'All' | PlatformTxStatus>('All')
  const [settlementFilter, setSettlementFilter] = useState<'All' | PlatformSettlementStatus>('All')
  const [dateFilter, setDateFilter] = useState<DateRangeFilter>('all')
  const [sortBy, setSortBy] = useState<SortOption>('newest')
  const [searchQuery, setSearchQuery] = useState('')
  const [invoiceStatusFilter, setInvoiceStatusFilter] = useState<'All' | PlatformInvoiceStatus>('All')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(8)
  const [selectedTxId, setSelectedTxId] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const selectedTx: PlatformTransaction | undefined = useMemo(
    () => (selectedTxId ? platformTransactions.find((t) => t.id === selectedTxId) : undefined),
    [selectedTxId, platformTransactions],
  )

  const hasPosFilters =
    merchantFilter !== 'All' ||
    methodFilter !== 'All' ||
    statusFilter !== 'All' ||
    settlementFilter !== 'All' ||
    dateFilter !== 'all' ||
    searchQuery.trim() !== ''

  const filteredPos = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const matches = platformTransactions.filter((tx) => {
      if (merchantFilter !== 'All' && tx.businessId !== merchantFilter) return false
      if (methodFilter !== 'All' && tx.paymentMethod !== methodFilter) return false
      if (statusFilter !== 'All' && tx.status !== statusFilter) return false
      if (settlementFilter !== 'All' && tx.settlementStatus !== settlementFilter) return false
      if (dateFilter === 'today' && !tx.timestamp.startsWith('2026-12-04')) return false
      if (dateFilter === 'earlier' && tx.timestamp.startsWith('2026-12-04')) return false
      if (!q) return true
      return (
        tx.reference.toLowerCase().includes(q) ||
        tx.businessName.toLowerCase().includes(q) ||
        tx.branchName.toLowerCase().includes(q) ||
        tx.terminalCode.toLowerCase().includes(q) ||
        tx.cashierName.toLowerCase().includes(q)
      )
    })

    return [...matches].sort((a, b) => {
      if (sortBy === 'amount_desc') return b.amount - a.amount
      if (sortBy === 'amount_asc') return a.amount - b.amount
      return b.timestamp.localeCompare(a.timestamp)
    })
  }, [
    platformTransactions,
    merchantFilter,
    methodFilter,
    statusFilter,
    settlementFilter,
    dateFilter,
    sortBy,
    searchQuery,
  ])

  const filteredInvoices = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const matches = platformInvoices.filter((inv) => {
      if (merchantFilter !== 'All' && inv.businessId !== merchantFilter) return false
      if (invoiceStatusFilter !== 'All' && inv.status !== invoiceStatusFilter) return false
      if (!q) return true
      return (
        inv.id.toLowerCase().includes(q) ||
        inv.businessName.toLowerCase().includes(q) ||
        (inv.paymentMethod || '').toLowerCase().includes(q) ||
        (inv.notes || '').toLowerCase().includes(q)
      )
    })

    return [...matches].sort((a, b) => {
      if (sortBy === 'amount_desc') return b.amount - a.amount
      if (sortBy === 'amount_asc') return a.amount - b.amount
      return b.issuedAt.localeCompare(a.issuedAt)
    })
  }, [platformInvoices, merchantFilter, invoiceStatusFilter, sortBy, searchQuery])

  const activeItemsCount = activeTab === 'pos' ? filteredPos.length : filteredInvoices.length
  const safePage = Math.min(currentPage, Math.max(1, Math.ceil(activeItemsCount / pageSize)))
  const paginatedPos = filteredPos.slice((safePage - 1) * pageSize, safePage * pageSize)
  const paginatedInvoices = filteredInvoices.slice((safePage - 1) * pageSize, safePage * pageSize)

  // Accurate POS KPIs
  const validSales = filteredPos.filter((t) => t.status === 'Completed' || t.status === 'Flagged')
  const totalSalesAmount = validSales.reduce((s, t) => s + t.amount, 0)
  const completedCount = filteredPos.filter((t) => t.status === 'Completed').length
  const failedCount = filteredPos.filter((t) => t.status === 'Failed').length
  const refundedRows = filteredPos.filter((t) => t.status === 'Refunded')
  const refundedAmount = refundedRows.reduce((s, t) => s + t.amount, 0)
  const pendingSettlementRows = filteredPos.filter((t) => t.settlementStatus === 'Pending')
  const flaggedCount = filteredPos.filter((t) => t.status === 'Flagged').length
  const successRate =
    filteredPos.length > 0
      ? Math.round(((filteredPos.length - failedCount) / filteredPos.length) * 100)
      : 100

  // Accurate Subscription Payment KPIs
  const paidSubRows = filteredInvoices.filter((i) => i.status === 'Paid')
  const pendingSubRows = filteredInvoices.filter((i) => i.status === 'Pending')
  const overdueSubRows = filteredInvoices.filter((i) => i.status === 'Past Due')
  const paidSubTotal = paidSubRows.reduce((s, i) => s + i.amount, 0)
  const pendingSubTotal = pendingSubRows.reduce((s, i) => s + i.amount, 0)
  const overdueSubTotal = overdueSubRows.reduce((s, i) => s + i.amount, 0)
  const totalBillable = paidSubTotal + pendingSubTotal + overdueSubTotal
  const subCollectionRate =
    totalBillable > 0 ? Math.round((paidSubTotal / totalBillable) * 100) : 100

  const resetFilters = () => {
    setMerchantFilter('All')
    setMethodFilter('All')
    setStatusFilter('All')
    setSettlementFilter('All')
    setInvoiceStatusFilter('All')
    setDateFilter('all')
    setSearchQuery('')
    setCurrentPage(1)
  }

  const statusPill = (st: PlatformTxStatus) => {
    if (st === 'Completed') return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
    if (st === 'Refunded') return 'bg-sky-50 text-sky-800 border border-sky-200/80'
    if (st === 'Flagged') return 'bg-amber-50 text-amber-900 border border-amber-200/80'
    return 'bg-rose-50 text-rose-800 border border-rose-200/80'
  }

  const settlePill = (st: PlatformSettlementStatus) => {
    if (st === 'Settled') return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
    if (st === 'Pending') return 'bg-amber-50 text-amber-900 border border-amber-200/80'
    return 'bg-rose-50 text-rose-800 border border-rose-200/80'
  }

  const invoicePill = (st: PlatformInvoiceStatus) => {
    if (st === 'Paid') return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
    if (st === 'Pending') return 'bg-sky-50 text-sky-800 border border-sky-200/80'
    if (st === 'Past Due') return 'bg-amber-50 text-amber-900 border border-amber-200/80'
    return 'bg-app text-ink-muted border border-divider'
  }

  const handleExport = () => {
    if (activeTab === 'pos') {
      downloadCsvFile(`platform_pos_transactions_${new Date().toISOString().slice(0, 10)}.csv`, [
        ['Reference', 'Company', 'Branch', 'Terminal', 'Cashier', 'Method', 'Amount', 'Status', 'Settlement', 'Timestamp'],
        ...filteredPos.map((t) => [
          t.reference,
          t.businessName,
          t.branchName,
          t.terminalCode,
          t.cashierName,
          t.paymentMethod,
          t.amount,
          t.status,
          t.settlementStatus,
          t.timestamp,
        ]),
      ])
      setNotice(`Exported ${filteredPos.length} POS transactions to CSV.`)
      return
    }
    downloadCsvFile(`platform_subscription_payments_${new Date().toISOString().slice(0, 10)}.csv`, [
      ['Invoice ID', 'Company', 'Plan', 'Cycle', 'Method', 'Amount', 'Status', 'Issued', 'Due', 'Paid At'],
      ...filteredInvoices.map((inv) => [
        inv.id,
        inv.businessName,
        inv.planId,
        inv.billingCycle,
        inv.paymentMethod || '',
        inv.amount,
        inv.status,
        inv.issuedAt,
        inv.dueAt,
        inv.paidAt || '',
      ]),
    ])
    setNotice(`Exported ${filteredInvoices.length} subscription payments to CSV.`)
  }

  return (
    <div className="space-y-5 pb-10">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            Transactions
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Monitor merchant POS checkouts, gateway settlements, fraud flags, and SaaS subscription payments
          </p>
        </div>

        <button
          type="button"
          onClick={handleExport}
          className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer self-start sm:self-auto"
        >
          <DownloadIcon className="h-3.5 w-3.5 text-ink-muted" />
          <span>Export CSV</span>
        </button>
      </div>

      {notice && (
        <Alert variant="info" onDismiss={() => setNotice(null)} className="text-sm">
          {notice}
        </Alert>
      )}

      {/* Ledger Tab Switcher */}
      <div className="border-b border-divider flex items-center gap-1">
        {(
          [
            { id: 'pos', label: 'POS Sales', count: platformTransactions.length },
            { id: 'subscriptions', label: 'Subscription Payments', count: platformInvoices.length },
          ] as const
        ).map((tab) => {
          const active = activeTab === tab.id
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id)
                setCurrentPage(1)
              }}
              className={`inline-flex items-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold border-b-2 transition cursor-pointer ${
                active
                  ? 'border-primary text-primary'
                  : 'border-transparent text-ink-muted hover:text-ink hover:border-divider'
              }`}
            >
              <span>{tab.label}</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[10px] font-bold tabular-nums ${
                  active ? 'bg-selected text-primary' : 'bg-app text-ink-muted'
                }`}
              >
                {tab.count}
              </span>
            </button>
          )
        })}
      </div>

      {/* 4 Uniform KPI Cards (tab-aware & accurately computed) */}
      {activeTab === 'pos' ? (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
            <p className="text-sm sm:text-base font-bold text-black">Total Sales</p>
            <p className="mt-2 font-heading text-xl sm:text-2xl font-extrabold text-primary tabular-nums truncate">
              GHS {formatMoney(totalSalesAmount)}
            </p>
            <p className="mt-1 text-xs text-ink-muted tabular-nums">
              {validSales.length} approved sale{validSales.length === 1 ? '' : 's'}
            </p>
          </div>

          <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
            <p className="text-sm sm:text-base font-bold text-black">Success Rate</p>
            <p className="mt-2 font-heading text-xl sm:text-2xl font-extrabold text-emerald-700 tabular-nums">
              {successRate}%
            </p>
            <p className="mt-1 text-xs text-ink-muted tabular-nums">
              {completedCount} completed · {failedCount} failed
            </p>
          </div>

          <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
            <p className="text-sm sm:text-base font-bold text-black">Total Refunds</p>
            <p className="mt-2 font-heading text-xl sm:text-2xl font-extrabold text-ink tabular-nums truncate">
              GHS {formatMoney(refundedAmount)}
            </p>
            <p className="mt-1 text-xs text-ink-muted tabular-nums">
              {refundedRows.length} refunded sale{refundedRows.length === 1 ? '' : 's'}
            </p>
          </div>

          <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
            <p className="text-sm sm:text-base font-bold text-black">Pending &amp; Flagged</p>
            <p
              className={`mt-2 font-heading text-xl sm:text-2xl font-extrabold tabular-nums ${
                pendingSettlementRows.length + flaggedCount > 0 ? 'text-amber-800' : 'text-ink'
              }`}
            >
              {pendingSettlementRows.length + flaggedCount}
            </p>
            <p className="mt-1 text-xs text-ink-muted tabular-nums">
              {pendingSettlementRows.length} pending settle · {flaggedCount} flagged
            </p>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
            <p className="text-sm sm:text-base font-bold text-black">Total Revenue</p>
            <p className="mt-2 font-heading text-xl sm:text-2xl font-extrabold text-emerald-700 tabular-nums truncate">
              GHS {formatMoney(paidSubTotal)}
            </p>
            <p className="mt-1 text-xs text-ink-muted tabular-nums">
              {paidSubRows.length} paid invoices
            </p>
          </div>

          <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
            <p className="text-sm sm:text-base font-bold text-black">Pending</p>
            <p className="mt-2 font-heading text-xl sm:text-2xl font-extrabold text-ink tabular-nums truncate">
              GHS {formatMoney(pendingSubTotal)}
            </p>
            <p className="mt-1 text-xs text-ink-muted tabular-nums">
              {pendingSubRows.length} awaiting payment
            </p>
          </div>

          <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
            <p className="text-sm sm:text-base font-bold text-black">Unpaid Balance</p>
            <p
              className={`mt-2 font-heading text-xl sm:text-2xl font-extrabold tabular-nums truncate ${
                overdueSubTotal > 0 ? 'text-amber-800' : 'text-ink'
              }`}
            >
              GHS {formatMoney(overdueSubTotal)}
            </p>
            <p className="mt-1 text-xs text-ink-muted tabular-nums">
              {overdueSubRows.length} past due
            </p>
          </div>

          <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
            <p className="text-sm sm:text-base font-bold text-black">Collection Rate</p>
            <p className="mt-2 font-heading text-xl sm:text-2xl font-extrabold text-primary tabular-nums">
              {subCollectionRate}%
            </p>
            <p className="mt-1 text-xs text-ink-muted">Of billed invoices</p>
          </div>
        </div>
      )}

      {/* Main Ledger Card */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        {/* Toolbar */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-divider/80 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter by company"
              value={merchantFilter}
              onChange={(e) => {
                setMerchantFilter(e.target.value)
                setCurrentPage(1)
              }}
              className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
            >
              <option value="All">All Companies</option>
              {platformBusinesses.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>

            {activeTab === 'pos' ? (
              <>
                <select
                  aria-label="Filter by payment method"
                  value={methodFilter}
                  onChange={(e) => {
                    setMethodFilter(e.target.value as 'All' | PlatformTxPaymentMethod)
                    setCurrentPage(1)
                  }}
                  className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
                >
                  <option value="All">All Methods</option>
                  <option value="Cash">Cash</option>
                  <option value="Mobile Money">Mobile Money</option>
                  <option value="Card">Card</option>
                  <option value="Bank Transfer">Bank Transfer</option>
                </select>

                <select
                  aria-label="Filter by status"
                  value={statusFilter}
                  onChange={(e) => {
                    setStatusFilter(e.target.value as 'All' | PlatformTxStatus)
                    setCurrentPage(1)
                  }}
                  className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
                >
                  <option value="All">All Statuses</option>
                  <option value="Completed">Completed</option>
                  <option value="Refunded">Refunded</option>
                  <option value="Failed">Failed</option>
                  <option value="Flagged">Flagged</option>
                </select>

                <select
                  aria-label="Filter by settlement"
                  value={settlementFilter}
                  onChange={(e) => {
                    setSettlementFilter(e.target.value as 'All' | PlatformSettlementStatus)
                    setCurrentPage(1)
                  }}
                  className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
                >
                  <option value="All">All Settlements</option>
                  <option value="Settled">Settled</option>
                  <option value="Pending">Pending</option>
                  <option value="Failed">Failed</option>
                </select>

                <select
                  aria-label="Filter by date"
                  value={dateFilter}
                  onChange={(e) => {
                    setDateFilter(e.target.value as DateRangeFilter)
                    setCurrentPage(1)
                  }}
                  className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
                >
                  <option value="all">All Dates</option>
                  <option value="today">Today</option>
                  <option value="earlier">Earlier</option>
                </select>
              </>
            ) : (
              <select
                aria-label="Filter invoices by status"
                value={invoiceStatusFilter}
                onChange={(e) => {
                  setInvoiceStatusFilter(e.target.value as 'All' | PlatformInvoiceStatus)
                  setCurrentPage(1)
                }}
                className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
              >
                <option value="All">All Statuses</option>
                <option value="Paid">Paid</option>
                <option value="Pending">Pending</option>
                <option value="Past Due">Past Due</option>
                <option value="Void">Void</option>
              </select>
            )}

            <select
              aria-label="Sort transactions"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortOption)}
              className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
            >
              <option value="newest">Sort: Newest</option>
              <option value="amount_desc">Sort: Highest Amount</option>
              <option value="amount_asc">Sort: Lowest Amount</option>
            </select>

            {(hasPosFilters || invoiceStatusFilter !== 'All') && (
              <button
                type="button"
                onClick={resetFilters}
                className="h-8.5 rounded-lg px-2.5 text-xs font-semibold text-primary hover:bg-selected/40 transition cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          <div className="relative w-full xl:w-60">
            <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted" />
            <input
              type="text"
              placeholder={
                activeTab === 'pos' ? 'Search ref, terminal, cashier...' : 'Search invoice or company...'
              }
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setCurrentPage(1)
              }}
              className="h-8.5 w-full rounded-lg border border-divider bg-surface pl-8 pr-3 text-xs text-ink focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        {/* Table Body */}
        {activeTab === 'pos' ? (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[900px] text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  <th className="py-2.5 px-4">Reference</th>
                  <th className="py-2.5 px-3">Company &amp; Branch</th>
                  <th className="py-2.5 px-3">Terminal &amp; Cashier</th>
                  <th className="py-2.5 px-3">Method</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3">Settlement</th>
                  <th className="py-2.5 px-3 text-right">Amount</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider/60">
                {paginatedPos.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-xs text-ink-muted">
                      No POS transactions match the selected filters.
                    </td>
                  </tr>
                ) : (
                  paginatedPos.map((tx) => (
                    <tr key={tx.id} className="hover:bg-app/40 transition-colors">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setSelectedTxId(tx.id)}
                          className="font-mono font-semibold text-ink hover:text-primary hover:underline cursor-pointer text-left"
                        >
                          {tx.reference}
                        </button>
                        <div className="text-[11px] text-ink-muted tabular-nums">{tx.timestamp}</div>
                      </td>
                      <td className="py-3 px-3">
                        <Link
                          to={`/platform/businesses/${tx.businessId}`}
                          className="font-semibold text-ink hover:text-primary hover:underline"
                        >
                          {tx.businessName}
                        </Link>
                        <div className="text-[11px] text-ink-muted">{tx.branchName}</div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="font-mono text-xs text-ink">{tx.terminalCode}</div>
                        <div className="text-[11px] text-ink-muted">{tx.cashierName}</div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-ink">{tx.paymentMethod}</td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusPill(tx.status)}`}>
                          {tx.status}
                        </span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${settlePill(tx.settlementStatus)}`}>
                          {tx.settlementStatus}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-semibold text-ink tabular-nums whitespace-nowrap">
                        {tx.currency} {formatMoney(tx.amount)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => setSelectedTxId(tx.id)}
                            title="View transaction details"
                            aria-label={`View details for ${tx.reference}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-divider bg-surface text-ink-muted hover:text-primary hover:border-primary/40 hover:bg-selected/30 transition cursor-pointer"
                          >
                            <EyeIcon className="h-4 w-4" />
                          </button>
                          {tx.settlementStatus === 'Pending' && (
                            <button
                              type="button"
                              onClick={() => {
                                settlePlatformTransaction(tx.id)
                                setNotice(`Marked settlement complete for ${tx.reference}.`)
                              }}
                              title="Mark settled"
                              aria-label={`Mark ${tx.reference} settled`}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition cursor-pointer"
                            >
                              <CheckCircleIcon className="h-4 w-4" />
                            </button>
                          )}
                          {(tx.status === 'Completed' || tx.status === 'Flagged') && (
                            <button
                              type="button"
                              onClick={() => {
                                const nextFlag = tx.status !== 'Flagged'
                                flagPlatformTransaction(
                                  tx.id,
                                  nextFlag,
                                  nextFlag
                                    ? 'Manual Super Admin compliance review'
                                    : 'Cleared after Super Admin review',
                                )
                                setNotice(
                                  nextFlag
                                    ? `Flagged ${tx.reference} for review.`
                                    : `Cleared flag on ${tx.reference}.`,
                                )
                              }}
                              title={tx.status === 'Flagged' ? 'Clear flag' : 'Flag for review'}
                              aria-label={
                                tx.status === 'Flagged'
                                  ? `Clear flag on ${tx.reference}`
                                  : `Flag ${tx.reference}`
                              }
                              className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition cursor-pointer ${
                                tx.status === 'Flagged'
                                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
                                  : 'border-divider bg-surface text-ink-muted hover:text-amber-800 hover:border-amber-200 hover:bg-amber-50'
                              }`}
                            >
                              {tx.status === 'Flagged' ? (
                                <CheckCircleIcon className="h-4 w-4" />
                              ) : (
                                <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} aria-hidden="true">
                                  <path strokeLinecap="round" strokeLinejoin="round" d="M3 3v18m0-15h11l-1.5 4.5L14 15H3" />
                                </svg>
                              )}
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  <th className="py-2.5 px-4">Invoice</th>
                  <th className="py-2.5 px-3">Company</th>
                  <th className="py-2.5 px-3">Plan &amp; Cycle</th>
                  <th className="py-2.5 px-3">Method</th>
                  <th className="py-2.5 px-3">Due Date</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-3 text-right">Amount</th>
                  <th className="py-2.5 px-4 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider/60">
                {paginatedInvoices.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-10 text-center text-xs text-ink-muted">
                      No subscription payments match your filter.
                    </td>
                  </tr>
                ) : (
                  paginatedInvoices.map((inv) => (
                    <tr key={inv.id} className="hover:bg-app/40 transition-colors">
                      <td className="py-3 px-4">
                        <div className="font-mono font-semibold text-ink">{inv.id}</div>
                        {inv.notes && (
                          <div className="text-[11px] text-ink-muted truncate max-w-[200px]">
                            {inv.notes}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <Link
                          to={`/platform/businesses/${inv.businessId}`}
                          className="font-semibold text-ink hover:text-primary hover:underline"
                        >
                          {inv.businessName}
                        </Link>
                      </td>
                      <td className="py-3 px-3 capitalize text-ink whitespace-nowrap">
                        {inv.planId} ({inv.billingCycle})
                      </td>
                      <td className="py-3 px-3 text-ink whitespace-nowrap">
                        {inv.paymentMethod || '—'}
                      </td>
                      <td className="py-3 px-3 text-xs text-ink-muted tabular-nums whitespace-nowrap">
                        {inv.dueAt}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${invoicePill(inv.status)}`}>
                          {inv.status}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-right font-semibold text-ink tabular-nums whitespace-nowrap">
                        {inv.currency} {formatMoney(inv.amount)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <Link
                            to={`/platform/businesses/${inv.businessId}`}
                            title="View company"
                            aria-label={`View ${inv.businessName}`}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-divider bg-surface text-ink-muted hover:text-primary hover:border-primary/40 hover:bg-selected/30 transition"
                          >
                            <EyeIcon className="h-4 w-4" />
                          </Link>
                          {(inv.status === 'Pending' || inv.status === 'Past Due') && (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  markPlatformInvoicePaid(inv.id)
                                  setNotice(`Marked ${inv.id} Paid and activated ${inv.businessName}.`)
                                }}
                                title="Mark paid"
                                aria-label={`Mark ${inv.id} paid`}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition cursor-pointer"
                              >
                                <CheckCircleIcon className="h-4 w-4" />
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  voidPlatformInvoice(inv.id, 'Voided from Transactions')
                                  setNotice(`Voided invoice ${inv.id}.`)
                                }}
                                title="Void invoice"
                                aria-label={`Void ${inv.id}`}
                                className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-divider bg-surface text-ink-muted hover:text-rose-700 hover:border-rose-200 hover:bg-rose-50 transition cursor-pointer"
                              >
                                <XIcon className="h-4 w-4" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}

        {activeItemsCount > pageSize && (
          <TablePagination
            currentPage={safePage}
            totalItems={activeItemsCount}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={(s) => {
              setPageSize(s)
              setCurrentPage(1)
            }}
            itemLabel={activeTab === 'pos' ? 'transactions' : 'payments'}
          />
        )}
      </section>

      {/* Slide-Over Transaction Detail Drawer */}
      {selectedTx && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label={`Transaction ${selectedTx.reference}`}
        >
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-[1px]"
            onClick={() => setSelectedTxId(null)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-full max-w-md bg-surface h-full shadow-2xl border-l border-divider flex flex-col justify-between overflow-y-auto">
            <div className="p-5 sm:p-6 space-y-5">
              {/* Drawer Header */}
              <div className="flex items-start justify-between gap-3 pb-4 border-b border-divider">
                <div>
                  <p className="font-mono text-base font-bold text-ink">{selectedTx.reference}</p>
                  <p className="text-xs text-ink-muted mt-0.5 tabular-nums">{selectedTx.timestamp}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedTxId(null)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-divider text-ink-muted hover:text-ink hover:bg-app cursor-pointer"
                  aria-label="Close transaction details"
                >
                  <XIcon className="h-4 w-4" />
                </button>
              </div>

              {/* Status Pills */}
              <div className="flex flex-wrap items-center gap-2">
                <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusPill(selectedTx.status)}`}>
                  {selectedTx.status}
                </span>
                <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${settlePill(selectedTx.settlementStatus)}`}>
                  Settlement: {selectedTx.settlementStatus}
                </span>
              </div>

              {selectedTx.flagReason && (
                <Alert variant={selectedTx.status === 'Failed' ? 'danger' : 'warning'} className="text-xs">
                  <strong>Note:</strong> {selectedTx.flagReason}
                </Alert>
              )}

              {/* Financial Breakdown */}
              {(() => {
                const feePct = GATEWAY_FEE_PCT[selectedTx.paymentMethod]
                const feeAmt = Math.round(selectedTx.amount * (feePct / 100) * 100) / 100
                const netAmt = Math.max(0, selectedTx.amount - feeAmt)
                return (
                  <div className="rounded-xl border border-divider bg-app/50 p-4 space-y-2 text-xs">
                    <div className="flex justify-between">
                      <span className="text-ink-muted">Gross Amount</span>
                      <span className="font-semibold text-ink tabular-nums">
                        {selectedTx.currency} {formatMoney(selectedTx.amount)}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-ink-muted">Gateway Fee ({feePct}%)</span>
                      <span className="font-semibold text-ink tabular-nums">
                        -{selectedTx.currency} {formatMoney(feeAmt)}
                      </span>
                    </div>
                    <div className="flex justify-between pt-2 border-t border-divider text-sm">
                      <span className="font-bold text-black">Net Settlement</span>
                      <span className="font-heading font-extrabold text-primary tabular-nums">
                        {selectedTx.currency} {formatMoney(netAmt)}
                      </span>
                    </div>
                  </div>
                )
              })()}

              {/* Metadata */}
              <dl className="space-y-2.5 text-xs">
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-muted">Company</dt>
                  <dd className="font-semibold text-primary">
                    <Link
                      to={`/platform/businesses/${selectedTx.businessId}`}
                      onClick={() => setSelectedTxId(null)}
                      className="hover:underline"
                    >
                      {selectedTx.businessName}
                    </Link>
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-muted">Branch</dt>
                  <dd className="font-semibold text-ink">{selectedTx.branchName}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-muted">POS Terminal</dt>
                  <dd className="font-mono font-semibold text-ink">{selectedTx.terminalCode}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-muted">Cashier</dt>
                  <dd className="font-semibold text-ink">{selectedTx.cashierName}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-muted">Payment Method</dt>
                  <dd className="font-semibold text-ink">{selectedTx.paymentMethod}</dd>
                </div>
              </dl>
            </div>

            {/* Drawer Actions */}
            <div className="p-5 border-t border-divider bg-app/30 flex flex-wrap items-center justify-end gap-2">
              {selectedTx.settlementStatus === 'Pending' && (
                <button
                  type="button"
                  onClick={() => {
                    settlePlatformTransaction(selectedTx.id)
                    setNotice(`Marked settlement complete for ${selectedTx.reference}.`)
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-700 transition cursor-pointer"
                >
                  <CheckCircleIcon className="h-4 w-4" />
                  <span>Mark Settled</span>
                </button>
              )}
              {(selectedTx.status === 'Completed' || selectedTx.status === 'Flagged') && (
                <button
                  type="button"
                  onClick={() => {
                    const nextFlag = selectedTx.status !== 'Flagged'
                    flagPlatformTransaction(
                      selectedTx.id,
                      nextFlag,
                      nextFlag
                        ? 'Manual Super Admin compliance review'
                        : 'Cleared after Super Admin review',
                    )
                    setNotice(
                      nextFlag
                        ? `Flagged ${selectedTx.reference} for review.`
                        : `Cleared flag on ${selectedTx.reference}.`,
                    )
                  }}
                  className={`inline-flex h-9 items-center rounded-lg border px-3.5 text-xs font-semibold transition cursor-pointer ${
                    selectedTx.status === 'Flagged'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                      : 'border-amber-300 bg-amber-50 text-amber-900 hover:bg-amber-100'
                  }`}
                >
                  {selectedTx.status === 'Flagged' ? 'Clear Flag' : 'Flag for Review'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedTxId(null)}
                className="inline-flex h-9 items-center rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
              >
                Close
              </button>
            </div>
          </aside>
        </div>
      )}
    </div>
  )
}

export default PlatformTransactionsPage
