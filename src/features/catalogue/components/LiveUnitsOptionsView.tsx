import { useEffect, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../../auth/context/useAuth'
import {
  archiveUnit,
  createUnit,
  listUnits,
  reactivateUnit,
  renameUnit,
  type CatalogueStatusFilter,
  type LiveUnit,
} from '../api/catalogueApi'
import { ApiError, extractErrorMessage } from '../../../shared/api/httpClient'
import { Alert } from '../../../shared/ui/Alert'
import { ArrowLeftIcon, CheckCircleIcon, PlusIcon } from '../../../shared/ui/icons'

export function LiveUnitsOptionsView() {
  const { session } = useAuth()
  const token = session?.token || ''
  const businessId = session?.activeBusiness.businessId || ''
  const role = session?.activeBusiness.role
  const isOwner = role === 'business_owner' || role === 'platform_operator'
  const canSeeArchived = role !== 'cashier'
  const isRestricted = Boolean(session?.subscription?.restricted)

  const [units, setUnits] = useState<LiveUnit[]>([])
  const [statusFilter, setStatusFilter] = useState<CatalogueStatusFilter>('active')
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [refreshTick, setRefreshTick] = useState(0)

  // Add unit
  const [newName, setNewName] = useState('')
  const [isAdding, setIsAdding] = useState(false)

  // Rename modal
  const [renameTarget, setRenameTarget] = useState<LiveUnit | null>(null)
  const [renameValue, setRenameValue] = useState('')
  const [renameError, setRenameError] = useState<string | null>(null)
  const [isRenaming, setIsRenaming] = useState(false)

  // Archive / reactivate modal
  const [statusTarget, setStatusTarget] = useState<{
    unit: LiveUnit
    mode: 'archive' | 'reactivate'
  } | null>(null)
  const [statusReason, setStatusReason] = useState('')
  const [statusError, setStatusError] = useState<string | null>(null)
  const [isUpdatingStatus, setIsUpdatingStatus] = useState(false)

  useEffect(() => {
    if (!token || !businessId) return
    const controller = new AbortController()
    let active = true

    ;(async () => {
      try {
        const res = await listUnits(token, businessId, {
          status: canSeeArchived ? statusFilter : 'active',
          limit: 100,
          signal: controller.signal,
        })
        if (!active) return
        setUnits(res.units)
        setError(null)
      } catch (err) {
        if (!active) return
        if (err instanceof DOMException && err.name === 'AbortError') return
        setError(extractErrorMessage(err, 'Could not load selling units.'))
      } finally {
        if (active) setIsLoading(false)
      }
    })()

    return () => {
      active = false
      controller.abort()
    }
  }, [token, businessId, canSeeArchived, statusFilter, refreshTick])

  const handleAddUnit = async (e: FormEvent) => {
    e.preventDefault()
    const trimmed = newName.trim()
    if (!trimmed) return
    if (trimmed.toLowerCase() === 'all') {
      setError('"All" is a reserved name.')
      return
    }
    setIsAdding(true)
    setError(null)
    try {
      const created = await createUnit(token, businessId, trimmed)
      setNewName('')
      setNotice(`Added selling unit "${created.name}".`)
      setIsLoading(true)
      setRefreshTick((n) => n + 1)
    } catch (err) {
      setError(extractErrorMessage(err, 'Could not create selling unit.'))
    } finally {
      setIsAdding(false)
    }
  }

  const handleRenameSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!renameTarget) return
    const trimmed = renameValue.trim()
    if (!trimmed) return
    if (typeof renameTarget.version !== 'number') {
      setRenameError('Missing version (If-Match). Refresh and try again.')
      return
    }
    setIsRenaming(true)
    setRenameError(null)
    try {
      const updated = await renameUnit(token, businessId, renameTarget.id, renameTarget.version, trimmed)
      setNotice(`Renamed unit to "${updated.name}".`)
      setRenameTarget(null)
      setIsLoading(true)
      setRefreshTick((n) => n + 1)
    } catch (err) {
      if (err instanceof ApiError && err.code === 'PRECONDITION_FAILED') {
        setRenameError('This unit was changed elsewhere. Refresh the page and try again.')
      } else {
        setRenameError(extractErrorMessage(err, 'Could not rename selling unit.'))
      }
    } finally {
      setIsRenaming(false)
    }
  }

  const handleStatusSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!statusTarget) return
    const reason = statusReason.trim()
    if (!reason) return
    setIsUpdatingStatus(true)
    setStatusError(null)
    try {
      if (statusTarget.mode === 'archive') {
        await archiveUnit(token, businessId, statusTarget.unit.id, reason)
        setNotice(`Archived selling unit "${statusTarget.unit.name}".`)
      } else {
        await reactivateUnit(token, businessId, statusTarget.unit.id, reason)
        setNotice(`Reactivated selling unit "${statusTarget.unit.name}".`)
      }
      setStatusTarget(null)
      setIsLoading(true)
      setRefreshTick((n) => n + 1)
    } catch (err) {
      setStatusError(extractErrorMessage(err, `Could not ${statusTarget.mode} selling unit.`))
    } finally {
      setIsUpdatingStatus(false)
    }
  }

  return (
    <div className="max-w-4xl space-y-5 pb-12">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <Link
            to="/catalogue"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition"
            aria-label="Back to catalogue"
          >
            <ArrowLeftIcon className="h-4 w-4" />
          </Link>
          <div>
            <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
              Selling Units
            </h1>
            <p className="text-xs text-ink-muted mt-0.5">
              Fixed whole-quantity labels (e.g. Each, Box, Bottle) used on products and receipts
            </p>
          </div>
        </div>

        <Link
          to="/catalogue/categories"
          className="inline-flex h-9 items-center rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app transition shrink-0"
        >
          Manage Categories &rarr;
        </Link>
      </div>

      <Alert variant="info" className="text-xs sm:text-sm">
        Units are labels for whole quantities: 2 Boxes means two boxes. Renaming a unit updates the
        label on products without converting stock balances or changing past receipts.
      </Alert>

      {notice && (
        <Alert variant="success" onDismiss={() => setNotice(null)} className="text-sm">
          {notice}
        </Alert>
      )}
      {error && (
        <Alert variant="danger" onDismiss={() => setError(null)} className="text-sm">
          {error}
        </Alert>
      )}

      {isOwner && !isRestricted && (
        <form
          onSubmit={handleAddUnit}
          className="rounded-xl border border-divider bg-surface p-4 flex flex-col sm:flex-row gap-2.5"
        >
          <input
            type="text"
            maxLength={60}
            value={newName}
            onChange={(e) => setNewName(e.target.value)}
            placeholder="New unit name (e.g. Box, Pack, Bottle, Carton)..."
            className="h-10 flex-1 rounded-lg border border-divider bg-surface px-3.5 text-sm text-ink focus:border-primary focus:outline-none"
          />
          <button
            type="submit"
            disabled={isAdding || !newName.trim()}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-primary px-4 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer disabled:opacity-50"
          >
            <PlusIcon className="h-4 w-4" />
            <span>{isAdding ? 'Adding...' : 'Add Unit'}</span>
          </button>
        </form>
      )}

      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-divider/80 flex items-center justify-between gap-2">
          <h2 className="font-heading text-sm font-bold text-black">
            Selling Units ({units.length})
          </h2>
          {canSeeArchived && (
            <select
              aria-label="Filter units by status"
              value={statusFilter}
              onChange={(e) => {
                setIsLoading(true)
                setStatusFilter(e.target.value as CatalogueStatusFilter)
              }}
              className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
            >
              <option value="active">Active Units</option>
              <option value="archived">Archived Units</option>
              <option value="all">All Units</option>
            </select>
          )}
        </div>

        {isLoading ? (
          <p className="py-10 text-center text-xs text-ink-muted">Loading selling units...</p>
        ) : units.length === 0 ? (
          <p className="py-10 text-center text-xs text-ink-muted">No selling units found.</p>
        ) : (
          <div className="divide-y divide-divider/60">
            {units.map((u) => {
              const status = u.status ?? 'active'
              return (
                <div
                  key={u.id}
                  className="px-4 sm:px-5 py-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-sm text-ink">{u.name}</span>
                      <span
                        className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize ${
                          status === 'active'
                            ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                            : 'bg-app text-ink-muted border border-divider'
                        }`}
                      >
                        {status}
                      </span>
                    </div>
                    {typeof u.productCount === 'number' && (
                      <p className="text-[11px] text-ink-muted mt-0.5">
                        Used by {u.productCount} active{' '}
                        {u.productCount === 1 ? 'product' : 'products'}
                      </p>
                    )}
                  </div>

                  {isOwner && !isRestricted && (
                    <div className="flex items-center gap-1.5">
                      {status === 'active' ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setRenameTarget(u)
                              setRenameValue(u.name)
                              setRenameError(null)
                            }}
                            className="inline-flex h-8 items-center rounded-lg border border-divider bg-surface px-2.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
                          >
                            Rename
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setStatusTarget({ unit: u, mode: 'archive' })
                              setStatusReason('')
                              setStatusError(null)
                            }}
                            className="inline-flex h-8 items-center rounded-lg border border-divider bg-surface px-2.5 text-xs font-semibold text-ink-muted hover:text-rose-700 hover:border-rose-200 hover:bg-rose-50 transition cursor-pointer"
                          >
                            Archive
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setStatusTarget({ unit: u, mode: 'reactivate' })
                            setStatusReason('')
                            setStatusError(null)
                          }}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-emerald-200 bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 transition cursor-pointer"
                        >
                          <CheckCircleIcon className="h-3.5 w-3.5" />
                          <span>Reactivate</span>
                        </button>
                      )}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )}
      </section>

      {/* Rename Modal */}
      {renameTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-2xl border border-divider bg-surface p-5 sm:p-6 shadow-xl space-y-4">
            <h2 className="font-heading text-base font-bold text-ink">Rename Selling Unit</h2>
            {renameError && (
              <Alert variant="danger" className="text-xs">
                {renameError}
              </Alert>
            )}
            <form onSubmit={handleRenameSubmit} className="space-y-4">
              <input
                type="text"
                required
                maxLength={60}
                value={renameValue}
                onChange={(e) => setRenameValue(e.target.value)}
                className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
              />
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setRenameTarget(null)}
                  className="inline-flex h-9 items-center rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isRenaming || !renameValue.trim()}
                  className="inline-flex h-9 items-center rounded-lg bg-primary px-4 text-xs font-semibold text-on-primary hover:bg-primary-hover cursor-pointer disabled:opacity-50"
                >
                  {isRenaming ? 'Saving...' : 'Save Name'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Archive / Reactivate Modal */}
      {statusTarget && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md rounded-2xl border border-divider bg-surface p-5 sm:p-6 shadow-xl space-y-4">
            <h2 className="font-heading text-base font-bold text-ink capitalize">
              {statusTarget.mode} &ldquo;{statusTarget.unit.name}&rdquo;?
            </h2>
            {statusError && (
              <Alert variant="danger" className="text-xs">
                {statusError}
              </Alert>
            )}
            <form onSubmit={handleStatusSubmit} className="space-y-4">
              <div className="space-y-1.5">
                <label htmlFor="unit-reason" className="text-xs font-semibold text-ink">
                  Reason *
                </label>
                <textarea
                  id="unit-reason"
                  rows={2}
                  required
                  maxLength={500}
                  value={statusReason}
                  onChange={(e) => setStatusReason(e.target.value)}
                  placeholder="e.g. No longer sold by the box"
                  className="w-full rounded-lg border border-divider bg-surface px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none resize-none"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setStatusTarget(null)}
                  className="inline-flex h-9 items-center rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isUpdatingStatus || !statusReason.trim()}
                  className={`inline-flex h-9 items-center rounded-lg px-4 text-xs font-semibold text-white cursor-pointer disabled:opacity-50 ${
                    statusTarget.mode === 'archive'
                      ? 'bg-rose-600 hover:bg-rose-700'
                      : 'bg-emerald-600 hover:bg-emerald-700'
                  }`}
                >
                  {isUpdatingStatus
                    ? 'Saving...'
                    : statusTarget.mode === 'archive'
                      ? 'Archive Unit'
                      : 'Reactivate Unit'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
