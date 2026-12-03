import { useMemo, useState } from 'react'
import { can } from '../../auth/lib/permissions'
import { downloadCsvFile } from '../../../shared/lib/exportUtils'
import { balanceExportRows, movementExportRows } from '../../../shared/lib/operationalExports'
import { Link, useLocation } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import type { StockBalanceRow } from '../../../app/context/workspaceDataDef'
import { Alert } from '../../../shared/ui/Alert'
import { TablePagination } from '../../../shared/ui/TablePagination'
import { ThumbnailImage } from '../../../shared/ui/ThumbnailImage'
import {
  AlertTriangleIcon,
  ArrowRightLeftIcon,
  BoxesIcon,
  CheckCircleIcon,
  PlusIcon,
  SearchIcon,
  StoreIcon,
} from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { formatMoney } from '../../sales/data/mockSales'

type InventoryTab = 'balances' | 'deliveries' | 'ledger' | 'alerts'

export function InventoryPage() {
  const location = useLocation()
  const navNotice = (location.state as { notice?: string } | null)?.notice || null

  const { session } = useAuth()
  const { balances, movements, deliveries } = useWorkspaceData()
  const branches = session?.activeBusiness.branches || []
  const currency = session?.activeBusiness.currency || 'GHS'

  const [branchFilter, setBranchFilter] = useState('all')
  const [activeTab, setActiveTab] = useState<InventoryTab>('balances')
  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(5)
  const [feedback, setFeedback] = useState<string | null>(navNotice)

  const filteredBalances = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return balances.filter((b) => {
      if (branchFilter !== 'all' && b.branchId !== branchFilter) return false
      if (!q) return true
      return b.productName.toLowerCase().includes(q) || b.sku.toLowerCase().includes(q)
    })
  }, [balances, branchFilter, searchQuery])

  const filteredAlerts = useMemo(
    () => filteredBalances.filter((b) => b.onHand <= b.reorder),
    [filteredBalances],
  )

  const filteredMovements = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return movements.filter((m) => {
      if (branchFilter !== 'all' && m.branchId !== branchFilter) return false
      if (!q) return true
      return (
        m.productName.toLowerCase().includes(q) ||
        m.sku.toLowerCase().includes(q) ||
        m.ref.toLowerCase().includes(q)
      )
    })
  }, [movements, branchFilter, searchQuery])

  const filteredDeliveries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return deliveries.filter((d) => {
      if (branchFilter !== 'all' && d.branchId !== branchFilter) return false
      if (!q) return true
      return (
        d.id.toLowerCase().includes(q) ||
        d.supplier.toLowerCase().includes(q) ||
        d.deliveryReference.toLowerCase().includes(q)
      )
    })
  }, [deliveries, branchFilter, searchQuery])

  const activeListCount =
    activeTab === 'balances'
      ? filteredBalances.length
      : activeTab === 'deliveries'
        ? filteredDeliveries.length
        : activeTab === 'ledger'
          ? filteredMovements.length
          : filteredAlerts.length

  const exportStock = () => {
    if (!can(session?.activeBusiness.role, 'export')) return
    const rows = activeTab === 'ledger' ? movementExportRows(filteredMovements) : balanceExportRows(activeTab === 'alerts' ? filteredAlerts : filteredBalances)
    downloadCsvFile(`stock_${activeTab}_${branchFilter}.csv`, rows)
    setFeedback(`Exported ${rows.length - 1} stock records matching the branch and search filters, across all pages.`)
  }

  const totalPages = Math.max(1, Math.ceil(activeListCount / pageSize))
  const safePage = Math.min(currentPage, totalPages)
  const start = (safePage - 1) * pageSize

  const paginatedBalances = filteredBalances.slice(start, start + pageSize)
  const paginatedDeliveries = filteredDeliveries.slice(start, start + pageSize)
  const paginatedAlerts = filteredAlerts.slice(start, start + pageSize)
  const paginatedMovements = filteredMovements.slice(start, start + pageSize)

  const kpis = useMemo(() => {
    const totalUnits = filteredBalances.reduce((s, b) => s + Math.max(0, b.onHand), 0)
    const lowCount = filteredBalances.filter((b) => b.onHand >= 0 && b.onHand <= b.reorder).length
    const negCount = filteredBalances.filter((b) => b.onHand < 0).length
    return { totalUnits, lowCount, negCount, movCount: filteredMovements.length }
  }, [filteredBalances, filteredMovements])

  const tabTheme: Record<
    InventoryTab,
    { card: string; headerBar: string; thead: string; row: string; activeTab: string; badge: string }
  > = {
    balances: {
      card: 'border-primary/20 bg-surface',
      headerBar: 'bg-selected/55 border-primary/15',
      thead: 'bg-selected/85 text-primary border-primary/15',
      row: 'even:bg-selected/25 hover:bg-selected/55',
      activeTab: 'bg-primary text-on-primary shadow-xs',
      badge: 'bg-white/20 text-on-primary',
    },
    deliveries: {
      card: 'border-emerald-200/80 bg-surface',
      headerBar: 'bg-emerald-50/75 border-emerald-200/60',
      thead: 'bg-emerald-50 text-emerald-900 border-emerald-200/60',
      row: 'even:bg-emerald-50/35 hover:bg-emerald-50/70',
      activeTab: 'bg-emerald-600 text-white shadow-xs',
      badge: 'bg-white/20 text-white',
    },
    ledger: {
      card: 'border-teal-200/80 bg-surface',
      headerBar: 'bg-teal-50/75 border-teal-200/60',
      thead: 'bg-teal-50 text-teal-900 border-teal-200/60',
      row: 'even:bg-teal-50/35 hover:bg-teal-50/70',
      activeTab: 'bg-teal-600 text-white shadow-xs',
      badge: 'bg-white/20 text-white',
    },
    alerts: {
      card: 'border-amber-200/80 bg-surface',
      headerBar: 'bg-amber-50/75 border-amber-200/60',
      thead: 'bg-amber-50 text-amber-900 border-amber-200/60',
      row: 'even:bg-amber-50/35 hover:bg-amber-50/70',
      activeTab: 'bg-amber-600 text-white shadow-xs',
      badge: 'bg-white/20 text-white',
    },
  }

  const theme = tabTheme[activeTab]

  const renderBalanceRows = (rows: StockBalanceRow[]) => (
    <>
      <div className="divide-y divide-divider/50 md:hidden">
        {rows.map((row) => (
          <div key={row.id} className={`p-3.5 space-y-2 ${theme.row}`}>
            <div className="flex items-start justify-between gap-2.5">
              <div className="flex items-center gap-2.5 min-w-0">
                <ThumbnailImage src={row.image} alt={row.productName} className="h-10 w-10 shrink-0" />
                <div className="min-w-0">
                  <div className="font-semibold text-ink text-sm truncate">{row.productName}</div>
                  <div className="text-xs text-ink-muted truncate">{row.branchName}</div>
                </div>
              </div>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums shrink-0 ${
                  row.onHand < 0
                    ? 'bg-rose-600 text-white'
                    : row.onHand <= row.reorder
                      ? 'bg-amber-100 text-amber-900'
                      : 'bg-emerald-100 text-emerald-800'
                }`}
              >
                {row.onHand} {row.unit || 'Each'}
              </span>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-divider/40 text-xs">
              <span className="text-ink-muted">Min: {row.reorder}</span>
              <div className="flex items-center gap-1.5">
                <Link
                  to={`/inventory/receive?item=${row.id}`}
                  className="rounded-lg border border-divider bg-surface px-2.5 py-1 font-semibold text-ink"
                >
                  Receive
                </Link>
                <Link
                  to={`/inventory/adjust?item=${row.id}`}
                  className="rounded-lg border border-divider bg-surface px-2.5 py-1 font-semibold text-ink-muted"
                >
                  Adjust
                </Link>
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="hidden md:block overflow-x-auto">
        <table className="w-full min-w-[680px] text-left text-sm">
          <thead>
            <tr className={`border-b uppercase tracking-wider text-[11px] font-bold ${theme.thead}`}>
              <th className="py-3 px-4 font-bold">Product</th>
              <th className="py-3 px-3 font-bold">Branch</th>
              <th className="py-3 px-3 font-bold text-center">On Hand</th>
              <th className="py-3 px-3 font-bold text-center">Reorder</th>
              <th className="py-3 px-3 font-bold text-right">Status</th>
              <th className="py-3 px-4 font-bold text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-divider/40">
            {rows.map((row) => (
              <tr key={row.id} className={`transition-colors ${theme.row}`}>
                <td className="py-3 px-4">
                  <div className="flex items-center gap-3">
                    <ThumbnailImage src={row.image} alt={row.productName} className="h-9 w-9 shrink-0" />
                    <div className="min-w-0">
                      <div className="font-semibold text-ink text-sm truncate max-w-[200px]">
                        {row.productName}
                      </div>
                      <div className="font-mono text-xs text-ink-muted">{row.sku}</div>
                    </div>
                  </div>
                </td>
                <td className="py-3 px-3 text-sm text-ink whitespace-nowrap">{row.branchName}</td>
                <td className="py-3 px-3 text-center font-heading text-sm font-extrabold tabular-nums">
                  <span className={row.onHand < 0 ? 'text-rose-700' : 'text-ink'}>{row.onHand}</span>
                </td>
                <td className="py-3 px-3 text-center text-sm text-ink-muted tabular-nums">
                  {row.reorder}
                </td>
                <td className="py-3 px-3 text-right whitespace-nowrap">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                      row.onHand < 0
                        ? 'bg-rose-100 text-rose-800'
                        : row.onHand <= row.reorder
                          ? 'bg-amber-100 text-amber-900'
                          : 'bg-emerald-100 text-emerald-800'
                    }`}
                  >
                    {row.onHand < 0 ? 'Negative' : row.onHand <= row.reorder ? 'Low Stock' : 'Healthy'}
                  </span>
                </td>
                <td className="py-3 px-4 text-right whitespace-nowrap">
                  <div className="inline-flex items-center gap-1.5">
                    <Link
                      to={`/inventory/receive?item=${row.id}`}
                      className="inline-flex h-8 items-center rounded-lg border border-divider/80 bg-surface px-2.5 text-xs font-semibold text-ink hover:border-primary/40 hover:text-primary transition"
                    >
                      Receive
                    </Link>
                    <Link
                      to={`/inventory/adjust?item=${row.id}`}
                      className="inline-flex h-8 items-center rounded-lg border border-divider/80 bg-surface px-2.5 text-xs font-semibold text-ink-muted hover:text-ink transition"
                    >
                      Adjust
                    </Link>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  )

  return (
    <div className="space-y-4 pb-8">
      {feedback && (
        <Alert variant="success" onDismiss={() => setFeedback(null)} className="shadow-2xs py-2.5 text-sm">
          {feedback}
        </Alert>
      )}

      {/* Simple Toolbar */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative flex items-center sm:w-48">
          <StoreIcon className="pointer-events-none absolute left-3 h-4 w-4 text-ink-muted shrink-0" />
          <select
            aria-label="Filter stock by branch"
            value={branchFilter}
            onChange={(e) => {
              setBranchFilter(e.target.value)
              setCurrentPage(1)
            }}
            className="h-9.5 sm:h-9 w-full appearance-none rounded-lg border border-divider/90 bg-surface pl-9 pr-7 text-xs sm:text-sm font-medium text-ink shadow-2xs focus:border-primary focus:outline-none cursor-pointer truncate"
          >
            <option value="all">All Branches</option>
            {branches.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
          <svg className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-ink-muted" fill="none" stroke="currentColor" viewBox="0 0 24 24">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
          </svg>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {activeTab !== 'deliveries' && can(session?.activeBusiness.role, 'export') && <button type="button" onClick={exportStock} className="rounded-lg border border-divider bg-surface px-3 py-2 text-sm font-medium">Export {activeTab === 'ledger' ? 'Movements' : 'Balances'} CSV</button>}
          <Link
            to="/inventory/adjust"
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 h-9.5 sm:h-9 rounded-lg border border-divider/90 bg-surface px-3.5 text-xs sm:text-sm font-medium text-ink shadow-2xs hover:border-primary/40 transition whitespace-nowrap"
          >
            <ArrowRightLeftIcon className="h-4 w-4 text-ink-muted" />
            <span>Adjust Stock</span>
          </Link>

          <Link
            to="/inventory/receive"
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 h-9.5 sm:h-9 rounded-lg bg-primary px-4 text-xs sm:text-sm font-semibold text-on-primary shadow-2xs hover:bg-primary-hover transition whitespace-nowrap"
          >
            <PlusIcon className="h-4 w-4" />
            <span>Receive Goods</span>
          </Link>
        </div>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        <div className="rounded-xl border border-divider/90 border-l-4 border-l-emerald-500 bg-surface p-3.5 sm:p-4 xl:p-5 shadow-2xs flex flex-col justify-between min-h-[92px] sm:min-h-[104px] min-w-0">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs xl:text-sm">On Hand</span>
            <span className="flex h-7 w-7 xl:h-8 xl:w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 border border-emerald-200/80 text-emerald-700">
              <BoxesIcon className="h-3.5 w-3.5 xl:h-4 xl:w-4" />
            </span>
          </div>
          <span className="font-heading text-base sm:text-lg xl:text-xl font-bold text-ink tabular-nums">
            {kpis.totalUnits} units
          </span>
        </div>

        <div className="rounded-xl border border-divider/90 border-l-4 border-l-amber-500 bg-surface p-3.5 sm:p-4 xl:p-5 shadow-2xs flex flex-col justify-between min-h-[92px] sm:min-h-[104px] min-w-0">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs xl:text-sm">Low Stock</span>
            <span className="flex h-7 w-7 xl:h-8 xl:w-8 shrink-0 items-center justify-center rounded-lg bg-amber-50 border border-amber-200/80 text-amber-700">
              <AlertTriangleIcon className="h-3.5 w-3.5 xl:h-4 xl:w-4" />
            </span>
          </div>
          <span className="font-heading text-base sm:text-lg xl:text-xl font-bold text-ink tabular-nums">
            {kpis.lowCount}
          </span>
        </div>

        <div className="rounded-xl border border-divider/90 border-l-4 border-l-rose-500 bg-surface p-3.5 sm:p-4 xl:p-5 shadow-2xs flex flex-col justify-between min-h-[92px] sm:min-h-[104px] min-w-0">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs xl:text-sm">Negative Stock</span>
            <span className="flex h-7 w-7 xl:h-8 xl:w-8 shrink-0 items-center justify-center rounded-lg bg-rose-50 border border-rose-200/80 text-rose-700">
              <AlertTriangleIcon className="h-3.5 w-3.5 xl:h-4 xl:w-4" />
            </span>
          </div>
          <span className="font-heading text-base sm:text-lg xl:text-xl font-bold text-rose-700 tabular-nums">
            {kpis.negCount}
          </span>
        </div>

        <div className="rounded-xl border border-divider/90 border-l-4 border-l-teal-500 bg-surface p-3.5 sm:p-4 xl:p-5 shadow-2xs flex flex-col justify-between min-h-[92px] sm:min-h-[104px] min-w-0">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs xl:text-sm">Movements</span>
            <span className="flex h-7 w-7 xl:h-8 xl:w-8 shrink-0 items-center justify-center rounded-lg bg-teal-50 border border-teal-200/80 text-teal-700">
              <CheckCircleIcon className="h-3.5 w-3.5 xl:h-4 xl:w-4" />
            </span>
          </div>
          <span className="font-heading text-base sm:text-lg xl:text-xl font-bold text-ink tabular-nums">
            {kpis.movCount}
          </span>
        </div>
      </div>

      {/* Main Dynamic-Tinted Inventory Table */}
      <div className={`rounded-xl border shadow-2xs overflow-hidden transition-colors ${theme.card}`}>
        <div
          className={`flex flex-col gap-2.5 border-b px-3 sm:px-4 py-3 xl:flex-row xl:items-center xl:justify-between transition-colors ${theme.headerBar}`}
        >
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {([
              ['balances', 'Balances', filteredBalances.length],
              ['deliveries', 'Deliveries (GRN)', filteredDeliveries.length],
              ['ledger', 'Ledger', filteredMovements.length],
              ['alerts', 'Alerts', filteredAlerts.length],
            ] as const).map(([key, label, count]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setActiveTab(key)
                  setCurrentPage(1)
                }}
                className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs sm:text-sm font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${
                  activeTab === key
                    ? tabTheme[key].activeTab
                    : 'bg-surface/80 text-ink-muted hover:bg-surface hover:text-ink border border-divider/60'
                }`}
              >
                <span>{label}</span>
                <span
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-bold leading-none ${
                    activeTab === key ? tabTheme[key].badge : 'bg-app text-ink-muted'
                  }`}
                >
                  {count}
                </span>
              </button>
            ))}
          </div>

          <div className="relative flex items-center w-full xl:w-60 shrink-0">
            <SearchIcon className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-ink-muted" />
            <input
              type="text"
              placeholder="Search stock..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-9 sm:h-8.5 w-full rounded-lg border border-divider/80 bg-surface pl-8.5 pr-3 text-xs sm:text-sm text-ink placeholder:text-xs placeholder:text-ink-muted/70 focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        {activeTab === 'balances' && renderBalanceRows(paginatedBalances)}
        {activeTab === 'alerts' && renderBalanceRows(paginatedAlerts)}

        {activeTab === 'deliveries' && (
          <div className="overflow-x-auto">
            {paginatedDeliveries.length === 0 ? (
              <div className="p-8 text-center text-sm text-ink-muted">
                No posted deliveries match this filter. Click <strong>Receive Goods</strong> to post a delivery.
              </div>
            ) : (
              <table className="w-full min-w-[660px] text-left text-sm">
                <thead>
                  <tr className={`border-b uppercase tracking-wider text-[11px] font-bold ${theme.thead}`}>
                    <th className="py-3 px-4 font-bold">GRN / Supplier</th>
                    <th className="py-3 px-3 font-bold">Branch</th>
                    <th className="py-3 px-3 font-bold text-center">Products / Units</th>
                    <th className="py-3 px-3 font-bold text-right">Total Cost</th>
                    <th className="py-3 px-4 font-bold text-right">Receipt</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider/40">
                  {paginatedDeliveries.map((del) => (
                    <tr key={del.id} className={`transition-colors ${theme.row}`}>
                      <td className="py-3 px-4">
                        <div className="font-mono text-xs font-bold text-ink">{del.id}</div>
                        <div className="text-sm font-semibold text-ink">{del.supplier}</div>
                        <div className="text-[11px] text-ink-muted">Ref: {del.deliveryReference}</div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="font-medium text-ink text-sm">{del.branchName}</div>
                        <div className="text-xs text-ink-muted">By {del.receivedBy}</div>
                      </td>
                      <td className="py-3 px-3 text-center whitespace-nowrap">
                        <span className="font-bold text-emerald-700 tabular-nums">+{del.totalUnits} units</span>
                        <div className="text-[11px] text-ink-muted">{del.lines.length} product{del.lines.length > 1 ? 's' : ''}</div>
                      </td>
                      <td className="py-3 px-3 text-right font-bold text-ink tabular-nums whitespace-nowrap">
                        {del.currency || currency} {formatMoney(del.totalCost)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <Link
                          to={`/inventory/deliveries/${del.id}`}
                          className="inline-flex items-center h-8 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-primary hover:bg-selected/50 transition"
                        >
                          View GRN →
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        )}

        {activeTab === 'ledger' && (
          <>
            <div className="divide-y divide-divider/50 md:hidden">
              {paginatedMovements.map((mov) => (
                <div key={mov.ref} className={`p-3.5 flex items-center justify-between gap-2.5 ${theme.row}`}>
                  <div className="flex items-center gap-2.5 min-w-0">
                    <ThumbnailImage src={mov.image} alt={mov.productName} className="h-9 w-9 shrink-0" />
                    <div className="min-w-0">
                      <div className="font-semibold text-ink text-sm truncate">{mov.productName}</div>
                      <div className="text-xs text-ink-muted truncate">
                        {mov.type} &middot; {mov.branchName}
                      </div>
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <div
                      className={`font-heading text-sm font-extrabold tabular-nums ${
                        mov.qtyChange > 0 ? 'text-emerald-700' : 'text-rose-700'
                      }`}
                    >
                      {mov.qtyChange > 0 ? `+${mov.qtyChange}` : mov.qtyChange}
                    </div>
                    <div className="text-[11px] text-ink-muted">Bal: {mov.balanceAfter}</div>
                  </div>
                </div>
              ))}
            </div>

            <div className="hidden md:block overflow-x-auto">
              <table className="w-full min-w-[660px] text-left text-sm">
                <thead>
                  <tr className={`border-b uppercase tracking-wider text-[11px] font-bold ${theme.thead}`}>
                    <th className="py-3 px-4 font-bold">Product</th>
                    <th className="py-3 px-3 font-bold">Branch</th>
                    <th className="py-3 px-3 font-bold">Type</th>
                    <th className="py-3 px-3 font-bold text-center">Change</th>
                    <th className="py-3 px-4 font-bold text-right">Balance</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-divider/40">
                  {paginatedMovements.map((mov) => (
                    <tr key={mov.ref} className={`transition-colors ${theme.row}`}>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          <ThumbnailImage src={mov.image} alt={mov.productName} className="h-9 w-9 shrink-0" />
                          <div className="min-w-0">
                            <div className="font-semibold text-ink text-sm truncate max-w-[200px]">
                              {mov.productName}
                            </div>
                            <div className="font-mono text-xs text-ink-muted">{mov.ref}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="font-medium text-ink text-sm">{mov.branchName}</div>
                        <div className="text-xs text-ink-muted">{mov.actor}</div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className="rounded-md bg-surface border border-divider/70 px-2 py-0.5 text-xs font-semibold text-ink">
                          {mov.type}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-center font-heading text-sm font-extrabold tabular-nums">
                        <span className={mov.qtyChange > 0 ? 'text-emerald-700' : 'text-rose-700'}>
                          {mov.qtyChange > 0 ? `+${mov.qtyChange}` : mov.qtyChange}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right font-semibold text-ink tabular-nums">
                        {mov.balanceAfter}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}

        <TablePagination
          currentPage={safePage}
          totalItems={activeListCount}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={(s) => {
            setPageSize(s)
            setCurrentPage(1)
          }}
          itemLabel={activeTab === 'ledger' ? 'movements' : 'items'}
        />
      </div>
    </div>
  )
}

export default InventoryPage
