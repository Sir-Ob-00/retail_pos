import { useMemo, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import type {
  AnnouncementStatus,
  PlatformAnnouncement,
} from '../data/platformAdvanced'
import { Alert } from '../../../shared/ui/Alert'
import {
  CheckCircleIcon,
  EyeIcon,
  PlusIcon,
  RefreshCwIcon,
  SearchIcon,
  XIcon,
} from '../../../shared/ui/icons'

type ChannelFilter = 'All' | 'In-App' | 'Email' | 'SMS'

export function PlatformAnnouncementsPage() {
  const location = useLocation()
  const navNotice = (location.state as { notice?: string } | null)?.notice || null

  const {
    announcements,
    publishScheduledAnnouncement,
    toggleAnnouncementArchive,
  } = useWorkspaceData()

  const [statusFilter, setStatusFilter] = useState<'All' | AnnouncementStatus>('All')
  const [categoryFilter, setCategoryFilter] = useState<'All' | PlatformAnnouncement['category']>('All')
  const [channelFilter, setChannelFilter] = useState<ChannelFilter>('All')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(navNotice)

  const selectedAnnouncement = useMemo(
    () => (selectedId ? announcements.find((a) => a.id === selectedId) : undefined),
    [selectedId, announcements],
  )

  const hasFilters =
    statusFilter !== 'All' ||
    categoryFilter !== 'All' ||
    channelFilter !== 'All' ||
    searchQuery.trim() !== ''

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return announcements.filter((a) => {
      if (statusFilter !== 'All' && a.status !== statusFilter) return false
      if (categoryFilter !== 'All' && a.category !== categoryFilter) return false
      if (channelFilter !== 'All' && !a.channels.includes(channelFilter)) return false
      if (!q) return true
      return (
        a.title.toLowerCase().includes(q) ||
        a.message.toLowerCase().includes(q) ||
        a.audience.toLowerCase().includes(q) ||
        a.id.toLowerCase().includes(q)
      )
    })
  }, [announcements, statusFilter, categoryFilter, channelFilter, searchQuery])

  const activeCount = announcements.filter((a) => a.status === 'Active').length
  const scheduledCount = announcements.filter((a) => a.status === 'Scheduled').length
  const deliveredNotices = announcements.filter((a) => a.deliveredCount > 0)
  const avgReadRate = deliveredNotices.length
    ? Math.round(
        deliveredNotices.reduce((s, a) => s + a.readRatePct, 0) / deliveredNotices.length,
      )
    : 0

  const resetFilters = () => {
    setStatusFilter('All')
    setCategoryFilter('All')
    setChannelFilter('All')
    setSearchQuery('')
  }

  const statusPill = (st: AnnouncementStatus) => {
    if (st === 'Active') return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
    if (st === 'Scheduled') return 'bg-sky-50 text-sky-800 border border-sky-200/80'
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

      {/* 4 Uniform KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm sm:text-base font-bold text-black">Total Notices</p>
          <p className="mt-2 font-heading text-xl sm:text-2xl font-extrabold text-ink tabular-nums">
            {announcements.length}
          </p>
          <p className="mt-1 text-xs text-ink-muted">All broadcasts</p>
        </div>

        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm sm:text-base font-bold text-black">Active</p>
          <p className="mt-2 font-heading text-xl sm:text-2xl font-extrabold text-emerald-700 tabular-nums">
            {activeCount}
          </p>
          <p className="mt-1 text-xs text-ink-muted">Live in workspaces</p>
        </div>

        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm sm:text-base font-bold text-black">Scheduled</p>
          <p className="mt-2 font-heading text-xl sm:text-2xl font-extrabold text-sky-800 tabular-nums">
            {scheduledCount}
          </p>
          <p className="mt-1 text-xs text-ink-muted">Queued to send</p>
        </div>

        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm sm:text-base font-bold text-black">Read Rate</p>
          <p className="mt-2 font-heading text-xl sm:text-2xl font-extrabold text-primary tabular-nums">
            {avgReadRate}%
          </p>
          <p className="mt-1 text-xs text-ink-muted">Across sent notices</p>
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
              <option value="Active">Active</option>
              <option value="Scheduled">Scheduled</option>
              <option value="Archived">Archived</option>
            </select>

            <select
              aria-label="Filter announcements by category"
              value={categoryFilter}
              onChange={(e) =>
                setCategoryFilter(e.target.value as 'All' | PlatformAnnouncement['category'])
              }
              className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
            >
              <option value="All">All Categories</option>
              <option value="Software Update">Software Update</option>
              <option value="Maintenance">Maintenance</option>
              <option value="Billing Notice">Billing Notice</option>
              <option value="Feature Release">Feature Release</option>
            </select>

            <select
              aria-label="Filter announcements by channel"
              value={channelFilter}
              onChange={(e) => setChannelFilter(e.target.value as ChannelFilter)}
              className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
            >
              <option value="All">All Channels</option>
              <option value="In-App">In-App</option>
              <option value="Email">Email</option>
              <option value="SMS">SMS</option>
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
              placeholder="Search title, message, audience..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-8.5 w-full rounded-lg border border-divider bg-surface pl-8 pr-3 text-xs text-ink focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        <div className="divide-y divide-divider/60">
          {filtered.length === 0 ? (
            <div className="py-10 px-4 text-center space-y-2">
              <p className="text-sm font-semibold text-ink">No announcements found</p>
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
                        {ann.status}
                      </span>
                      <span className="inline-flex rounded-full bg-app border border-divider px-2 py-0.5 text-[10px] font-semibold text-ink-muted">
                        {ann.category}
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

                    {ann.status === 'Scheduled' && (
                      <button
                        type="button"
                        onClick={() => {
                          publishScheduledAnnouncement(ann.id)
                          setNotice(`Published "${ann.title}" immediately to ${ann.audience}.`)
                        }}
                        title="Publish now"
                        aria-label={`Publish ${ann.title} now`}
                        className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition cursor-pointer"
                      >
                        <CheckCircleIcon className="h-4 w-4" />
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        toggleAnnouncementArchive(ann.id)
                        setNotice(
                          `${ann.status === 'Archived' ? 'Republished' : 'Archived'} "${ann.title}".`,
                        )
                      }}
                      title={ann.status === 'Archived' ? 'Republish' : 'Archive'}
                      aria-label={`${ann.status === 'Archived' ? 'Republish' : 'Archive'} ${ann.title}`}
                      className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-divider bg-surface text-ink-muted hover:text-ink hover:bg-app transition cursor-pointer"
                    >
                      {ann.status === 'Archived' ? (
                        <RefreshCwIcon className="h-4 w-4" />
                      ) : (
                        <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} aria-hidden="true">
                          <path strokeLinecap="round" strokeLinejoin="round" d="m20.25 7.5-.625 10.632a2.25 2.25 0 0 1-2.247 2.118H6.622a2.25 2.25 0 0 1-2.247-2.118L3.75 7.5m6 4.125 2.25 2.25m0 0 2.25 2.25M12 13.875l2.25-2.25M12 13.875l-2.25 2.25M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125Z" />
                        </svg>
                      )}
                    </button>
                  </div>
                </div>

                {/* Metadata & Read Progress */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-[11px] text-ink-muted">
                  <div className="flex flex-wrap items-center gap-3">
                    <span>
                      Audience: <strong className="text-ink">{ann.audience}</strong>
                    </span>
                    <span className="inline-flex items-center gap-1">
                      {ann.channels.map((ch) => (
                        <span
                          key={ch}
                          className="rounded-md bg-app border border-divider px-1.5 py-0.5 text-[10px] font-semibold text-ink"
                        >
                          {ch}
                        </span>
                      ))}
                    </span>
                    <span className="tabular-nums">
                      {ann.status === 'Scheduled' ? 'Scheduled for ' : 'Sent '}
                      {ann.publishedAt}
                    </span>
                  </div>

                  {ann.deliveredCount > 0 && (
                    <div className="flex items-center gap-2 tabular-nums">
                      <span>
                        Delivered to <strong className="text-ink">{ann.deliveredCount}</strong> ·{' '}
                        <strong className="text-ink">{ann.readRatePct}%</strong> read
                      </span>
                      <div className="h-1.5 w-16 rounded-full bg-app overflow-hidden">
                        <div
                          className="h-full rounded-full bg-primary"
                          style={{ width: `${ann.readRatePct}%` }}
                        />
                      </div>
                    </div>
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
                  <p className="font-mono text-xs text-ink-muted">{selectedAnnouncement.id}</p>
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
                      {selectedAnnouncement.category}
                    </span>
                    <span className="text-[10px] text-ink-muted tabular-nums">
                      {selectedAnnouncement.publishedAt}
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
                      {selectedAnnouncement.status}
                    </span>
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-muted">Audience</dt>
                  <dd className="font-semibold text-ink">{selectedAnnouncement.audience}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-muted">Channels</dt>
                  <dd className="font-semibold text-ink">{selectedAnnouncement.channels.join(', ')}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-muted">Delivered To</dt>
                  <dd className="font-semibold text-ink tabular-nums">
                    {selectedAnnouncement.deliveredCount} companies
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-ink-muted">Read Rate</dt>
                  <dd className="font-semibold text-primary tabular-nums">
                    {selectedAnnouncement.readRatePct}%
                  </dd>
                </div>
              </dl>
            </div>

            <div className="p-5 border-t border-divider bg-app/30 flex flex-wrap items-center justify-end gap-2">
              {selectedAnnouncement.status === 'Scheduled' && (
                <button
                  type="button"
                  onClick={() => {
                    publishScheduledAnnouncement(selectedAnnouncement.id)
                    setNotice(`Published "${selectedAnnouncement.title}" immediately.`)
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-700 transition cursor-pointer"
                >
                  <CheckCircleIcon className="h-4 w-4" />
                  <span>Publish Now</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  toggleAnnouncementArchive(selectedAnnouncement.id)
                  setNotice(
                    `${selectedAnnouncement.status === 'Archived' ? 'Republished' : 'Archived'} "${selectedAnnouncement.title}".`,
                  )
                }}
                className="inline-flex h-9 items-center rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
              >
                {selectedAnnouncement.status === 'Archived' ? 'Republish' : 'Archive'}
              </button>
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
