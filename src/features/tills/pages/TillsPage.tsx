import { useMemo, useState } from 'react'
import { Alert } from '../../../shared/ui/Alert'
import { TablePagination } from '../../../shared/ui/TablePagination'
import {
  AlertTriangleIcon,
  CheckCircleIcon,
  PlusIcon,
  RefreshCwIcon,
  SearchIcon,
  ShieldCheckIcon,
  StoreIcon,
  XIcon,
} from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { can } from '../../auth/lib/permissions'

type TillStatus = 'Online' | 'Offline' | 'Revoked'
type TillTab = 'all' | 'online' | 'exceptions'

interface TillDevice {
  id: string
  name: string
  code: string
  receiptPrefix: string
  branchId: string
  branchName: string
  status: TillStatus
  lastSync: string
  queuedEvents: number
  ackedToday: number
  authExpiry: string
  appVersion: string
  exceptionNote?: string
}

const INITIAL_TILLS: TillDevice[] = [
  {
    id: 'till_1',
    name: 'Osu Main Counter',
    code: 'OSU-TILL-01',
    receiptPrefix: 'REC-OSU-1',
    branchId: 'br_osu',
    branchName: 'Osu Flagship',
    status: 'Online',
    lastSync: '30s ago',
    queuedEvents: 0,
    ackedToday: 42,
    authExpiry: '14 Dec 2026',
    appVersion: 'v1.4.2',
  },
  {
    id: 'till_2',
    name: 'Osu Express Desk',
    code: 'OSU-TILL-02',
    receiptPrefix: 'REC-OSU-2',
    branchId: 'br_osu',
    branchName: 'Osu Flagship',
    status: 'Online',
    lastSync: '1m ago',
    queuedEvents: 0,
    ackedToday: 29,
    authExpiry: '14 Dec 2026',
    appVersion: 'v1.4.2',
  },
  {
    id: 'till_3',
    name: 'East Legon Checkout 1',
    code: 'EL-TILL-01',
    receiptPrefix: 'REC-EL-1',
    branchId: 'br_east_legon',
    branchName: 'East Legon Branch',
    status: 'Online',
    lastSync: '45s ago',
    queuedEvents: 0,
    ackedToday: 31,
    authExpiry: '14 Dec 2026',
    appVersion: 'v1.4.2',
  },
  {
    id: 'till_4',
    name: 'East Legon Checkout 2',
    code: 'EL-TILL-02',
    receiptPrefix: 'REC-EL-2',
    branchId: 'br_east_legon',
    branchName: 'East Legon Branch',
    status: 'Offline',
    lastSync: '18m ago',
    queuedEvents: 3,
    ackedToday: 14,
    authExpiry: '10 Dec 2026',
    appVersion: 'v1.4.1',
    exceptionNote: '3 offline cash sales queued locally while fibre router reconnects.',
  },
  {
    id: 'till_5',
    name: 'Osu Repairs Counter',
    code: 'OSU-TILL-03',
    receiptPrefix: 'REC-OSU-3',
    branchId: 'br_osu',
    branchName: 'Osu Flagship',
    status: 'Revoked',
    lastSync: '25 Nov',
    queuedEvents: 0,
    ackedToday: 0,
    authExpiry: 'Revoked',
    appVersion: 'v1.3.9',
  },
]

let tillSeq = 5

export function TillsPage() {
  const { session } = useAuth()
  return <TillsWorkspace key={`${session?.user.id}-${session?.activeBusiness.businessId}`} />
}

