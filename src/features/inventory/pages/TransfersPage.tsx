import { useMemo, useState } from 'react'
import { useDemo } from '../../demo/context/useDemo'
import { createTransfer, advanceTransfer } from '../../demo/lib/operations'
import type { StockTransfer } from '../../demo/types'
import { canEditStock } from '../context/stockLedger'
import { Alert } from '../../../shared/ui/Alert'
import { TablePagination } from '../../../shared/ui/TablePagination'
import { ThumbnailImage } from '../../../shared/ui/ThumbnailImage'
import {
  AlertTriangleIcon,
  ArrowRightLeftIcon,
  CheckCircleIcon,
  PackageIcon,
  PlusIcon,
  SearchIcon,
  XIcon,
} from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'

type TransferStatus = StockTransfer['status']
type TransferTab = 'all' | 'transit' | 'completed' | 'shortfall'

export function TransfersPage() {
  const { session } = useAuth()
  return <TransfersWorkspace key={session?.activeBusiness.businessId} />
}

function TransfersWorkspace() {
  const { session } = useAuth()
  const branches = session?.activeBusiness.branches || []

  const { state, mutate } = useDemo()
  const transfers = state.transfers
  const productOptions = state.products.filter((p) => p.status === 'Active' && p.trackStock)
  const canEdit = Boolean(session && canEditStock(session.activeBusiness.role))
  const [transferError, setTransferError] = useState('')
  const [activeTab, setActiveTab] = useState<TransferTab>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(5)
  const [feedback, setFeedback] = useState<{ variant: 'success' | 'info' | 'danger'; message: string } | null>(
    null,
  )

  // New Transfer Modal
  const [showNewModal, setShowNewModal] = useState(false)
  const [fromBranch, setFromBranch] = useState(session?.activeBranch?.id || branches[0]?.id || '')
  const [toBranch, setToBranch] = useState(branches.find((b) => b.id !== (session?.activeBranch?.id || branches[0]?.id))?.id || '')
  const [productSku, setProductSku] = useState(productOptions[0]?.id || '')
  const [qty, setQty] = useState('3')

  // Receive Modal
  const [receivingTransfer, setReceivingTransfer] = useState<StockTransfer | null>(null)
  const [acceptedQty, setAcceptedQty] = useState('')

  const baseFiltered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return transfers.filter((t) => {
      if (!q) return true
      return (
        t.id.toLowerCase().includes(q) ||
        t.productName.toLowerCase().includes(q) ||
        t.fromBranch.toLowerCase().includes(q) ||
        t.toBranch.toLowerCase().includes(q)
      )
    })
  }, [transfers, searchQuery])

  const counts = useMemo(
    () => ({
      all: baseFiltered.length,
      transit: baseFiltered.filter((t) => t.status === 'Draft' || t.status === 'Dispatched').length,
      completed: baseFiltered.filter((t) => t.status === 'Received').length,
      shortfall: baseFiltered.filter((t) => t.status === 'Shortfall').length,
    }),
    [baseFiltered],
  )

  const visibleTransfers = useMemo(() => {
    if (activeTab === 'transit') {
      return baseFiltered.filter((t) => t.status === 'Draft' || t.status === 'Dispatched')
    }
    if (activeTab === 'completed') return baseFiltered.filter((t) => t.status === 'Received')
    if (activeTab === 'shortfall') return baseFiltered.filter((t) => t.status === 'Shortfall')
    return baseFiltered
  }, [baseFiltered, activeTab])

  const totalPages = Math.max(1, Math.ceil(visibleTransfers.length / pageSize))
  const safePage = Math.min(currentPage, totalPages)
  const paginated = visibleTransfers.slice((safePage - 1) * pageSize, safePage * pageSize)

  const handleCreateTransfer = (e: React.FormEvent) => {
    e.preventDefault()
    setTransferError('')
    const id = `TRF-${crypto.randomUUID().slice(0, 8).toUpperCase()}`
    try {
      mutate((current, actor) => createTransfer(current, { id, productId: productSku, fromBranchId: fromBranch, toBranchId: toBranch, quantity: Number(qty) }, actor, new Date().toISOString()))
      setShowNewModal(false)
      setFeedback({ variant: 'success', message: `Transfer ${id} created as Draft. Dispatch will remove stock from the source shop.` })
    } catch (err) { setTransferError(err instanceof Error ? err.message : 'Could not create transfer.') }
  }

  const handleDispatch = (trf: StockTransfer) => {
    try {
      mutate((current, actor) => advanceTransfer(current, trf.id, 'dispatch', actor, new Date().toISOString()))
      setFeedback({ variant: 'info', message: `${trf.id} dispatched: ${trf.dispatchedQty} units removed from ${trf.fromBranch} and held in transit.` })
    } catch (err) { setFeedback({ variant: 'danger', message: err instanceof Error ? err.message : 'Could not dispatch transfer.' }) }
  }

  const handleOpenReceive = (trf: StockTransfer) => {
    setTransferError('')
    setReceivingTransfer(trf)
    setAcceptedQty(String(trf.dispatchedQty))
  }

  const handleConfirmReceive = (e: React.FormEvent) => {
    e.preventDefault()
    if (!receivingTransfer) return
    setTransferError('')
    try {
      if (!acceptedQty.trim()) throw new Error('Enter the accepted quantity, including 0 if none arrived.')
      const accepted = Number(acceptedQty)
      mutate((current, actor) => advanceTransfer(current, receivingTransfer.id, 'receive', actor, new Date().toISOString(), accepted))
      setReceivingTransfer(null)
      setFeedback({ variant: 'success', message: `${receivingTransfer.id}: ${accepted} units added to ${receivingTransfer.toBranch}.${accepted < receivingTransfer.dispatchedQty ? ' Remaining units are held as a shortfall for review.' : ''}` })
    } catch (err) { setTransferError(err instanceof Error ? err.message : 'Could not receive transfer.') }
  }

  const handleResolveShortfall = (trf: StockTransfer) => {
    try {
      mutate((current, actor) => advanceTransfer(current, trf.id, 'writeoff', actor, new Date().toISOString()))
      setFeedback({ variant: 'success', message: `${trf.id}: shortfall written off. No additional stock was added to either shop.` })
    } catch (err) { setFeedback({ variant: 'danger', message: err instanceof Error ? err.message : 'Could not write off shortfall.' }) }
  }

  const tabTheme: Record<
    TransferTab,
    { card: string; headerBar: string; thead: string; row: string; activeTab: string; badge: string }
  > = {
    all: {
      card: 'border-primary/20 bg-surface',
      headerBar: 'bg-selected/55 border-primary/15',
      thead: 'bg-selected/85 text-primary border-primary/15',
      row: 'even:bg-selected/25 hover:bg-selected/55',
      activeTab: 'bg-primary text-on-primary shadow-xs',
      badge: 'bg-white/20 text-on-primary',
    },
    transit: {
      card: 'border-indigo-200/80 bg-surface',
      headerBar: 'bg-indigo-50/75 border-indigo-200/60',
      thead: 'bg-indigo-50 text-indigo-900 border-indigo-200/60',
      row: 'even:bg-indigo-50/35 hover:bg-indigo-50/70',
      activeTab: 'bg-indigo-600 text-white shadow-xs',
      badge: 'bg-white/20 text-white',
    },
    completed: {
      card: 'border-emerald-200/80 bg-surface',
      headerBar: 'bg-emerald-50/75 border-emerald-200/60',
      thead: 'bg-emerald-50 text-emerald-900 border-emerald-200/60',
      row: 'even:bg-emerald-50/35 hover:bg-emerald-50/70',
      activeTab: 'bg-emerald-600 text-white shadow-xs',
      badge: 'bg-white/20 text-white',
    },
    shortfall: {
      card: 'border-rose-200/80 bg-surface',
      headerBar: 'bg-rose-50/75 border-rose-200/60',
      thead: 'bg-rose-50 text-rose-900 border-rose-200/60',
      row: 'even:bg-rose-50/30 hover:bg-rose-50/65',
      activeTab: 'bg-rose-600 text-white shadow-xs',
      badge: 'bg-white/20 text-white',
    },
  }

  const theme = tabTheme[activeTab]

  const statusBadge = (status: TransferStatus) => {
    if (status === 'Received') return 'bg-emerald-100 text-emerald-800'
    if (status === 'Dispatched') return 'bg-indigo-100 text-indigo-800'
    if (status === 'Shortfall') return 'bg-rose-100 text-rose-800'
    return 'bg-slate-200 text-slate-700'
  }

  return (
    <div className="space-y-4 pb-8">
      <p className="text-sm text-ink-muted">Dispatch removes source stock. Receiving adds only accepted quantities to the destination. Shortfalls remain in transit until an authorised write-off.</p>
      {branches.length < 2 && <Alert variant="info">Transfers require access to two shops in this business.</Alert>}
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
      <div className="flex justify-end">
        <button
          type="button"
          disabled={!canEdit || branches.length < 2}
          onClick={() => { setTransferError(''); setShowNewModal(true) }}
          className="inline-flex items-center justify-center gap-1.5 h-9.5 sm:h-9 rounded-lg bg-primary px-4 text-xs sm:text-sm font-semibold text-on-primary shadow-2xs hover:bg-primary-hover transition cursor-pointer"
        >
          <PlusIcon className="h-4 w-4" />
          <span>New Transfer</span>
        </button>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        <div className="rounded-xl border border-divider/90 border-l-4 border-l-primary bg-surface p-3.5 sm:p-4 xl:p-5 shadow-2xs flex flex-col justify-between min-h-[92px] sm:min-h-[104px]">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs xl:text-sm">Transfers</span>
            <span className="flex h-7 w-7 xl:h-8 xl:w-8 shrink-0 items-center justify-center rounded-lg bg-selected border border-primary/25 text-primary">
              <ArrowRightLeftIcon className="h-3.5 w-3.5 xl:h-4 xl:w-4" />
            </span>
          </div>
          <span className="font-heading text-base sm:text-lg xl:text-xl font-bold text-ink tabular-nums">
            {counts.all}
          </span>
        </div>

        <div className="rounded-xl border border-divider/90 border-l-4 border-l-indigo-500 bg-surface p-3.5 sm:p-4 xl:p-5 shadow-2xs flex flex-col justify-between min-h-[92px] sm:min-h-[104px]">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs xl:text-sm">In Transit</span>
            <span className="flex h-7 w-7 xl:h-8 xl:w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 border border-indigo-200/80 text-indigo-700">
              <PackageIcon className="h-3.5 w-3.5 xl:h-4 xl:w-4" />
            </span>
          </div>
          <span className="font-heading text-base sm:text-lg xl:text-xl font-bold text-ink tabular-nums">
            {counts.transit}
          </span>
        </div>

        <div className="rounded-xl border border-divider/90 border-l-4 border-l-emerald-500 bg-surface p-3.5 sm:p-4 xl:p-5 shadow-2xs flex flex-col justify-between min-h-[92px] sm:min-h-[104px]">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs xl:text-sm">Completed</span>
            <span className="flex h-7 w-7 xl:h-8 xl:w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 border border-emerald-200/80 text-emerald-700">
              <CheckCircleIcon className="h-3.5 w-3.5 xl:h-4 xl:w-4" />
            </span>
          </div>
          <span className="font-heading text-base sm:text-lg xl:text-xl font-bold text-ink tabular-nums">
            {counts.completed}
          </span>
        </div>

        <div className="rounded-xl border border-divider/90 border-l-4 border-l-rose-500 bg-surface p-3.5 sm:p-4 xl:p-5 shadow-2xs flex flex-col justify-between min-h-[92px] sm:min-h-[104px]">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs xl:text-sm">Shortfalls</span>
            <span className="flex h-7 w-7 xl:h-8 xl:w-8 shrink-0 items-center justify-center rounded-lg bg-rose-50 border border-rose-200/80 text-rose-700">
              <AlertTriangleIcon className="h-3.5 w-3.5 xl:h-4 xl:w-4" />
            </span>
          </div>
          <span className="font-heading text-base sm:text-lg xl:text-xl font-bold text-rose-700 tabular-nums">
            {counts.shortfall}
          </span>
        </div>
      </div>

      {/* Transfers Table */}
      <div className={`rounded-xl border shadow-2xs overflow-hidden transition-colors ${theme.card}`}>
        <div
          className={`flex flex-col gap-2.5 border-b px-3 sm:px-4 py-3 xl:flex-row xl:items-center xl:justify-between transition-colors ${theme.headerBar}`}
        >
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {([
              ['all', 'All', counts.all],
              ['transit', 'In Transit', counts.transit],
              ['completed', 'Received', counts.completed],
              ['shortfall', 'Shortfalls', counts.shortfall],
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
              placeholder="Search transfers..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-9 sm:h-8.5 w-full rounded-lg border border-divider/80 bg-surface pl-8.5 pr-3 text-xs sm:text-sm text-ink placeholder:text-xs placeholder:text-ink-muted/70 focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        {/* Mobile Cards */}
        <div className="divide-y divide-divider/50 md:hidden">
          {paginated.map((trf) => (
            <div key={trf.id} className={`p-3.5 space-y-2 ${theme.row}`}>
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <ThumbnailImage src={trf.image} alt={trf.productName} className="h-9 w-9 shrink-0" />
                  <div className="min-w-0">
                    <div className="font-semibold text-ink text-sm truncate">{trf.productName}</div>
                    <div className="font-mono text-xs text-ink-muted">{trf.id}</div>
                  </div>
                </div>
                <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold shrink-0 ${statusBadge(trf.status)}`}>
                  {trf.status}
                </span>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-divider/40 text-xs">
                <span className="text-ink-muted truncate">
                  {trf.fromBranch} &rarr; {trf.toBranch} ({trf.dispatchedQty})
                  {trf.writtenOffQty > 0 && <span className="block text-xs text-amber-800">{trf.writtenOffQty} units written off</span>}
                </span>
                <div className="shrink-0">
                  {trf.status === 'Draft' && (
                    <button
                      type="button"
                      disabled={!canEdit}
                      onClick={() => handleDispatch(trf)}
                      className="rounded-lg bg-primary px-2.5 py-1 text-xs font-semibold text-on-primary cursor-pointer"
                    >
                      Dispatch
                    </button>
                  )}
                  {trf.status === 'Dispatched' && (
                    <button
                      type="button"
                      disabled={!canEdit}
                      onClick={() => handleOpenReceive(trf)}
                      className="rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-semibold text-white cursor-pointer"
                    >
                      Receive
                    </button>
                  )}
                  {trf.status === 'Shortfall' && (
                    <button
                      type="button"
                      disabled={!canEdit}
                      onClick={() => handleResolveShortfall(trf)}
                      className="rounded-lg bg-rose-600 px-2.5 py-1 text-xs font-semibold text-white cursor-pointer"
                    >
                      Write off shortfall
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-sm">
            <thead>
              <tr className={`border-b uppercase tracking-wider text-[11px] font-bold ${theme.thead}`}>
                <th className="py-3 px-4 font-bold">Item</th>
                <th className="py-3 px-3 font-bold">Route</th>
                <th className="py-3 px-3 font-bold text-center">Qty</th>
                <th className="py-3 px-3 font-bold">Updated</th>
                <th className="py-3 px-3 font-bold text-right">Status</th>
                <th className="py-3 px-4 font-bold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/40">
              {paginated.map((trf) => (
                <tr key={trf.id} className={`transition-colors ${theme.row}`}>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-3">
                      <ThumbnailImage src={trf.image} alt={trf.productName} className="h-9 w-9 shrink-0" />
                      <div className="min-w-0">
                        <div className="font-semibold text-ink text-sm truncate max-w-[190px]">
                          {trf.productName}
                        </div>
                        <div className="font-mono text-xs text-ink-muted">{trf.id}</div>
                      </div>
                    </div>
                  </td>
                  <td className="py-3 px-3 text-sm text-ink whitespace-nowrap">
                    {trf.fromBranch} <span className="text-ink-muted">&rarr;</span> {trf.toBranch}
                  </td>
                  <td className="py-3 px-3 text-center font-bold text-ink tabular-nums whitespace-nowrap">
                    {trf.receivedQty !== null ? `${trf.receivedQty} / ${trf.dispatchedQty}` : trf.dispatchedQty}
                    {trf.writtenOffQty > 0 && <div className="text-xs font-normal text-amber-800">{trf.writtenOffQty} written off</div>}
                  </td>
                  <td className="py-3 px-3 text-xs text-ink-muted whitespace-nowrap">
                    {new Date(trf.updatedAt).toLocaleString('en-GB', { timeZone: session?.activeBusiness.timezone })}
                  </td>
                  <td className="py-3 px-3 text-right whitespace-nowrap">
                    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${statusBadge(trf.status)}`}>
                      {trf.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    {trf.status === 'Draft' && (
                      <button
                        type="button"
                        disabled={!canEdit}
                      onClick={() => handleDispatch(trf)}
                        className="h-8 rounded-lg bg-primary px-3 text-xs font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer"
                      >
                        Dispatch
                      </button>
                    )}
                    {trf.status === 'Dispatched' && (
                      <button
                        type="button"
                        disabled={!canEdit}
                      onClick={() => handleOpenReceive(trf)}
                        className="h-8 rounded-lg bg-emerald-600 px-3 text-xs font-semibold text-white hover:bg-emerald-700 transition cursor-pointer"
                      >
                        Receive
                      </button>
                    )}
                    {trf.status === 'Shortfall' && (
                      <button
                        type="button"
                        disabled={!canEdit}
                      onClick={() => handleResolveShortfall(trf)}
                        className="h-8 rounded-lg bg-rose-600 px-3 text-xs font-semibold text-white hover:bg-rose-700 transition cursor-pointer"
                      >
                        Write off shortfall
                      </button>
                    )}
                    {trf.status === 'Received' && (
                      <span className="text-xs text-ink-muted">Settled</span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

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
        />
      </div>

      {/* New Transfer Modal */}
      {showNewModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="fixed inset-0 bg-black/50 backdrop-blur-[2px]" onClick={() => setShowNewModal(false)} />
          <form
            onSubmit={handleCreateTransfer}
            className="relative z-10 w-full max-w-md rounded-2xl border border-divider bg-surface shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between border-b border-divider bg-selected/50 px-5 py-4">
              <h2 className="font-heading text-base font-bold text-ink">New Stock Transfer</h2>
              <button
                type="button"
                onClick={() => setShowNewModal(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-black/5 cursor-pointer"
              >
                <XIcon className="h-4.5 w-4.5" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              {transferError && <p role="alert" className="text-sm text-rose-700">{transferError}</p>}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">From Branch</label>
                  <select
                    value={fromBranch}
                    onChange={(e) => setFromBranch(e.target.value)}
                    className="h-9.5 w-full rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink focus:border-primary focus:outline-none"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">To Branch</label>
                  <select
                    value={toBranch}
                    onChange={(e) => setToBranch(e.target.value)}
                    className="h-9.5 w-full rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink focus:border-primary focus:outline-none"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink mb-1">Product</label>
                <select
                  value={productSku}
                  onChange={(e) => setProductSku(e.target.value)}
                  className="h-9.5 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
                >
                  {productOptions.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-ink mb-1">Quantity</label>
                <input
                  type="number"
                  min="1"
                  required
                  value={qty}
                  onChange={(e) => setQty(e.target.value)}
                  className="h-9.5 w-full rounded-lg border border-divider bg-surface px-3 text-sm font-bold text-ink focus:border-primary focus:outline-none"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowNewModal(false)}
                  className="h-9.5 rounded-lg border border-divider px-4 text-sm font-semibold text-ink hover:bg-app cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-9.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover cursor-pointer"
                >
                  Create Draft
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Receive Transfer Modal */}
      {receivingTransfer && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="fixed inset-0 bg-black/50 backdrop-blur-[2px]" onClick={() => setReceivingTransfer(null)} />
          <form
            onSubmit={handleConfirmReceive}
            className="relative z-10 w-full max-w-sm rounded-2xl border border-divider bg-surface shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between border-b border-divider bg-emerald-50/70 px-5 py-4">
              <h2 className="font-heading text-base font-bold text-ink">Receive {receivingTransfer.id}</h2>
              <button
                type="button"
                onClick={() => setReceivingTransfer(null)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-black/5 cursor-pointer"
              >
                <XIcon className="h-4.5 w-4.5" />
              </button>
            </div>
            <div className="p-5 space-y-4">
              {transferError && <p role="alert" className="text-sm text-rose-700">{transferError}</p>}
              <div className="text-sm font-semibold text-ink">{receivingTransfer.productName}</div>
              <div>
                <label className="block text-xs font-semibold text-ink mb-1">
                  Accepted Qty (Dispatched: {receivingTransfer.dispatchedQty})
                </label>
                <input
                  type="number"
                  min="0"
                  max={receivingTransfer.dispatchedQty}
                  required
                  value={acceptedQty}
                  onChange={(e) => setAcceptedQty(e.target.value)}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm font-bold text-ink focus:border-primary focus:outline-none"
                />
                <p className="text-[11px] text-ink-muted mt-1">
                  Entering less than dispatched automatically flags a shortfall exception.
                </p>
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setReceivingTransfer(null)}
                  className="h-9.5 rounded-lg border border-divider px-4 text-sm font-semibold text-ink hover:bg-app cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-9.5 rounded-lg bg-emerald-600 px-4 text-sm font-semibold text-white hover:bg-emerald-700 cursor-pointer"
                >
                  Confirm Receipt
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}

export default TransfersPage
