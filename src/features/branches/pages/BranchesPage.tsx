import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { Alert } from '../../../shared/ui/Alert'
import { TablePagination } from '../../../shared/ui/TablePagination'
import {
  BuildingIcon,
  CheckCircleIcon,
  PlusIcon,
  SearchIcon,
  StoreIcon,
  UsersIcon,
  XIcon,
} from '../../../shared/ui/icons'

interface BranchRow {
  id: string
  name: string
  code: string
  city: string
  address: string
  manager: string
  tillsCount: number
  staffCount: number
  openShifts: number
  isHeadquarters: boolean
  status: 'Active' | 'Archived'
}

const PLAN_MAX_SHOPS = 3

const INITIAL_BRANCHES: BranchRow[] = [
  {
    id: 'br_osu',
    name: 'Osu Flagship',
    code: 'OSU-01',
    city: 'Accra',
    address: '42 Oxford Street, Osu',
    manager: 'Ama Boateng',
    tillsCount: 2,
    staffCount: 4,
    openShifts: 1,
    isHeadquarters: true,
    status: 'Active',
  },
  {
    id: 'br_east_legon',
    name: 'East Legon Branch',
    code: 'ELG-02',
    city: 'Accra',
    address: '18 Lagos Avenue, East Legon',
    manager: 'Emmanuel Tetteh',
    tillsCount: 2,
    staffCount: 3,
    openShifts: 0,
    isHeadquarters: false,
    status: 'Active',
  },
]

let brSeq = 3