function TillsWorkspace() {
  const { session } = useAuth()
  const branches = session?.activeBusiness.branches || []
  const canManage = can(session?.activeBusiness.role, 'tills.manage')

  const [tills, setTills] = useState<TillDevice[]>(() => session?.activeBusiness.businessId === 'biz_apex_01' ? INITIAL_TILLS.filter((t) => branches.some((b) => b.id === t.branchId)) : [])
  const [branchFilter, setBranchFilter] = useState('all')
  const [activeTab, setActiveTab] = useState<TillTab>('all')
  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(5)
  const [syncingId, setSyncingId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{ variant: 'success' | 'info'; message: string } | null>(
    null,
  )

  // Enrol Till Modal
  const [showEnrolModal, setShowEnrolModal] = useState(false)
  const [newName, setNewName] = useState('')
  const [newBranchId, setNewBranchId] = useState(branches[0]?.id || 'br_osu')
  const [generatedToken, setGeneratedToken] = useState<string | null>(null)

  const baseFiltered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return tills.filter((t) => {
      if (branchFilter !== 'all' && t.branchId !== branchFilter) return false
      if (!q) return true
      return (
        t.name.toLowerCase().includes(q) ||
        t.code.toLowerCase().includes(q) ||
        t.branchName.toLowerCase().includes(q)
      )
    })
  }, [tills, branchFilter, searchQuery])

  const counts = useMemo(() => {
    const online = baseFiltered.filter((t) => t.status === 'Online').length
    const exceptions = baseFiltered.filter(
      (t) => t.status !== 'Online' || t.queuedEvents > 0,
    ).length
    return { all: baseFiltered.length, online, exceptions }
  }, [baseFiltered])

  const visibleTills = useMemo(() => {
    if (activeTab === 'online') return baseFiltered.filter((t) => t.status === 'Online')
    if (activeTab === 'exceptions') {
      return baseFiltered.filter((t) => t.status !== 'Online' || t.queuedEvents > 0)
    }
    return baseFiltered
  }, [baseFiltered, activeTab])

  const totalPages = Math.max(1, Math.ceil(visibleTills.length / pageSize))
  const safePage = Math.min(currentPage, totalPages)
  const paginatedTills = visibleTills.slice((safePage - 1) * pageSize, safePage * pageSize)

  const kpis = useMemo(() => {
    const total = baseFiltered.length
    const online = baseFiltered.filter((t) => t.status === 'Online').length
    const queued = baseFiltered.reduce((sum, t) => sum + t.queuedEvents, 0)
    const acked = baseFiltered.reduce((sum, t) => sum + t.ackedToday, 0)
    return { total, online, queued, acked }
  }, [baseFiltered])

  const handleForceSync = (till: TillDevice) => {
    if (till.status === 'Revoked' || !can(session?.activeBusiness.role, 'tills.view') || !branches.some((b) => b.id === till.branchId)) return
    setSyncingId(till.id)
    setTimeout(() => {
      setTills((prev) =>
        prev.map((t) =>
          t.id === till.id && t.status !== 'Revoked'
            ? {
                ...t,
                status: 'Online',
                lastSync: 'Just now',
                ackedToday: t.ackedToday + t.queuedEvents,
                queuedEvents: 0,
                exceptionNote: undefined,
              }
            : t,
        ),
      )
      setSyncingId(null)
      setFeedback({
        variant: 'success',
        message: `${till.code} synchronised cleanly. All queued events acknowledged.`,
      })
    }, 450)
  }

  const handleToggleRevoke = (till: TillDevice) => {
    if (!canManage || !branches.some((b) => b.id === till.branchId)) return
    const nextStatus: TillStatus = till.status === 'Revoked' ? 'Online' : 'Revoked'
    setTills((prev) =>
      prev.map((t) =>
        t.id === till.id
          ? {
              ...t,
              status: nextStatus,
              lastSync: nextStatus === 'Online' ? 'Just now' : t.lastSync,
              authExpiry: nextStatus === 'Online' ? '15 Dec 2026' : 'Revoked',
            }
          : t,
      ),
    )
    setFeedback({
      variant: 'info',
      message:
        nextStatus === 'Revoked'
          ? `${till.code} revoked. New offline checkouts blocked on reconnect.`
          : `${till.code} re-authorised with fresh offline token.`,
    })
  }

  const handleEnrolSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (!canManage || !branches.some((b) => b.id === newBranchId)) return
    if (!newName.trim()) return
    tillSeq += 1
    const branch = branches.find((b) => b.id === newBranchId)
    const prefix = (branch?.code || 'OSU-01').split('-')[0]
    const code = `${prefix}-TILL-0${tillSeq}`
    const token = `POS-${prefix}-${tillSeq}9X4-AUTH`

    const created: TillDevice = {
      id: `till_${tillSeq}`,
      name: newName.trim(),
      code,
      receiptPrefix: `REC-${prefix}-${tillSeq}`,
      branchId: branch?.id || 'br_osu',
      branchName: branch?.name || 'Osu Flagship',
      status: 'Online',
      lastSync: 'Just now',
      queuedEvents: 0,
      ackedToday: 0,
      authExpiry: '15 Dec 2026',
      appVersion: 'v1.4.2',
    }

    setTills((prev) => [created, ...prev])
    setGeneratedToken(token)
    setNewName('')
    setFeedback({
      variant: 'success',
      message: `Till ${code} enrolled for ${created.branchName}.`,
    })
  }

  const tabTheme: Record<
    TillTab,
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
    online: {
      card: 'border-emerald-200/80 bg-surface',
      headerBar: 'bg-emerald-50/75 border-emerald-200/60',
      thead: 'bg-emerald-50 text-emerald-900 border-emerald-200/60',
      row: 'even:bg-emerald-50/35 hover:bg-emerald-50/70',
      activeTab: 'bg-emerald-600 text-white shadow-xs',
      badge: 'bg-white/20 text-white',
    },
    exceptions: {
      card: 'border-amber-200/80 bg-surface',
      headerBar: 'bg-amber-50/75 border-amber-200/60',
      thead: 'bg-amber-50 text-amber-900 border-amber-200/60',
      row: 'even:bg-amber-50/35 hover:bg-amber-50/70',
      activeTab: 'bg-amber-600 text-white shadow-xs',
      badge: 'bg-white/20 text-white',
    },
  }

  const theme = tabTheme[activeTab]

  const statusPill = (status: TillStatus) => {
    if (status === 'Online') return { pill: 'bg-emerald-100/90 text-emerald-800', dot: 'bg-emerald-600' }
    if (status === 'Offline') return { pill: 'bg-amber-100/90 text-amber-900', dot: 'bg-amber-600' }
    return { pill: 'bg-rose-100/90 text-rose-800', dot: 'bg-rose-600' }
  }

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
      {!canManage && <Alert variant="info">You can review and retry sync for assigned-shop tills. Only the owner can enrol, revoke or re-authorise a till.</Alert>}

      {/* Simple Filter Toolbar */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2 min-w-0">
          <div className="relative flex items-center flex-1 sm:flex-none sm:w-48">
            <StoreIcon className="pointer-events-none absolute left-3 h-4 w-4 text-ink-muted shrink-0" />
            <select
              aria-label="Filter tills by branch"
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
            <svg
              className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-ink-muted"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          </div>
        </div>

        <button
          type="button"
          disabled={!canManage}
          onClick={() => {
            setGeneratedToken(null)
            setShowEnrolModal(true)
          }}
          className="inline-flex items-center justify-center gap-1.5 h-9.5 sm:h-9 rounded-lg bg-primary px-4 text-xs sm:text-sm font-semibold text-on-primary shadow-2xs hover:bg-primary-hover transition cursor-pointer whitespace-nowrap"
        >
          <PlusIcon className="h-4 w-4 shrink-0" />
          <span>Enrol Till</span>
        </button>
      </div>

      {/* 4 Dynamic KPI Cards */}
      <div className="grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        <div className="rounded-xl border border-divider/90 border-l-4 border-l-primary bg-surface p-3.5 sm:p-4 xl:p-5 shadow-2xs flex flex-col justify-between min-h-[92px] sm:min-h-[104px] min-w-0">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs xl:text-sm">
              Registered Tills
            </span>
            <span className="flex h-7 w-7 xl:h-8 xl:w-8 shrink-0 items-center justify-center rounded-lg bg-selected border border-primary/25 text-primary">
              <StoreIcon className="h-3.5 w-3.5 xl:h-4 xl:w-4" />
            </span>
          </div>
          <span className="font-heading text-base sm:text-lg xl:text-xl font-bold text-ink tabular-nums">
            {kpis.total}
          </span>
        </div>

        <div className="rounded-xl border border-divider/90 border-l-4 border-l-emerald-500 bg-surface p-3.5 sm:p-4 xl:p-5 shadow-2xs flex flex-col justify-between min-h-[92px] sm:min-h-[104px] min-w-0">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs xl:text-sm">
              Online
            </span>
            <span className="flex h-7 w-7 xl:h-8 xl:w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 border border-emerald-200/80 text-emerald-700">
              <CheckCircleIcon className="h-3.5 w-3.5 xl:h-4 xl:w-4" />
            </span>
          </div>
          <span className="font-heading text-base sm:text-lg xl:text-xl font-bold text-ink tabular-nums">
            {kpis.online} / {kpis.total}
          </span>
        </div>

        <div className="rounded-xl border border-divider/90 border-l-4 border-l-amber-500 bg-surface p-3.5 sm:p-4 xl:p-5 shadow-2xs flex flex-col justify-between min-h-[92px] sm:min-h-[104px] min-w-0">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs xl:text-sm">
              Offline Queue
            </span>
            <span className="flex h-7 w-7 xl:h-8 xl:w-8 shrink-0 items-center justify-center rounded-lg bg-amber-50 border border-amber-200/80 text-amber-700">
              <AlertTriangleIcon className="h-3.5 w-3.5 xl:h-4 xl:w-4" />
            </span>
          </div>
          <span className="font-heading text-base sm:text-lg xl:text-xl font-bold text-ink tabular-nums">
            {kpis.queued}
          </span>
        </div>

        <div className="rounded-xl border border-divider/90 border-l-4 border-l-indigo-500 bg-surface p-3.5 sm:p-4 xl:p-5 shadow-2xs flex flex-col justify-between min-h-[92px] sm:min-h-[104px] min-w-0">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs xl:text-sm">
              Synced Today
            </span>
            <span className="flex h-7 w-7 xl:h-8 xl:w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 border border-indigo-200/80 text-indigo-700">
              <RefreshCwIcon className="h-3.5 w-3.5 xl:h-4 xl:w-4" />
            </span>
          </div>
          <span className="font-heading text-base sm:text-lg xl:text-xl font-bold text-ink tabular-nums">
            {kpis.acked}
          </span>
        </div>
      </div>

      {/* Dynamic-Tinted Tills Table Card */}
      <div className={`rounded-xl border shadow-2xs overflow-hidden transition-colors ${theme.card}`}>
        <div
          className={`flex flex-col gap-2.5 border-b px-3 sm:px-4 py-3 xl:flex-row xl:items-center xl:justify-between transition-colors ${theme.headerBar}`}
        >
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar">
            {([
              ['all', 'All Tills', counts.all],
              ['online', 'Online', counts.online],
              ['exceptions', 'Attention', counts.exceptions],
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
              placeholder="Search tills..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-9 sm:h-8.5 w-full rounded-lg border border-divider/80 bg-surface pl-8.5 pr-3 text-xs sm:text-sm text-ink placeholder:text-xs placeholder:text-ink-muted/70 focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        {/* Mobile Cards */}
        <div className="divide-y divide-divider/50 md:hidden">
          {paginatedTills.map((till) => {
            const st = statusPill(till.status)
            return (
              <div key={till.id} className={`p-3.5 space-y-2.5 ${theme.row}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-ink text-sm truncate">{till.name}</div>
                    <div className="text-xs text-ink-muted font-mono mt-0.5">
                      {till.code} &middot; {till.branchName}
                    </div>
                  </div>
                  <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold shrink-0 ${st.pill}`}>
                    <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} />
                    {till.status}
                  </span>
                </div>

                {till.exceptionNote && (
                  <p className="rounded-lg bg-amber-50 border border-amber-200 px-2.5 py-1.5 text-xs text-amber-900">
                    {till.exceptionNote}
                  </p>
                )}

                <div className="flex items-center justify-between pt-2 border-t border-divider/40 text-xs">
                  <span className="text-ink-muted">
                    Sync: <strong className="text-ink">{till.lastSync}</strong> &middot; Queue:{' '}
                    <strong className="text-ink">{till.queuedEvents}</strong>
                  </span>
                  <div className="flex items-center gap-1.5">
                    {till.status !== 'Revoked' && (
                      <button
                        type="button"
                        onClick={() => handleForceSync(till)}
                        className="rounded-lg border border-divider bg-surface px-2.5 py-1 text-xs font-semibold text-ink hover:border-primary/40 cursor-pointer"
                      >
                        Sync
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => handleToggleRevoke(till)}
                            disabled={!canManage}
                      className="rounded-lg border border-divider bg-surface px-2.5 py-1 text-xs font-semibold text-ink-muted hover:text-rose-700 cursor-pointer"
                    >
                      {till.status === 'Revoked' ? 'Restore' : 'Revoke'}
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full min-w-[700px] text-left text-sm">
            <thead>
              <tr className={`border-b uppercase tracking-wider text-[11px] font-bold ${theme.thead}`}>
                <th className="py-3 px-4 font-bold">Till Device</th>
                <th className="py-3 px-3 font-bold">Branch</th>
                <th className="py-3 px-3 font-bold">Last Sync</th>
                <th className="py-3 px-3 font-bold text-center">Queue</th>
                <th className="py-3 px-3 font-bold">Auth Token</th>
                <th className="py-3 px-3 font-bold text-right">Status</th>
                <th className="py-3 px-4 font-bold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/40">
              {paginatedTills.map((till) => {
                const st = statusPill(till.status)
                return (
                  <tr key={till.id} className={`transition-colors ${theme.row}`}>
                    <td className="py-3 px-4">
                      <div className="font-semibold text-ink text-sm">{till.name}</div>
                      <div className="font-mono text-xs text-ink-muted mt-0.5">
                        {till.code} &middot; {till.appVersion}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-sm text-ink whitespace-nowrap">
                      {till.branchName}
                    </td>
                    <td className="py-3 px-3 text-sm text-ink-muted whitespace-nowrap">
                      {till.lastSync}
                    </td>
                    <td className="py-3 px-3 text-center whitespace-nowrap">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-bold tabular-nums ${
                          till.queuedEvents > 0
                            ? 'bg-amber-100 text-amber-900'
                            : 'bg-app text-ink-muted'
                        }`}
                      >
                        {till.queuedEvents}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-xs text-ink-muted whitespace-nowrap">
                      {till.authExpiry}
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold ${st.pill}`}>
                        <span className={`h-1.5 w-1.5 rounded-full ${st.dot}`} />
                        {till.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1.5">
                        {till.status !== 'Revoked' && (
                          <button
                            type="button"
                            onClick={() => handleForceSync(till)}
                            className="inline-flex h-8 items-center gap-1 rounded-lg border border-divider/80 bg-surface px-2.5 text-xs font-semibold text-ink hover:border-primary/40 hover:text-primary transition cursor-pointer"
                          >
                            <RefreshCwIcon
                              className={`h-3.5 w-3.5 ${syncingId === till.id ? 'animate-spin text-primary' : ''}`}
                            />
                            <span>Sync</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleToggleRevoke(till)}
                          disabled={!canManage}
                          className={`h-8 rounded-lg border px-2.5 text-xs font-semibold transition cursor-pointer ${
                            till.status === 'Revoked'
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                              : 'border-divider/80 bg-surface text-ink-muted hover:border-rose-300 hover:text-rose-700'
                          }`}
                        >
                          {till.status === 'Revoked' ? 'Restore' : 'Revoke'}
                        </button>
                      </div>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        <TablePagination
          currentPage={safePage}
          totalItems={visibleTills.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={(s) => {
            setPageSize(s)
            setCurrentPage(1)
          }}
          itemLabel="tills"
        />
      </div>

      {/* Enrol Till Modal */}
      {showEnrolModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="fixed inset-0 bg-black/50 backdrop-blur-[2px]" onClick={() => setShowEnrolModal(false)} />
          <div className="relative z-10 w-full max-w-md rounded-2xl border border-divider bg-surface shadow-2xl overflow-hidden">
            <div className="flex items-center justify-between border-b border-divider bg-selected/50 px-5 py-4">
              <h2 className="font-heading text-base font-bold text-ink">Enrol New Till</h2>
              <button
                type="button"
                onClick={() => setShowEnrolModal(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-black/5 cursor-pointer"
              >
                <XIcon className="h-4.5 w-4.5" />
              </button>
            </div>

            {generatedToken ? (
              <div className="p-5 space-y-4">
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-center space-y-2">
                  <ShieldCheckIcon className="h-8 w-8 text-emerald-700 mx-auto" />
                  <div className="text-xs font-semibold text-emerald-900">Device Enrolment Code</div>
                  <div className="font-mono text-lg font-extrabold tracking-wider text-ink bg-white rounded-lg py-2 border border-emerald-200">
                    {generatedToken}
                  </div>
                  <p className="text-xs text-emerald-800/80">
                    Enter this token on the desktop till app to bind it to the branch.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowEnrolModal(false)}
                  className="h-10 w-full rounded-lg bg-primary text-sm font-semibold text-on-primary hover:bg-primary-hover cursor-pointer"
                >
                  Done
                </button>
              </div>
            ) : (
              <form onSubmit={handleEnrolSubmit} className="p-5 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1.5">Till Name</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Osu Showroom Desk"
                    value={newName}
                    onChange={(e) => setNewName(e.target.value)}
                    className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1.5">Assign Branch</label>
                  <select
                    value={newBranchId}
                    onChange={(e) => setNewBranchId(e.target.value)}
                    className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.code})
                      </option>
                    ))}
                  </select>
                </div>
                <div className="flex justify-end gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowEnrolModal(false)}
                    className="h-9.5 rounded-lg border border-divider px-4 text-sm font-semibold text-ink hover:bg-app cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="h-9.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover cursor-pointer"
                  >
                    Generate Token
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export default TillsPage
