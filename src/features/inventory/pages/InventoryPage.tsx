import { useMemo, useState } from 'react'
import { PRODUCT_IMAGES } from '../../../shared/lib/productImages'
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
  XIcon,
} from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'

type InventoryTab = 'balances' | 'ledger' | 'alerts'

interface StockBalanceRow {
  id: string
  productName: string
  sku: string
  image: string
  branchId: string
  branchName: string
  onHand: number
  reorder: number
  revision: number
}

interface StockMovementRow {
  ref: string
  productName: string
  sku: string
  image: string
  branchId: string
  branchName: string
  type: 'Received' | 'Sale' | 'Transfer' | 'Adjusted' | 'Damaged'
  qtyChange: number
  balanceAfter: number
  actor: string
  time: string
}

const INITIAL_BALANCES: StockBalanceRow[] = [
  { id: 'bal_1', productName: 'MacBook Pro 14" M3', sku: 'SKU-LPT-MBP14', image: PRODUCT_IMAGES.macbook, branchId: 'br_osu', branchName: 'Osu Flagship', onHand: 6, reorder: 5, revision: 14 },
  { id: 'bal_2', productName: 'Dell OptiPlex 7010 PC', sku: 'SKU-PC-OPT7010', image: PRODUCT_IMAGES.dellOptiplex, branchId: 'br_osu', branchName: 'Osu Flagship', onHand: 3, reorder: 6, revision: 11 },
  { id: 'bal_3', productName: 'RTX 4070 Gaming PC', sku: 'SKU-PC-RTX4070', image: PRODUCT_IMAGES.gamingPc, branchId: 'br_osu', branchName: 'Osu Flagship', onHand: -1, reorder: 4, revision: 9 },
  { id: 'bal_4', productName: 'Dell XPS 15 OLED', sku: 'SKU-LPT-XPS15', image: PRODUCT_IMAGES.dellXps, branchId: 'br_east_legon', branchName: 'East Legon Branch', onHand: 8, reorder: 5, revision: 7 },
  { id: 'bal_5', productName: 'ThinkPad X1 Carbon', sku: 'SKU-LPT-TPX1', image: PRODUCT_IMAGES.thinkpad, branchId: 'br_osu', branchName: 'Osu Flagship', onHand: 9, reorder: 5, revision: 12 },
  { id: 'bal_6', productName: 'Dell 27" 4K Monitor', sku: 'SKU-MON-U2723', image: PRODUCT_IMAGES.monitor4k, branchId: 'br_east_legon', branchName: 'East Legon Branch', onHand: 4, reorder: 8, revision: 6 },
  { id: 'bal_7', productName: 'Samsung 990 Pro 2TB SSD', sku: 'SKU-SSD-990P2T', image: PRODUCT_IMAGES.nvmeSsd, branchId: 'br_east_legon', branchName: 'East Legon Branch', onHand: 18, reorder: 10, revision: 19 },
  { id: 'bal_8', productName: 'Keychron K2 Keyboard', sku: 'SKU-KBD-K2PRO', image: PRODUCT_IMAGES.keyboard, branchId: 'br_osu', branchName: 'Osu Flagship', onHand: 14, reorder: 8, revision: 8 },
]

const INITIAL_MOVEMENTS: StockMovementRow[] = [
  { ref: 'MOV-0891', productName: 'MacBook Pro 14" M3', sku: 'SKU-LPT-MBP14', image: PRODUCT_IMAGES.macbook, branchId: 'br_osu', branchName: 'Osu Flagship', type: 'Received', qtyChange: 12, balanceAfter: 6, actor: 'Kofi Addo', time: '10:30 AM' },
  { ref: 'MOV-0890', productName: 'Dell OptiPlex 7010 PC', sku: 'SKU-PC-OPT7010', image: PRODUCT_IMAGES.dellOptiplex, branchId: 'br_osu', branchName: 'Osu Flagship', type: 'Sale', qtyChange: -2, balanceAfter: 3, actor: 'Till 01', time: '10:15 AM' },
  { ref: 'MOV-0889', productName: 'RTX 4070 Gaming PC', sku: 'SKU-PC-RTX4070', image: PRODUCT_IMAGES.gamingPc, branchId: 'br_osu', branchName: 'Osu Flagship', type: 'Sale', qtyChange: -1, balanceAfter: -1, actor: 'Till 01', time: '09:44 AM' },
  { ref: 'MOV-0888', productName: 'Dell 27" 4K Monitor', sku: 'SKU-MON-U2723', image: PRODUCT_IMAGES.monitor4k, branchId: 'br_east_legon', branchName: 'East Legon Branch', type: 'Transfer', qtyChange: 6, balanceAfter: 4, actor: 'Emmanuel T.', time: '09:20 AM' },
  { ref: 'MOV-0887', productName: 'Keychron K2 Keyboard', sku: 'SKU-KBD-K2PRO', image: PRODUCT_IMAGES.keyboard, branchId: 'br_osu', branchName: 'Osu Flagship', type: 'Damaged', qtyChange: -1, balanceAfter: 14, actor: 'Abena Osei', time: '08:50 AM' },
  { ref: 'MOV-0886', productName: 'Samsung 990 Pro 2TB SSD', sku: 'SKU-SSD-990P2T', image: PRODUCT_IMAGES.nvmeSsd, branchId: 'br_east_legon', branchName: 'East Legon Branch', type: 'Received', qtyChange: 20, balanceAfter: 18, actor: 'Kofi Addo', time: '08:10 AM' },
]

