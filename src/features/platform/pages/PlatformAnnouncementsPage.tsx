import { useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { ApiError, extractErrorMessage } from '../../../shared/api/httpClient'
import { useAllPages, useDebouncedValue } from '../../../shared/hooks/useAllPages'
import { formatDateTime } from '../../../shared/lib/money'
import { Alert } from '../../../shared/ui/Alert'
import { CheckCircleIcon, EyeIcon, PlusIcon, SearchIcon, XIcon } from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import {
  ANNOUNCEMENT_AUDIENCE_LABELS,
  ANNOUNCEMENT_CATEGORY_LABELS,
  archiveAnnouncement,
  listAnnouncements,
  publishAnnouncement,
  type AnnouncementCategory,
  type AnnouncementStatus,
  type PlatformAnnouncement,
} from '../api/platformAnnouncementsApi'

const STATUS_LABELS: Record<AnnouncementStatus, string> = {
  draft: 'Draft',
  scheduled: 'Scheduled',
  published: 'Published',
  archived: 'Archived',
}

function whenLabel(ann: PlatformAnnouncement): string {
  if (ann.status === 'published' && ann.publishedAt) return `Sent ${formatDateTime(ann.publishedAt)}`
  if (ann.status === 'scheduled' && ann.publishAt) return `Scheduled for ${formatDateTime(ann.publishAt)}`
  if (ann.status === 'archived' && ann.archivedAt) return `Archived ${formatDateTime(ann.archivedAt)}`
  return `Created ${formatDateTime(ann.createdAt)}`
}

export function PlatformAnnouncementsPage() {
  const location = useLocation()
  const navNotice = (location.state as { notice?: string } | null)?.notice || null
  const { session } = useAuth()
  const token = session?.token || ''

  const [statusFilter, setStatusFilter] = useState<'All' | AnnouncementStatus>('All')
  const [categoryFilter, setCategoryFilter] = useState<'All' | AnnouncementCategory>('All')
  const [searchQuery, setSearchQuery] = useState('')
  const search = useDebouncedValue(searchQuery.trim(), 300)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(navNotice)
  const [actionError, setActionError] = useState<string | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)

  const {
    items: announcements,
    loading,
    error: loadError,
    truncated,
    reload,
  } = useAllPages<PlatformAnnouncement>(
    token ? `announcements:${statusFilter}:${search}` : null,
    (cursor, signal) =>
      listAnnouncements(token, {
        status: statusFilter === 'All' ? undefined : statusFilter,
        search: search || undefined,
        cursor,
        limit: 100,
        signal,
      }),
    'Unable to load announcements.',
  )

  const selectedAnnouncement = useMemo(
    () => (selectedId ? announcements.find((a) => a.id === selectedId) : undefined),
    [selectedId, announcements],
  )

  const hasFilters = statusFilter !== 'All' || categoryFilter !== 'All' || searchQuery.trim() !== ''

  const filtered = useMemo(
    () => announcements.filter((a) => categoryFilter === 'All' || a.category === categoryFilter),
    [announcements, categoryFilter],
  )

  const publishedCount = announcements.filter((a) => a.status === 'published').length
  const scheduledCount = announcements.filter((a) => a.status === 'scheduled').length
  const draftCount = announcements.filter((a) => a.status === 'draft').length

  const resetFilters = () => {
    setStatusFilter('All')
    setCategoryFilter('All')
    setSearchQuery('')
  }

  const runAction = async (ann: PlatformAnnouncement, action: 'publish' | 'archive') => {
    setBusyId(ann.id)
    setActionError(null)
    try {
      const updated =
        action === 'publish'
          ? await publishAnnouncement(token, ann.id, ann.version)
          : await archiveAnnouncement(token, ann.id, ann.version)
      setNotice(
        action === 'publish'
          ? `Published "${updated.title}" to ${updated.recipientCount} recipient${updated.recipientCount === 1 ? '' : 's'}.`
          : `Archived "${updated.title}".`,
      )
      reload()
    } catch (cause) {
      setActionError(
        cause instanceof ApiError && cause.status === 412
          ? 'This announcement was changed by someone else. The list has been reloaded.'
          : extractErrorMessage(cause, 'Could not update the announcement.'),
      )
      if (cause instanceof ApiError && cause.status === 412) reload()
    } finally {
      setBusyId(null)
    }
  }

  const statusPill = (st: AnnouncementStatus) => {
    if (st === 'published') return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
    if (st === 'scheduled') return 'bg-sky-50 text-sky-800 border border-sky-200/80'
    if (st === 'draft') return 'bg-amber-50 text-amber-900 border border-amber-200/80'
    return 'bg-app text-ink-muted border border-divider'
  }

  return (
    <div className="space-y-5 pb-10">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            Announcements
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Send POS updates, maintenance alerts, and billing notices to companies
          </p>
        </div>

        <Link
          to="/platform/announcements/new"
          className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-primary px-3.5 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition self-start sm:self-auto whitespace-nowrap"
        >
          <PlusIcon className="h-4 w-4" />
          <span>New Announcement</span>
        </Link>
      </div>

      {notice && (
        <Alert variant="success" onDismiss={() => setNotice(null)} className="text-sm">
          {notice}
        </Alert>
      )}
      {actionError && (
        <Alert variant="danger" onDismiss={() => setActionError(null)} className="text-sm">
          {actionError}
        </Alert>
      )}
      {loadError && (
        <Alert variant="danger" className="text-sm">
          <span>{loadError}</span>{' '}
          <button type="button" onClick={reload} className="font-semibold underline cursor-pointer">
            Retry
          </button>
        </Alert>
      )}
      {truncated && (
        <Alert variant="warning" className="text-sm">
          Showing the first {announcements.length} announcements. Search to find older ones.
        </Alert>
      )}

      {/* 4 Uniform KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm sm:text-base font-bold text-black">Total Notices</p>
          <p className="mt-2 font-heading text-xl sm:text-2xl font-extrabold text-ink tabular-nums">
            {announcements.length}
          </p>
          <p className="mt-1 text-xs text-ink-muted">{hasFilters ? 'Matching filters' : 'All broadcasts'}</p>
        </div>

        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm sm:text-base font-bold text-black">Published</p>
          <p className="mt-2 font-heading text-xl sm:text-2xl font-extrabold text-emerald-700 tabular-nums">
            {publishedCount}
          </p>
          <p className="mt-1 text-xs text-ink-muted">Sent to inboxes</p>
        </div>

        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm sm:text-base font-bold text-black">Scheduled</p>
          <p className="mt-2 font-heading text-xl sm:text-2xl font-extrabold text-sky-800 tabular-nums">
            {scheduledCount}
          </p>
          <p className="mt-1 text-xs text-ink-muted">Queued to send</p>
        </div>

        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm sm:text-base font-bold text-black">Drafts</p>
          <p className="mt-2 font-heading text-xl sm:text-2xl font-extrabold text-amber-800 tabular-nums">
            {draftCount}
          </p>
          <p className="mt-1 text-xs text-ink-muted">Not sent yet</p>
        </div>
      </div>

      {/* Filter Bar + Broadcast List */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-divider/80 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter announcements by status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'All' | AnnouncementStatus)}
              className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
            >
              <option value="All">All Statuses</option>
              <option value="draft">Draft</option>
              <option value="scheduled">Scheduled</option>
              <option value="published">Published</option>
              <option value="archived">Archived</option>
            </select>

            <select
              aria-label="Filter announcements by category"
              value={categoryFilter}
              onChange={(e) =>
                setCategoryFilter(e.target.value as 'All' | AnnouncementCategory)
              }
              className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
            >
              <option value="All">All Categories</option>
              {(Object.keys(ANNOUNCEMENT_CATEGORY_LABELS) as AnnouncementCategory[]).map((key) => (
                <option key={key} value={key}>
                  {ANNOUNCEMENT_CATEGORY_LABELS[key]}
                </option>
              ))}
            </select>

            {hasFilters && (
              <button
                type="button"
                onClick={resetFilters}
                className="h-8.5 rounded-lg px-2.5 text-xs font-semibold text-primary hover:bg-selected/40 transition cursor-pointer"
              >
                Clear
              </button>
            )}
          </div>

          <div className="relative w-full xl:w-64">
            <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted" />
            <input
              type="text"
              placeholder="Search title or message..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-8.5 w-full rounded-lg border border-divider bg-surface pl-8 pr-3 text-xs text-ink focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        <div className="divide-y divide-divider/60">
          {filtered.length === 0 ? (
            <div className="py-10 px-4 text-center space-y-2">
              <p className="text-sm font-semibold text-ink">
                {loading ? 'Loading announcements…' : 'No announcements found'}
              </p>
              <p className="text-xs text-ink-muted">
                Adjust your filters or publish a new announcement.
              </p>
              {hasFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-1 inline-flex items-center h-8 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-primary hover:bg-app cursor-pointer"
                >
                  Reset Filters
                </button>
              )}
            </div>
          ) : (
            filtered.map((ann) => (
              <div key={ann.id} className="p-4 sm:px-5 space-y-2.5 hover:bg-app/30 transition-colors">
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setSelectedId(ann.id)}
                        className="font-heading text-sm font-bold text-ink hover:text-primary hover:underline text-left cursor-pointer"
                      >
                        {ann.title}
                      </button>
                      <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${statusPill(ann.status)}`}>
                        {STATUS_LABELS[ann.status]}
                      </span>
                      <span className="inline-flex rounded-full bg-app border border-divider px-2 py-0.5 text-[10px] font-semibold text-ink-muted">
                        {ANNOUNCEMENT_CATEGORY_LABELS[ann.category]}
                      </span>
                    </div>
                    <p className="text-xs text-ink-muted mt-1 max-w-4xl leading-relaxed">
                      {ann.message}
                    </p>
                  </div>

                  {/* Icon-Only Actions */}
                  <div className="inline-flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setSelectedId(ann.id)}
                      title="Preview announcement"
                      aria-label={`Preview ${ann.title}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-divider bg-surface text-ink-muted hover:text-primary hover:border-primary/40 hover:bg-selected/30 transition cursor-pointer"
                    >
                      <EyeIcon className="h-4 w-4" />
                    </button>

                    {(ann.status === 'draft' || ann.status === 'scheduled') && (
                      <>
                        <Link
                          to={`/platform/announcements/${ann.id}/edit`}
                          title="Edit announcement"
                          className="inline-flex h-8 items-center rounded-lg border border-divider bg-surface px-2.5 text-xs font-semibold text-ink hover:bg-app transition"
                        >
                          Edit
                        </Link>
                        <button
                          type="button"
                          disabled={busyId === ann.id}
                          onClick={() => void runAction(ann, 'publish')}
                          title="Publish now"
                          aria-label={`Publish ${ann.title} now`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition cursor-pointer disabled:opacity-50"
                        >
                          <CheckCircleIcon className="h-4 w-4" />
                        </button>
                      </>
                    )}

                    {ann.status !== 'archived' && (
                      <button
                        type="button"
                        disabled={busyId === ann.id}
                        onClick={() => void runAction(ann, 'archive')}
                        title="Archive"
                        aria-label={`Archive ${ann.title}`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-divider bg-surface text-ink-muted hover:text-ink hover:bg-app transition cursor-pointer disabled:opacity-50"
                      >
                        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} aria-hidden="true">
                          <path strokeLinecap="round" strokeLinejoin="round" d="m20.25 7.5-.625 10.632a2.25 2.25 0 0 1-2.247 2.118H6.622a2.25 2.25 0 0 1-2.247-2.118L3.75 7.5m6 4.125 2.25 2.25m0 0 2.25 2.25M12 13.875l2.25-2.25M12 13.875l-2.25 2.25M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125Z" />
                        </svg>
                      </button>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-ink-muted">
                  <span>
                    Audience: <strong className="text-ink">{ANNOUNCEMENT_AUDIENCE_LABELS[ann.audience]}</strong>
                  </span>
                  <span className="tabular-nums">{whenLabel(ann)}</span>
                  {ann.recipientCount > 0 && (
                    <span className="tabular-nums">
                      Delivered to <strong className="text-ink">{ann.recipientCount}</strong>
                    </span>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Slide-Over Merchant Preview Drawer */}
      {selectedAnnouncement && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label={`Preview ${selectedAnnouncement.title}`}
        >
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-[1px]"
            onClick={() => setSelectedId(null)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-full max-w-md bg-surface h-full shadow-2xl border-l border-divider flex flex-col justify-between overflow-y-auto">
            <div className="p-5 sm:p-6 space-y-5">
              <div className="flex items-start justify-between gap-3 pb-4 border-b border-divider">
                <div>
                  <p className="text-xs text-ink-muted">{whenLabel(selectedAnnouncement)}</p>
                  <h2 className="font-heading text-base font-bold text-black mt-0.5">
                    Merchant Preview
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedId(null)}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-divider text-ink-muted hover:text-ink hover:bg-app cursor-pointer"
                  aria-label="Close preview"
                >
                  <XIcon className="h-4 w-4" />
                </button>
              </div>

              {/* Exact In-App Banner Mockup */}
              <div className="space-y-2">
                <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                  How Companies See This Notice
                </p>
                <div className="rounded-xl border border-primary/25 bg-selected/25 p-4 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex rounded-full bg-surface border border-divider px-2 py-0.5 text-[10px] font-bold text-primary">
                      {ANNOUNCEMENT_CATEGORY_LABELS[selectedAnnouncement.category]}
                    </span>
                  </div>
                  <p className="font-heading text-sm font-bold text-ink">
                    {selectedAnnouncement.title}
                  </p>
                  <p className="text-xs text-ink-muted leading-relaxed">
                    {selectedAnnouncement.message}
                  </p>
                </div>
              </div>

              {/* Delivery Stats */}
              <dl className="space-y-2.5 text-xs pt-2 border-t border-divider/70">
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-muted">Status</dt>
                  <dd>
                    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusPill(selectedAnnouncement.status)}`}>
                      {STATUS_LABELS[selectedAnnouncement.status]}
                    </span>
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-muted">Audience</dt>
                  <dd className="font-semibold text-ink">{ANNOUNCEMENT_AUDIENCE_LABELS[selectedAnnouncement.audience]}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-muted">Delivered To</dt>
                  <dd className="font-semibold text-ink tabular-nums">
                    {selectedAnnouncement.recipientCount} users
                  </dd>
                </div>
                {selectedAnnouncement.createdBy && (
                  <div className="flex justify-between gap-2">
                    <dt className="text-ink-muted">Written By</dt>
                    <dd className="font-semibold text-ink">{selectedAnnouncement.createdBy.fullName}</dd>
                  </div>
                )}
              </dl>
            </div>

            <div className="p-5 border-t border-divider bg-app/30 flex flex-wrap items-center justify-end gap-2">
              {(selectedAnnouncement.status === 'draft' || selectedAnnouncement.status === 'scheduled') && (
                <button
                  type="button"
                  disabled={busyId === selectedAnnouncement.id}
                  onClick={() => void runAction(selectedAnnouncement, 'publish')}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-700 transition cursor-pointer disabled:opacity-50"
                >
                  <CheckCircleIcon className="h-4 w-4" />
                  <span>Publish Now</span>
                </button>
              )}
              {selectedAnnouncement.status !== 'archived' && (
                <button
                  type="button"
                  disabled={busyId === selectedAnnouncement.id}
                  onClick={() => void runAction(selectedAnnouncement, 'archive')}
                  className="inline-flex h-9 items-center rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer disabled:opacity-50"
                >
                  Archive
                </button>
              )}
              <button
                type="button"
                onClick={() => setSelectedId(null)}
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

export default PlatformAnnouncementsPage