export function BranchesPage() {
  const [branches, setBranches] = useState<BranchRow[]>(INITIAL_BRANCHES)
  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(5)
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'warning' | 'info'
    message: string
  } | null>(null)

  // Create / Edit Modal
  const [modalOpen, setModalOpen] = useState(false)
  const [editingId, setEditingId] = useState<string | null>(null)
  const [formName, setFormName] = useState('')
  const [formCode, setFormCode] = useState('')
  const [formCity, setFormCity] = useState('Accra')
  const [formAddress, setFormAddress] = useState('')
  const [formManager, setFormManager] = useState('')

  const activeCount = branches.filter((b) => b.status === 'Active').length
  const atCap = activeCount >= PLAN_MAX_SHOPS

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    if (!q) return branches
    return branches.filter(
      (b) =>
        b.name.toLowerCase().includes(q) ||
        b.code.toLowerCase().includes(q) ||
        b.city.toLowerCase().includes(q),
    )
  }, [branches, searchQuery])

  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize))
  const safePage = Math.min(currentPage, totalPages)
  const paginated = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  const totalTills = branches.reduce((s, b) => s + b.tillsCount, 0)
  const totalStaff = branches.reduce((s, b) => s + b.staffCount, 0)

  const openCreate = () => {
    if (atCap) {
      setFeedback({
        variant: 'warning',
        message: `Active shop cap reached (${activeCount}/${PLAN_MAX_SHOPS}). Upgrade your subscription plan to add more shops.`,
      })
      return
    }
    setEditingId(null)
    setFormName('')
    setFormCode('')
    setFormCity('Accra')
    setFormAddress('')
    setFormManager('')
    setModalOpen(true)
  }

  const openEdit = (br: BranchRow) => {
    setEditingId(br.id)
    setFormName(br.name)
    setFormCode(br.code)
    setFormCity(br.city)
    setFormAddress(br.address)
    setFormManager(br.manager)
    setModalOpen(true)
  }

  const handleSave = (e: React.FormEvent) => {
    e.preventDefault()
    if (!formName.trim()) return

    if (editingId) {
      setBranches((prev) =>
        prev.map((b) =>
          b.id === editingId
            ? {
                ...b,
                name: formName.trim(),
                code: formCode.trim().toUpperCase(),
                city: formCity.trim(),
                address: formAddress.trim(),
                manager: formManager.trim() || 'Unassigned',
              }
            : b,
        ),
      )
      setFeedback({ variant: 'success', message: `Updated ${formName.trim()}.` })
    } else {
      brSeq += 1
      const created: BranchRow = {
        id: `br_${brSeq}`,
        name: formName.trim(),
        code: formCode.trim().toUpperCase() || `BR-0${brSeq}`,
        city: formCity.trim() || 'Accra',
        address: formAddress.trim() || 'Accra Commercial Area',
        manager: formManager.trim() || 'Unassigned',
        tillsCount: 0,
        staffCount: 1,
        openShifts: 0,
        isHeadquarters: false,
        status: 'Active',
      }
      setBranches((prev) => [...prev, created])
      setFeedback({ variant: 'success', message: `Branch ${created.name} created.` })
    }
    setModalOpen(false)
  }

  const handleToggleArchive = (br: BranchRow) => {
    if (br.status === 'Active' && br.openShifts > 0) {
      setFeedback({
        variant: 'warning',
        message: `Cannot archive ${br.name}: close ${br.openShifts} open shift first.`,
      })
      return
    }
    if (br.status === 'Archived' && atCap) {
      setFeedback({
        variant: 'warning',
        message: `Cannot reactivate ${br.name}: plan limit (${PLAN_MAX_SHOPS} active shops) reached.`,
      })
      return
    }
    const next = br.status === 'Active' ? 'Archived' : 'Active'
    setBranches((prev) => prev.map((b) => (b.id === br.id ? { ...b, status: next } : b)))
    setFeedback({
      variant: 'info',
      message: `${br.name} ${next === 'Archived' ? 'archived (history preserved)' : 'reactivated'}.`,
    })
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

      {/* Simple Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex items-center gap-2 rounded-lg border border-divider/80 bg-surface px-3 py-1.5 text-xs font-medium text-ink-muted shadow-2xs">
          <span>Plan Capacity:</span>
          <strong className="text-ink tabular-nums">
            {activeCount} / {PLAN_MAX_SHOPS} shops
          </strong>
          {atCap && (
            <Link to="/subscriptions" className="font-semibold text-primary hover:underline">
              Upgrade &rarr;
            </Link>
          )}
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-1.5 h-9.5 sm:h-9 rounded-lg bg-primary px-4 text-xs sm:text-sm font-semibold text-on-primary shadow-2xs hover:bg-primary-hover transition cursor-pointer"
        >
          <PlusIcon className="h-4 w-4" />
          <span>Add Shop</span>
        </button>
      </div>

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-1 min-[360px]:grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
        <div className="rounded-xl border border-divider/90 border-l-4 border-l-primary bg-surface p-3.5 sm:p-4 xl:p-5 shadow-2xs flex flex-col justify-between min-h-[92px] sm:min-h-[104px]">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs xl:text-sm">Active Shops</span>
            <span className="flex h-7 w-7 xl:h-8 xl:w-8 shrink-0 items-center justify-center rounded-lg bg-selected border border-primary/25 text-primary">
              <StoreIcon className="h-3.5 w-3.5 xl:h-4 xl:w-4" />
            </span>
          </div>
          <span className="font-heading text-base sm:text-lg xl:text-xl font-bold text-ink tabular-nums">
            {activeCount} / {PLAN_MAX_SHOPS}
          </span>
        </div>

        <div className="rounded-xl border border-divider/90 border-l-4 border-l-emerald-500 bg-surface p-3.5 sm:p-4 xl:p-5 shadow-2xs flex flex-col justify-between min-h-[92px] sm:min-h-[104px]">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs xl:text-sm">Active Tills</span>
            <span className="flex h-7 w-7 xl:h-8 xl:w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-50 border border-emerald-200/80 text-emerald-700">
              <CheckCircleIcon className="h-3.5 w-3.5 xl:h-4 xl:w-4" />
            </span>
          </div>
          <span className="font-heading text-base sm:text-lg xl:text-xl font-bold text-ink tabular-nums">
            {totalTills}
          </span>
        </div>

        <div className="rounded-xl border border-divider/90 border-l-4 border-l-indigo-500 bg-surface p-3.5 sm:p-4 xl:p-5 shadow-2xs flex flex-col justify-between min-h-[92px] sm:min-h-[104px]">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs xl:text-sm">Assigned Staff</span>
            <span className="flex h-7 w-7 xl:h-8 xl:w-8 shrink-0 items-center justify-center rounded-lg bg-indigo-50 border border-indigo-200/80 text-indigo-700">
              <UsersIcon className="h-3.5 w-3.5 xl:h-4 xl:w-4" />
            </span>
          </div>
          <span className="font-heading text-base sm:text-lg xl:text-xl font-bold text-ink tabular-nums">
            {totalStaff}
          </span>
        </div>

        <div className="rounded-xl border border-divider/90 border-l-4 border-l-teal-500 bg-surface p-3.5 sm:p-4 xl:p-5 shadow-2xs flex flex-col justify-between min-h-[92px] sm:min-h-[104px]">
          <div className="flex items-start justify-between gap-2 text-ink-muted mb-2">
            <span className="font-bold uppercase tracking-wide text-[11px] sm:text-xs xl:text-sm">Plan Tier</span>
            <span className="flex h-7 w-7 xl:h-8 xl:w-8 shrink-0 items-center justify-center rounded-lg bg-teal-50 border border-teal-200/80 text-teal-700">
              <BuildingIcon className="h-3.5 w-3.5 xl:h-4 xl:w-4" />
            </span>
          </div>
          <span className="font-heading text-base sm:text-lg xl:text-xl font-bold text-ink">
            Growth
          </span>
        </div>
      </div>

      {/* Branches Table */}
      <div className="rounded-xl border border-primary/20 bg-surface shadow-2xs overflow-hidden">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between border-b border-primary/15 bg-selected/55 px-4 py-3">
          <h2 className="font-heading text-sm sm:text-base font-bold text-ink">
            Shops &amp; Branches ({filtered.length})
          </h2>
          <div className="relative flex items-center w-full sm:w-60">
            <SearchIcon className="pointer-events-none absolute left-3 h-3.5 w-3.5 text-ink-muted" />
            <input
              type="text"
              placeholder="Search branches..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-9 sm:h-8.5 w-full rounded-lg border border-divider/80 bg-surface pl-8.5 pr-3 text-xs sm:text-sm text-ink placeholder:text-xs placeholder:text-ink-muted/70 focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        {/* Mobile Cards */}
        <div className="divide-y divide-divider/50 md:hidden">
          {paginated.map((br) => (
            <div key={br.id} className="p-3.5 space-y-2 even:bg-selected/25">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-semibold text-ink text-sm flex items-center gap-1.5">
                    <span className="truncate">{br.name}</span>
                    {br.isHeadquarters && (
                      <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold text-primary">
                        HQ
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-ink-muted mt-0.5">{br.address}</div>
                </div>
                <span
                  className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold shrink-0 ${
                    br.status === 'Active'
                      ? 'bg-emerald-100 text-emerald-800'
                      : 'bg-slate-200 text-slate-700'
                  }`}
                >
                  {br.status}
                </span>
              </div>
              <div className="flex items-center justify-between pt-2 border-t border-divider/40 text-xs">
                <span className="text-ink-muted">
                  {br.manager} &middot; {br.tillsCount} tills
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openEdit(br)}
                    className="rounded-lg border border-divider bg-surface px-2.5 py-1 font-semibold text-ink cursor-pointer"
                  >
                    Edit
                  </button>
                  <button
                    type="button"
                    onClick={() => handleToggleArchive(br)}
                    className="rounded-lg border border-divider bg-surface px-2.5 py-1 font-semibold text-ink-muted cursor-pointer"
                  >
                    {br.status === 'Active' ? 'Archive' : 'Restore'}
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full min-w-[680px] text-left text-sm">
            <thead>
              <tr className="border-b border-primary/15 bg-selected/85 text-primary uppercase tracking-wider text-[11px] font-bold">
                <th className="py-3 px-4 font-bold">Branch</th>
                <th className="py-3 px-3 font-bold">Address</th>
                <th className="py-3 px-3 font-bold">Manager</th>
                <th className="py-3 px-3 font-bold text-center">Tills / Staff</th>
                <th className="py-3 px-3 font-bold text-right">Status</th>
                <th className="py-3 px-4 font-bold text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/40">
              {paginated.map((br) => (
                <tr key={br.id} className="even:bg-selected/25 hover:bg-selected/55 transition-colors">
                  <td className="py-3 px-4">
                    <div className="font-semibold text-ink text-sm flex items-center gap-1.5">
                      <span>{br.name}</span>
                      {br.isHeadquarters && (
                        <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-bold text-primary">
                          HQ
                        </span>
                      )}
                    </div>
                    <div className="font-mono text-xs text-ink-muted">{br.code}</div>
                  </td>
                  <td className="py-3 px-3 text-sm text-ink-muted">{br.address}</td>
                  <td className="py-3 px-3 text-sm font-medium text-ink whitespace-nowrap">{br.manager}</td>
                  <td className="py-3 px-3 text-center text-sm font-semibold text-ink tabular-nums whitespace-nowrap">
                    {br.tillsCount} / {br.staffCount}
                  </td>
                  <td className="py-3 px-3 text-right whitespace-nowrap">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                        br.status === 'Active'
                          ? 'bg-emerald-100 text-emerald-800'
                          : 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {br.status}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEdit(br)}
                        className="h-8 rounded-lg border border-divider/80 bg-surface px-2.5 text-xs font-semibold text-ink hover:border-primary/40 hover:text-primary transition cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleArchive(br)}
                        className="h-8 rounded-lg border border-divider/80 bg-surface px-2.5 text-xs font-semibold text-ink-muted hover:text-rose-700 transition cursor-pointer"
                      >
                        {br.status === 'Active' ? 'Archive' : 'Restore'}
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <TablePagination
          currentPage={safePage}
          totalItems={filtered.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={(s) => {
            setPageSize(s)
            setCurrentPage(1)
          }}
          itemLabel="branches"
        />
      </div>

      {/* Add / Edit Branch Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true">
          <div className="fixed inset-0 bg-black/50 backdrop-blur-[2px]" onClick={() => setModalOpen(false)} />
          <form
            onSubmit={handleSave}
            className="relative z-10 w-full max-w-md rounded-2xl border border-divider bg-surface shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between border-b border-divider bg-selected/50 px-5 py-4">
              <h2 className="font-heading text-base font-bold text-ink">
                {editingId ? 'Edit Branch' : 'Add New Shop'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="flex h-8 w-8 items-center justify-center rounded-lg text-ink-muted hover:bg-black/5 cursor-pointer"
              >
                <XIcon className="h-4.5 w-4.5" />
              </button>
            </div>
            <div className="p-5 space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-ink mb-1">Shop Name</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Kumasi Adum Branch"
                  value={formName}
                  onChange={(e) => setFormName(e.target.value)}
                  className="h-9.5 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">Branch Code</label>
                  <input
                    type="text"
                    required
                    placeholder="KUM-03"
                    value={formCode}
                    onChange={(e) => setFormCode(e.target.value)}
                    className="h-9.5 w-full rounded-lg border border-divider bg-surface px-3 font-mono text-xs text-ink focus:border-primary focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">City</label>
                  <input
                    type="text"
                    value={formCity}
                    onChange={(e) => setFormCity(e.target.value)}
                    className="h-9.5 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-ink mb-1">Street Address</label>
                <input
                  type="text"
                  required
                  placeholder="Prempeh II Street, Adum"
                  value={formAddress}
                  onChange={(e) => setFormAddress(e.target.value)}
                  className="h-9.5 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-ink mb-1">Branch Manager</label>
                <input
                  type="text"
                  placeholder="Manager name"
                  value={formManager}
                  onChange={(e) => setFormManager(e.target.value)}
                  className="h-9.5 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="h-9.5 rounded-lg border border-divider px-4 text-sm font-semibold text-ink hover:bg-app cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-9.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover cursor-pointer"
                >
                  {editingId ? 'Save' : 'Create Shop'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}

export default BranchesPage