let movSeq = 891

export function InventoryPage() {
  const { session, user } = useAuth()
  const branches = session?.activeBusiness.branches || []

  const [balances, setBalances] = useState<StockBalanceRow[]>(INITIAL_BALANCES)
  const [movements, setMovements] = useState<StockMovementRow[]>(INITIAL_MOVEMENTS)
  const [branchFilter, setBranchFilter] = useState('all')
  const [activeTab, setActiveTab] = useState<InventoryTab>('balances')
  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(5)
  const [feedback, setFeedback] = useState<{ variant: 'success' | 'info'; message: string } | null>(
    null,
  )

  // Modal: Receive or Adjust
  const [modalMode, setModalMode] = useState<'receive' | 'adjust' | null>(null)
  const [selectedBalanceId, setSelectedBalanceId] = useState(INITIAL_BALANCES[0].id)
  const [qtyInput, setQtyInput] = useState('5')
  const [reasonInput, setReasonInput] = useState('Supplier delivery')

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

  const activeListCount =
    activeTab === 'balances'
      ? filteredBalances.length
      : activeTab === 'ledger'
        ? filteredMovements.length
        : filteredAlerts.length

  const totalPages = Math.max(1, Math.ceil(activeListCount / pageSize))
  const safePage = Math.min(currentPage, totalPages)
  const start = (safePage - 1) * pageSize

  const paginatedBalances = filteredBalances.slice(start, start + pageSize)
  const paginatedAlerts = filteredAlerts.slice(start, start + pageSize)
  const paginatedMovements = filteredMovements.slice(start, start + pageSize)

  const kpis = useMemo(() => {
    const totalUnits = filteredBalances.reduce((s, b) => s + Math.max(0, b.onHand), 0)
    const lowCount = filteredBalances.filter((b) => b.onHand >= 0 && b.onHand <= b.reorder).length
    const negCount = filteredBalances.filter((b) => b.onHand < 0).length
    return { totalUnits, lowCount, negCount, movCount: filteredMovements.length }
  }, [filteredBalances, filteredMovements])

  const handleOpenModal = (mode: 'receive' | 'adjust', rowId?: string) => {
    setModalMode(mode)
    setSelectedBalanceId(rowId || balances[0].id)
    setQtyInput(mode === 'receive' ? '5' : '-1')
    setReasonInput(mode === 'receive' ? 'Supplier Delivery' : 'Count Variance')
  }

  const handleSubmitMovement = (e: React.FormEvent) => {
    e.preventDefault()
    const target = balances.find((b) => b.id === selectedBalanceId)
    if (!target || !modalMode) return

    const parsed = Number.parseInt(qtyInput, 10)
    if (!parsed || Number.isNaN(parsed)) return
    const delta = modalMode === 'receive' ? Math.abs(parsed) : parsed

    const newBalance = target.onHand + delta
    movSeq += 1
    const ref = `MOV-0${movSeq}`

    setBalances((prev) =>
      prev.map((b) =>
        b.id === target.id ? { ...b, onHand: newBalance, revision: b.revision + 1 } : b,
      ),
    )

    const newMov: StockMovementRow = {
      ref,
      productName: target.productName,
      sku: target.sku,
      image: target.image,
      branchId: target.branchId,
      branchName: target.branchName,
      type:
        modalMode === 'receive'
          ? 'Received'
          : reasonInput === 'Damaged Stock'
            ? 'Damaged'
            : 'Adjusted',
      qtyChange: delta,
      balanceAfter: newBalance,
      actor: user?.fullName || 'Owner',
      time: 'Just now',
    }

    setMovements((prev) => [newMov, ...prev])
    setModalMode(null)
    setFeedback({
      variant: 'success',
      message: `${ref} posted: ${delta > 0 ? `+${delta}` : delta} ${target.productName} (${target.branchName}). New balance: ${newBalance}.`,
    })
  }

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
                {row.onHand} units
              </span>
            </div>
            <div className="flex items-center justify-between pt-2 border-t border-divider/40 text-xs">
              <span className="text-ink-muted">Min: {row.reorder}</span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => handleOpenModal('receive', row.id)}
                  className="rounded-lg border border-divider bg-surface px-2.5 py-1 font-semibold text-ink cursor-pointer"
                >
                  Receive
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenModal('adjust', row.id)}
                  className="rounded-lg border border-divider bg-surface px-2.5 py-1 font-semibold text-ink-muted cursor-pointer"
                >
                  Adjust
                </button>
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
                    <button
                      type="button"
                      onClick={() => handleOpenModal('receive', row.id)}
                      className="h-8 rounded-lg border border-divider/80 bg-surface px-2.5 text-xs font-semibold text-ink hover:border-primary/40 hover:text-primary transition cursor-pointer"
                    >
                      Receive
                    </button>
                    <button
                      type="button"
                      onClick={() => handleOpenModal('adjust', row.id)}
                      className="h-8 rounded-lg border border-divider/80 bg-surface px-2.5 text-xs font-semibold text-ink-muted hover:text-ink transition cursor-pointer"
                    >
                      Adjust
                    </button>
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
        <Alert
          variant={feedback.variant}
          onDismiss={() => setFeedback(null)}
          className="shadow-2xs py-2.5 text-sm"
        >
          {feedback.message}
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

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => handleOpenModal('adjust')}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 h-9.5 sm:h-9 rounded-lg border border-divider/90 bg-surface px-3.5 text-xs sm:text-sm font-medium text-ink shadow-2xs hover:border-primary/40 transition cursor-pointer whitespace-nowrap"
          >
            <ArrowRightLeftIcon className="h-4 w-4 text-ink-muted" />
            <span>Adjust Stock</span>
          </button>

          <button
            type="button"
            onClick={() => handleOpenModal('receive')}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 h-9.5 sm:h-9 rounded-lg bg-primary px-4 text-xs sm:text-sm font-semibold text-on-primary shadow-2xs hover:bg-primary-hover transition cursor-pointer whitespace-nowrap"
          >
            <PlusIcon className="h-4 w-4" />
            <span>Receive Goods</span>
          </button>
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

      {/* Receive / Adjust Stock Modal */}
      {modalMode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="fixed inset-0 bg-black/50 backdrop-blur-[2px]" onClick={() => setModalMode(null)} />
          <form
            onSubmit={handleSubmitMovement}
            className="relative z-10 w-full max-w-md rounded-2xl border border-divider bg-surface shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between border-b border-divider bg-selected/50 px-5 py-4">
              <h2 className="font-heading text-base font-bold text-ink">
                {modalMode === 'receive' ? 'Receive Delivery' : 'Stock Adjustment'}
              </h2>
              <button
                type="button"
                onClick={() => setModalMode(null)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-black/5 cursor-pointer"
              >
                <XIcon className="h-4.5 w-4.5" />
              </button>
            </div>

            <div className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-ink mb-1">Product &amp; Branch</label>
                <select
                  value={selectedBalanceId}
                  onChange={(e) => setSelectedBalanceId(e.target.value)}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
                >
                  {balances.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.productName} ({b.branchName} · {b.onHand})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink mb-1">
                  {modalMode === 'receive' ? 'Quantity Received' : 'Signed Adjustment (+/-)'}
                </label>
                <input
                  type="number"
                  required
                  value={qtyInput}
                  onChange={(e) => setQtyInput(e.target.value)}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm font-bold text-ink focus:border-primary focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink mb-1">Reason / Reference</label>
                {modalMode === 'adjust' ? (
                  <select
                    value={reasonInput}
                    onChange={(e) => setReasonInput(e.target.value)}
                    className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
                  >
                    <option value="Count Variance">Count Variance</option>
                    <option value="Damaged Stock">Damaged Stock</option>
                    <option value="Loss / Shrinkage">Loss / Shrinkage</option>
                    <option value="Correction">Correction</option>
                  </select>
                ) : (
                  <input
                    type="text"
                    value={reasonInput}
                    onChange={(e) => setReasonInput(e.target.value)}
                    placeholder="Supplier invoice or delivery note"
                    className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
                  />
                )}
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalMode(null)}
                  className="h-9.5 rounded-lg border border-divider px-4 text-sm font-semibold text-ink hover:bg-app cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-9.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover cursor-pointer"
                >
                  Post Entry
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}

export default InventoryPage
