import { useState } from 'react'
import { Link } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import type { AnnouncementStatus } from '../data/platformAdvanced'
import { Alert } from '../../../shared/ui/Alert'
import { PlusIcon } from '../../../shared/ui/icons'

export function PlatformAnnouncementsPage() {
  const { announcements, toggleAnnouncementArchive } = useWorkspaceData()
  const [statusFilter, setStatusFilter] = useState<'All' | AnnouncementStatus>('All')
  const [notice, setNotice] = useState<string | null>(null)

  const filtered = announcements.filter((a) =>
    statusFilter === 'All' ? true : a.status === statusFilter,
  )

  const activeCount = announcements.filter((a) => a.status === 'Active').length
  const scheduledCount = announcements.filter((a) => a.status === 'Scheduled').length
  const avgReadRate = announcements.filter((a) => a.deliveredCount > 0).length
    ? Math.round(
        announcements
          .filter((a) => a.deliveredCount > 0)
          .reduce((s, a) => s + a.readRatePct, 0) /
          announcements.filter((a) => a.deliveredCount > 0).length,
      )
    : 0

  const statusPill = (st: AnnouncementStatus) => {
    if (st === 'Active') return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
    if (st === 'Scheduled') return 'bg-sky-50 text-sky-800 border border-sky-200/80'
    return 'bg-app text-ink-muted border border-divider'
  }

  return (
    <div className="space-y-5 pb-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            Notifications &amp; Announcements
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Broadcast POS updates, maintenance schedules, and billing notices across companies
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
        <Alert variant="info" onDismiss={() => setNotice(null)} className="text-sm">
          {notice}
        </Alert>
      )}

      {/* 3 Summary Cards */}
      <div className="grid grid-cols-3 gap-3">
        <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/35 p-4">
          <p className="text-sm font-bold text-black">Active Broadcasts</p>
          <p className="mt-1.5 font-heading text-xl font-extrabold text-emerald-700 tabular-nums">
            {activeCount}
          </p>
          <p className="text-xs text-ink-muted">Live in merchant workspaces</p>
        </div>
        <div className="rounded-xl border border-divider bg-surface p-4">
          <p className="text-sm font-bold text-black">Scheduled</p>
          <p className="mt-1.5 font-heading text-xl font-extrabold text-ink tabular-nums">
            {scheduledCount}
          </p>
          <p className="text-xs text-ink-muted">Queued for delivery</p>
        </div>
        <div className="rounded-xl border border-divider bg-surface p-4">
          <p className="text-sm font-bold text-black">Avg Read Rate</p>
          <p className="mt-1.5 font-heading text-xl font-extrabold text-ink tabular-nums">
            {avgReadRate}%
          </p>
          <p className="text-xs text-ink-muted">Across delivered notices</p>
        </div>
      </div>

      {/* Filter Bar + List */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-divider/80 flex items-center justify-between gap-2">
          <h2 className="font-heading text-sm sm:text-base font-bold text-black">
            Broadcast History ({filtered.length})
          </h2>
          <select
            aria-label="Filter announcements by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'All' | AnnouncementStatus)}
            className="h-8 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
          >
            <option value="All">All Statuses</option>
            <option value="Active">Active</option>
            <option value="Scheduled">Scheduled</option>
            <option value="Archived">Archived</option>
          </select>
        </div>

        <div className="divide-y divide-divider/60">
          {filtered.length === 0 ? (
            <p className="p-6 text-center text-xs text-ink-muted">No announcements match this filter.</p>
          ) : (
            filtered.map((ann) => (
              <div key={ann.id} className="p-4 sm:px-5 space-y-2 hover:bg-app/30 transition-colors">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-heading text-sm font-bold text-ink">{ann.title}</span>
                      <span className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${statusPill(ann.status)}`}>
                        {ann.status}
                      </span>
                      <span className="inline-flex rounded-full bg-app border border-divider px-2 py-0.5 text-[10px] font-semibold text-ink-muted">
                        {ann.category}
                      </span>
                    </div>
                    <p className="text-xs text-ink-muted mt-1 max-w-3xl">{ann.message}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      toggleAnnouncementArchive(ann.id)
                      setNotice(
                        `${ann.status === 'Archived' ? 'Republished' : 'Archived'} "${ann.title}".`,
                      )
                    }}
                    className="inline-flex items-center h-7.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-semibold text-ink hover:bg-app cursor-pointer shrink-0"
                  >
                    {ann.status === 'Archived' ? 'Republish' : 'Archive'}
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-ink-muted">
                  <span>
                    Audience: <strong className="text-ink">{ann.audience}</strong>
                  </span>
                  <span>
                    Channels: <strong className="text-ink">{ann.channels.join(', ')}</strong>
                  </span>
                  <span>Date: {ann.publishedAt}</span>
                  {ann.deliveredCount > 0 && (
                    <span className="tabular-nums">
                      Delivered to {ann.deliveredCount} companies ({ann.readRatePct}% read)
                    </span>
                  )}
                </div>
              </div>
            ))
          )}
        </div>
      </section>
    </div>
  )
}

export default PlatformAnnouncementsPage
