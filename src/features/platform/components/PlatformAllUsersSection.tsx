import { useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { extractErrorMessage } from '../../../shared/api/httpClient'
import { useAllPages, useDebouncedValue } from '../../../shared/hooks/useAllPages'
import { formatDateTime } from '../../../shared/lib/money'
import { Alert } from '../../../shared/ui/Alert'
import { TablePagination } from '../../../shared/ui/TablePagination'
import { SearchIcon } from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import {
  listPlatformUsers,
  togglePlatformUserStatus,
  type PlatformUser,
  type PlatformUserStatus,
} from '../api/platformUsersApi'

const ROLE_LABELS: Record<string, string> = {
  business_owner: 'Owner',
  branch_manager: 'Manager',
  cashier: 'Cashier',
  stock_keeper: 'Stock keeper',
  accountant: 'Accountant',
}

/** Every user across all businesses (`GET /superadmin/users`), with suspend/restore. */
export function PlatformAllUsersSection() {
  const { session, user: me } = useAuth()
  const token = session?.token || ''

  const [statusFilter, setStatusFilter] = useState<'all' | PlatformUserStatus>('all')
  const [searchInput, setSearchInput] = useState('')
  const search = useDebouncedValue(searchInput.trim(), 300)
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(10)
  const [notice, setNotice] = useState<string | null>(null)

  const [target, setTarget] = useState<PlatformUser | null>(null)
  const [reason, setReason] = useState('')
  const [saving, setSaving] = useState(false)
  const [toggleError, setToggleError] = useState<string | null>(null)

  const { items, loading, error, truncated, reload } = useAllPages<PlatformUser>(
    token ? `sa-users:${statusFilter}:${search}` : null,
    (cursor, signal) =>
      listPlatformUsers(token, {
        status: statusFilter === 'all' ? undefined : statusFilter,
        search: search || undefined,
        cursor,
        limit: 100,
        signal,
      }),
    'Unable to load users.',
  )

  const safePage = Math.min(currentPage, Math.max(1, Math.ceil(items.length / pageSize)))
  const paginated = items.slice((safePage - 1) * pageSize, safePage * pageSize)

  const close = () => {
    setTarget(null)
    setReason('')
    setToggleError(null)
  }

  const handleConfirm = async (event: FormEvent) => {
    event.preventDefault()
    if (!target || !reason.trim()) return
    setSaving(true)
    setToggleError(null)
    try {
      const updated = await togglePlatformUserStatus(token, target.id, reason)
      setNotice(`${updated.fullName} is now ${updated.status}.`)
      close()
      reload()
    } catch (cause) {
      setToggleError(extractErrorMessage(cause, 'Could not update the user.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <section className="rounded-xl border border-divider bg-surface overflow-hidden">
      <div className="px-4 sm:px-5 py-3.5 border-b border-divider/80 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="font-heading text-sm sm:text-base font-bold text-black">All Users</h2>
          <p className="text-xs text-ink-muted mt-0.5">Every account across all businesses</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Filter users by status"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as 'all' | PlatformUserStatus)
              setCurrentPage(1)
            }}
            className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
          >
            <option value="all">All Statuses</option>
            <option value="active">Active</option>
            <option value="suspended">Suspended</option>
          </select>
          <div className="relative w-full sm:w-64">
            <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted" />
            <input
              type="text"
              placeholder="Search name or email..."
              value={searchInput}
              onChange={(e) => {
                setSearchInput(e.target.value)
                setCurrentPage(1)
              }}
              className="h-8.5 w-full rounded-lg border border-divider bg-surface pl-8 pr-3 text-xs text-ink focus:border-primary focus:outline-none"
            />
          </div>
        </div>
      </div>

      {(notice || error || truncated) && (
        <div className="px-4 pt-3 space-y-2">
          {notice && (
            <Alert variant="success" onDismiss={() => setNotice(null)} className="text-sm">
              {notice}
            </Alert>
          )}
          {error && (
            <Alert variant="danger" className="text-sm">
              <span>{error}</span>{' '}
              <button type="button" onClick={reload} className="font-semibold underline cursor-pointer">
                Retry
              </button>
            </Alert>
          )}
          {truncated && (
            <Alert variant="warning" className="text-sm">
              Showing the first {items.length} users. Narrow the search to find others.
            </Alert>
          )}
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] text-left text-xs sm:text-sm">
          <thead>
            <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
              <th className="py-2.5 px-4">User</th>
              <th className="py-2.5 px-3">Businesses</th>
              <th className="py-2.5 px-3">MFA</th>
              <th className="py-2.5 px-3">Last Sign-in</th>
              <th className="py-2.5 px-3">Status</th>
              <th className="py-2.5 px-4 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-divider/60">
            {paginated.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-10 text-center text-xs text-ink-muted">
                  {loading ? 'Loading users…' : 'No users match your filter.'}
                </td>
              </tr>
            ) : (
              paginated.map((u) => (
                <tr key={u.id} className="hover:bg-app/40 transition-colors">
                  <td className="py-3 px-4">
                    <div className="font-semibold text-ink">{u.fullName}</div>
                    <div className="text-[11px] text-ink-muted">{u.email}</div>
                  </td>
                  <td className="py-3 px-3">
                    {u.memberships.length === 0 ? (
                      <span className="text-[11px] text-ink-muted">None</span>
                    ) : (
                      <ul className="space-y-0.5">
                        {u.memberships.slice(0, 3).map((m) => (
                          <li key={m.id} className="text-[11px]">
                            <Link
                              to={`/platform/businesses/${m.business.id}`}
                              className="font-semibold text-ink hover:text-primary hover:underline"
                            >
                              {m.business.name}
                            </Link>{' '}
                            <span className="text-ink-muted">· {ROLE_LABELS[m.role] || m.role}</span>
                          </li>
                        ))}
                        {u.memberships.length > 3 && (
                          <li className="text-[11px] text-ink-muted">+{u.memberships.length - 3} more</li>
                        )}
                      </ul>
                    )}
                  </td>
                  <td className="py-3 px-3 text-xs">
                    {u.mfaEnabled ? (
                      <span className="font-semibold text-emerald-700">On</span>
                    ) : (
                      <span className="text-ink-muted">Off</span>
                    )}
                  </td>
                  <td className="py-3 px-3 text-xs text-ink whitespace-nowrap">
                    {u.lastLoginAt ? formatDateTime(u.lastLoginAt) : 'Never signed in'}
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        u.status === 'active'
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                          : 'bg-rose-50 text-rose-800 border border-rose-200/80'
                      }`}
                    >
                      {u.status === 'active' ? 'Active' : 'Suspended'}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right whitespace-nowrap">
                    {u.id !== me?.id && (
                      <button
                        type="button"
                        onClick={() => setTarget(u)}
                        className={`text-xs font-semibold hover:underline cursor-pointer ${
                          u.status === 'suspended' ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {u.status === 'suspended' ? 'Restore' : 'Suspend'}
                      </button>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {items.length > pageSize && (
        <TablePagination
          currentPage={safePage}
          totalItems={items.length}
          pageSize={pageSize}
          onPageChange={setCurrentPage}
          onPageSizeChange={(s) => {
            setPageSize(s)
            setCurrentPage(1)
          }}
          itemLabel="users"
        />
      )}

      {target && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="toggle-user-title"
        >
          <form
            onSubmit={handleConfirm}
            className="w-full max-w-md rounded-2xl border border-divider bg-surface p-5 sm:p-6 shadow-xl space-y-4"
          >
            <div>
              <h2 id="toggle-user-title" className="font-heading text-base font-bold text-ink">
                {target.status === 'suspended' ? `Restore ${target.fullName}?` : `Suspend ${target.fullName}?`}
              </h2>
              <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                {target.status === 'suspended'
                  ? `${target.email} will be able to sign in again.`
                  : `${target.email} will be signed out everywhere and blocked from signing in.`}
              </p>
            </div>
            {toggleError && (
              <Alert variant="danger" className="text-xs">
                {toggleError}
              </Alert>
            )}
            <div className="space-y-1.5">
              <label htmlFor="toggle-user-reason" className="text-xs font-semibold text-ink">
                Reason *
              </label>
              <textarea
                id="toggle-user-reason"
                rows={3}
                required
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                className="w-full rounded-lg border border-divider bg-surface px-3 py-2 text-sm text-ink focus:border-primary focus:outline-none resize-none"
              />
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={close}
                disabled={saving}
                className="inline-flex h-9 items-center justify-center rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving || !reason.trim()}
                className={`inline-flex h-9 items-center justify-center rounded-lg px-4 text-xs font-semibold text-white transition cursor-pointer disabled:opacity-50 ${
                  target.status === 'suspended' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-rose-600 hover:bg-rose-700'
                }`}
              >
                {saving ? 'Saving...' : target.status === 'suspended' ? 'Restore User' : 'Suspend User'}
              </button>
            </div>
          </form>
        </div>
      )}
    </section>
  )
}
