import { useEffect, useState } from 'react'
import { useAuth } from '../../auth/context/useAuth'
import {
  archiveReadNotifications,
  broadcastUnreadCount,
  clearArchivedNotifications,
  deleteNotification,
  getNotificationPreferences,
  listNotifications,
  LIVE_NOTIFICATION_CATEGORIES,
  markAllNotificationsRead,
  patchNotification,
  resetNotificationPreferences,
  updateNotificationPreferences,
  type LiveDigestFrequency,
  type LiveNotification,
  type LiveNotificationCategory,
  type LiveNotificationPreferences,
  type LiveNotificationPriority,
  type LiveNotificationStatusFilter,
  type NotificationChannelPref,
  type NotificationInboxScope,
} from '../api/notificationsApi'
import { BrowserPushCard } from './BrowserPushCard'
import { ArchiveBoxSvg, PushPinSvg } from './notificationUi'
import { ApiError, extractErrorMessage } from '../../../shared/api/httpClient'
import { Alert } from '../../../shared/ui/Alert'
import {
  BellIcon,
  CheckCircleIcon,
  SearchIcon,
  SettingsIcon,
  TrashIcon,
} from '../../../shared/ui/icons'

const CATEGORY_LABELS: Record<LiveNotificationCategory, { label: string; desc: string }> = {
  staff: { label: 'Staff & Operators', desc: 'Team member additions, role changes, and suspensions' },
  security: { label: 'Security', desc: 'Logins, password changes, support sessions, and alerts' },
  inventory: { label: 'Inventory', desc: 'Stock levels, low-stock alerts, and counts' },
  sales: { label: 'Sales', desc: 'Checkout activity, refunds, and daily summaries' },
  billing: { label: 'Billing', desc: 'Subscriptions, trials, invoices, and payment updates' },
  system: { label: 'System', desc: 'Platform updates, sync status, and announcements' },
}

const DEFAULT_CHANNEL_PREF: NotificationChannelPref = {
  inApp: true,
  email: false,
  sms: false,
}

function formatDateTime(iso: string | null): string {
  if (!iso) return '—'
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date)
}

function priorityBadgeClass(priority: LiveNotificationPriority): string {
  if (priority === 'high') return 'bg-rose-50 text-rose-800 border border-rose-200/80'
  if (priority === 'normal') return 'bg-sky-50 text-sky-800 border border-sky-200/80'
  return 'bg-app text-ink-muted border border-divider'
}

type ConfirmModal =
  | { kind: 'delete_one'; item: LiveNotification }
  | { kind: 'clear_archived' }

export interface LiveNotificationsViewProps {
  scope: NotificationInboxScope
}

export function LiveNotificationsView({ scope }: LiveNotificationsViewProps) {
  const { session } = useAuth()
  const isSuperAdmin = scope.kind === 'superadmin'

  const [section, setSection] = useState<'inbox' | 'preferences'>('inbox')

  // Inbox state
  const [statusFilter, setStatusFilter] = useState<LiveNotificationStatusFilter>('all')
  const [categoryFilter, setCategoryFilter] = useState<'all' | LiveNotificationCategory>('all')
  const [priorityFilter, setPriorityFilter] = useState<'all' | LiveNotificationPriority>('all')
  const [searchInput, setSearchInput] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')

  const [items, setItems] = useState<LiveNotification[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [nextCursor, setNextCursor] = useState<string | null>(null)
  const [hasMore, setHasMore] = useState(false)
  const [isLoadingInbox, setIsLoadingInbox] = useState(true)
  const [isLoadingMore, setIsLoadingMore] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [isBulkBusy, setIsBulkBusy] = useState(false)
  const [inboxError, setInboxError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [inboxTick, setInboxTick] = useState(0)
  const [confirmModal, setConfirmModal] = useState<ConfirmModal | null>(null)

  // Preferences state
  const [prefs, setPrefs] = useState<LiveNotificationPreferences | null>(null)
  const [prefsLoading, setPrefsLoading] = useState(false)
  const [prefsSaving, setPrefsSaving] = useState(false)
  const [prefsResetting, setPrefsResetting] = useState(false)
  const [prefsError, setPrefsError] = useState<string | null>(null)
  const [prefsStale, setPrefsStale] = useState(false)
  const [prefsTick, setPrefsTick] = useState(0)

  const scopeKind = scope.kind
  const scopeBusinessId = scope.kind === 'business' ? scope.businessId : ''

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setDebouncedSearch(searchInput.trim())
    }, 300)
    return () => window.clearTimeout(timer)
  }, [searchInput])

  // Load inbox
  useEffect(() => {
    const token = session?.token
    if (!token) return

    const resolvedScope: NotificationInboxScope =
      scopeKind === 'superadmin'
        ? { kind: 'superadmin' }
        : { kind: 'business', businessId: scopeBusinessId }

    const controller = new AbortController()
    let active = true

    ;(async () => {
      try {
        const result = await listNotifications(token, resolvedScope, {
          status: statusFilter,
          category: categoryFilter === 'all' ? undefined : categoryFilter,
          priority: priorityFilter === 'all' ? undefined : priorityFilter,
          search: debouncedSearch || undefined,
          limit: 25,
          signal: controller.signal,
        })
        if (!active) return
        setItems(result.notifications)
        setUnreadCount(result.unreadCount)
        broadcastUnreadCount(result.unreadCount)
        setNextCursor(result.nextCursor)
        setHasMore(result.hasMore)
        setInboxError(null)
      } catch (err) {
        if (!active) return
        if (err instanceof DOMException && err.name === 'AbortError') return
        setInboxError(extractErrorMessage(err, 'Failed to load notifications.'))
      } finally {
        if (active) setIsLoadingInbox(false)
      }
    })()

    return () => {
      active = false
      controller.abort()
    }
  }, [
    session?.token,
    scopeKind,
    scopeBusinessId,
    statusFilter,
    categoryFilter,
    priorityFilter,
    debouncedSearch,
    inboxTick,
  ])

  // Load preferences when preferences tab is open
  useEffect(() => {
    if (section !== 'preferences') return
    const token = session?.token
    if (!token) return

    const resolvedScope: NotificationInboxScope =
      scopeKind === 'superadmin'
        ? { kind: 'superadmin' }
        : { kind: 'business', businessId: scopeBusinessId }

    const controller = new AbortController()
    let active = true

    ;(async () => {
      try {
        const loaded = await getNotificationPreferences(token, resolvedScope, controller.signal)
        if (!active) return
        setPrefs(loaded)
        setPrefsError(null)
        setPrefsStale(false)
      } catch (err) {
        if (!active) return
        if (err instanceof DOMException && err.name === 'AbortError') return
        setPrefsError(extractErrorMessage(err, 'Failed to load notification preferences.'))
      } finally {
        if (active) setPrefsLoading(false)
      }
    })()

    return () => {
      active = false
      controller.abort()
    }
  }, [section, session?.token, scopeKind, scopeBusinessId, prefsTick])

  const triggerInboxReload = () => {
    setIsLoadingInbox(true)
    setInboxError(null)
    setInboxTick((n) => n + 1)
  }

  const triggerPrefsReload = () => {
    setPrefsLoading(true)
    setPrefsError(null)
    setPrefsStale(false)
    setPrefsTick((n) => n + 1)
  }

  const handleLoadMore = async () => {
    const token = session?.token
    if (!token || !nextCursor || isLoadingMore) return
    setIsLoadingMore(true)
    setInboxError(null)
    try {
      const result = await listNotifications(token, scope, {
        status: statusFilter,
        category: categoryFilter === 'all' ? undefined : categoryFilter,
        priority: priorityFilter === 'all' ? undefined : priorityFilter,
        search: debouncedSearch || undefined,
        cursor: nextCursor,
        limit: 25,
      })
      setItems((prev) => [...prev, ...result.notifications])
      setUnreadCount(result.unreadCount)
      broadcastUnreadCount(result.unreadCount)
      setNextCursor(result.nextCursor)
      setHasMore(result.hasMore)
    } catch (err) {
      setInboxError(extractErrorMessage(err, 'Failed to load more notifications.'))
    } finally {
      setIsLoadingMore(false)
    }
  }

  const handlePatchItem = async (
    item: LiveNotification,
    patch: { read?: boolean; pinned?: boolean; archived?: boolean },
  ) => {
    const token = session?.token
    if (!token) return
    setBusyId(item.id)
    setInboxError(null)
    try {
      const updated = await patchNotification(token, scope, item.id, patch)
      // Update unread badge optimistically
      let delta = 0
      if (!item.archived && updated.archived && !item.read) delta = -1
      else if (item.archived && !updated.archived && !updated.read) delta = 1
      else if (!updated.archived && item.read !== updated.read) delta = updated.read ? -1 : 1

      if (delta !== 0) {
        setUnreadCount((prev) => {
          const next = Math.max(0, prev + delta)
          broadcastUnreadCount(next)
          return next
        })
      }

      setItems((prev) => {
        const replaced = prev.map((n) => (n.id === updated.id ? updated : n))
        return replaced.filter((n) => {
          if (statusFilter === 'archived') return n.archived
          if (n.archived) return false
          if (statusFilter === 'unread') return !n.read
          if (statusFilter === 'pinned') return n.pinned
          return true
        })
      })
    } catch (err) {
      setInboxError(extractErrorMessage(err, 'Could not update notification.'))
    } finally {
      setBusyId(null)
    }
  }

  const handleMarkAllRead = async () => {
    const token = session?.token
    if (!token) return
    setIsBulkBusy(true)
    setInboxError(null)
    try {
      const newest = items.reduce<string | undefined>((latest, n) => {
        if (!latest) return n.createdAt
        return n.createdAt > latest ? n.createdAt : latest
      }, undefined)
      const res = await markAllNotificationsRead(
        token,
        scope,
        newest ? { throughCreatedAt: newest } : {},
      )
      setNotice(
        res.updated > 0
          ? `Marked ${res.updated} ${res.updated === 1 ? 'notification' : 'notifications'} as read.`
          : 'All visible notifications were already read.',
      )
      triggerInboxReload()
    } catch (err) {
      setInboxError(extractErrorMessage(err, 'Could not mark notifications as read.'))
    } finally {
      setIsBulkBusy(false)
    }
  }

  const handleArchiveRead = async () => {
    const token = session?.token
    if (!token) return
    setIsBulkBusy(true)
    setInboxError(null)
    try {
      const res = await archiveReadNotifications(token, scope)
      setNotice(
        res.archived > 0
          ? `Archived ${res.archived} read ${res.archived === 1 ? 'notification' : 'notifications'}.`
          : 'No read notifications to archive.',
      )
      triggerInboxReload()
    } catch (err) {
      setInboxError(extractErrorMessage(err, 'Could not archive read notifications.'))
    } finally {
      setIsBulkBusy(false)
    }
  }

  const handleConfirmAction = async () => {
    if (!confirmModal) return
    const token = session?.token
    if (!token) return

    setIsBulkBusy(true)
    setInboxError(null)
    try {
      if (confirmModal.kind === 'delete_one') {
        const target = confirmModal.item
        await deleteNotification(token, scope, target.id)
        setItems((prev) => prev.filter((n) => n.id !== target.id))
        if (!target.archived && !target.read) {
          setUnreadCount((prev) => {
            const next = Math.max(0, prev - 1)
            broadcastUnreadCount(next)
            return next
          })
        }
        setNotice('Notification deleted permanently.')
      } else {
        const res = await clearArchivedNotifications(token, scope)
        setNotice(
          res.deleted > 0
            ? `Permanently deleted ${res.deleted} archived ${res.deleted === 1 ? 'notification' : 'notifications'}.`
            : 'No archived notifications to clear.',
        )
        triggerInboxReload()
      }
      setConfirmModal(null)
    } catch (err) {
      setInboxError(extractErrorMessage(err, 'Could not delete notification(s).'))
    } finally {
      setIsBulkBusy(false)
    }
  }

  const toggleCategoryChannel = (
    category: LiveNotificationCategory,
    channel: keyof NotificationChannelPref,
    checked: boolean,
  ) => {
    setPrefs((prev) => {
      if (!prev) return prev
      const current = prev.categories[category] ?? DEFAULT_CHANNEL_PREF
      return {
        ...prev,
        categories: {
          ...prev.categories,
          [category]: {
            ...current,
            [channel]: checked,
          },
        },
      }
    })
  }

  const handleSavePreferences = async () => {
    const token = session?.token
    if (!token || !prefs) return
    setPrefsSaving(true)
    setPrefsError(null)
    setPrefsStale(false)
    try {
      const saved = await updateNotificationPreferences(token, scope, prefs.version, {
        categories: prefs.categories,
        digestFrequency: prefs.digestFrequency,
        quietHoursEnabled: prefs.quietHoursEnabled,
        quietHoursRange: prefs.quietHoursEnabled
          ? prefs.quietHoursRange ?? { start: '22:00', end: '07:00' }
          : null,
      })
      setPrefs(saved)
      setNotice('Notification preferences saved.')
      // Refresh inbox badge in case a category was hidden/shown
      setInboxTick((n) => n + 1)
    } catch (err) {
      if (err instanceof ApiError && err.code === 'PRECONDITION_FAILED') {
        setPrefsStale(true)
        setPrefsError(
          'Your notification preferences were updated in another tab. Reload to get the latest version before saving.',
        )
      } else {
        setPrefsError(extractErrorMessage(err, 'Could not save notification preferences.'))
      }
    } finally {
      setPrefsSaving(false)
    }
  }

  const handleResetPreferences = async () => {
    const token = session?.token
    if (!token) return
    setPrefsResetting(true)
    setPrefsError(null)
    setPrefsStale(false)
    try {
      const reset = await resetNotificationPreferences(token, scope)
      setPrefs(reset)
      setNotice('Notification preferences reset to defaults.')
      setInboxTick((n) => n + 1)
    } catch (err) {
      setPrefsError(extractErrorMessage(err, 'Could not reset notification preferences.'))
    } finally {
      setPrefsResetting(false)
    }
  }

  return (
    <div className="space-y-5 pb-12">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <BellIcon className="h-5 w-5 text-primary shrink-0" />
            <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
              {isSuperAdmin ? 'Platform Notifications' : 'Notifications'}
            </h1>
            {unreadCount > 0 && (
              <span className="inline-flex h-5.5 min-w-5.5 items-center justify-center rounded-full bg-primary px-2 text-[11px] font-bold text-on-primary tabular-nums">
                {unreadCount} unread
              </span>
            )}
          </div>
          <p className="text-xs text-ink-muted mt-0.5">
            {isSuperAdmin
              ? 'Your Super Admin console inbox, pinned alerts, quiet hours, and push settings'
              : 'Your business inbox, pinned alerts, quiet hours, and push settings'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="inline-flex rounded-lg border border-divider bg-app/70 p-0.5">
            <button
              type="button"
              onClick={() => setSection('inbox')}
              className={`inline-flex items-center gap-1.5 h-8 rounded-md px-3 text-xs font-semibold transition cursor-pointer ${
                section === 'inbox'
                  ? 'bg-surface text-ink shadow-2xs'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              <BellIcon className="h-3.5 w-3.5" />
              <span>Inbox</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setSection('preferences')
                if (!prefs) setPrefsLoading(true)
              }}
              className={`inline-flex items-center gap-1.5 h-8 rounded-md px-3 text-xs font-semibold transition cursor-pointer ${
                section === 'preferences'
                  ? 'bg-surface text-ink shadow-2xs'
                  : 'text-ink-muted hover:text-ink'
              }`}
            >
              <SettingsIcon className="h-3.5 w-3.5" />
              <span>Preferences</span>
            </button>
          </div>

          {section === 'inbox' && (
            <button
              type="button"
              onClick={triggerInboxReload}
              disabled={isLoadingInbox}
              className="inline-flex items-center h-9 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer disabled:opacity-50"
            >
              {isLoadingInbox ? 'Refreshing...' : 'Refresh'}
            </button>
          )}
        </div>
      </div>

      {notice && (
        <Alert variant="success" onDismiss={() => setNotice(null)} className="text-sm">
          {notice}
        </Alert>
      )}

      {section === 'inbox' ? (
        <div className="space-y-4">
          {inboxError && (
            <Alert variant="danger" onDismiss={() => setInboxError(null)} className="text-sm">
              {inboxError}
            </Alert>
          )}

          {/* Status & Filter Toolbar */}
          <section className="rounded-xl border border-divider bg-surface overflow-hidden">
            <div className="px-4 sm:px-5 py-3.5 border-b border-divider/80 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
              <div className="flex flex-wrap items-center gap-1.5">
                {(
                  [
                    { id: 'all', label: 'All' },
                    { id: 'unread', label: `Unread (${unreadCount})` },
                    { id: 'pinned', label: 'Pinned' },
                    { id: 'archived', label: 'Archived' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => {
                      setIsLoadingInbox(true)
                      setStatusFilter(tab.id)
                    }}
                    className={`h-8 rounded-lg px-3 text-xs font-semibold border transition cursor-pointer ${
                      statusFilter === tab.id
                        ? 'bg-selected/60 border-primary/40 text-primary'
                        : 'bg-surface border-divider text-ink-muted hover:text-ink hover:bg-app'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {statusFilter === 'archived' ? (
                  <button
                    type="button"
                    disabled={isBulkBusy || items.length === 0}
                    onClick={() => setConfirmModal({ kind: 'clear_archived' })}
                    className="inline-flex items-center gap-1.5 h-8 rounded-lg border border-rose-200 bg-rose-50 px-3 text-xs font-semibold text-rose-800 hover:bg-rose-100 transition cursor-pointer disabled:opacity-50"
                  >
                    <TrashIcon className="h-3.5 w-3.5" />
                    <span>Clear Archived</span>
                  </button>
                ) : (
                  <>
                    <button
                      type="button"
                      disabled={isBulkBusy || unreadCount === 0}
                      onClick={() => void handleMarkAllRead()}
                      className="inline-flex items-center gap-1.5 h-8 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer disabled:opacity-50"
                    >
                      <CheckCircleIcon className="h-3.5 w-3.5 text-emerald-600" />
                      <span>Mark All Read</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBulkBusy || items.length === 0}
                      onClick={() => void handleArchiveRead()}
                      className="inline-flex items-center gap-1.5 h-8 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer disabled:opacity-50"
                    >
                      <ArchiveBoxSvg className="h-3.5 w-3.5 text-ink-muted" />
                      <span>Archive Read</span>
                    </button>
                  </>
                )}
              </div>
            </div>

            {/* Secondary Filters */}
            <div className="px-4 sm:px-5 py-3 border-b border-divider/70 bg-app/30 flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                <select
                  aria-label="Filter by category"
                  value={categoryFilter}
                  onChange={(e) => {
                    setIsLoadingInbox(true)
                    setCategoryFilter(e.target.value as 'all' | LiveNotificationCategory)
                  }}
                  className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
                >
                  <option value="all">All Categories</option>
                  {LIVE_NOTIFICATION_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {CATEGORY_LABELS[cat].label}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter by priority"
                  value={priorityFilter}
                  onChange={(e) => {
                    setIsLoadingInbox(true)
                    setPriorityFilter(e.target.value as 'all' | LiveNotificationPriority)
                  }}
                  className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
                >
                  <option value="all">All Priorities</option>
                  <option value="high">High</option>
                  <option value="normal">Normal</option>
                  <option value="low">Low</option>
                </select>
              </div>

              <div className="relative w-full sm:w-64">
                <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted" />
                <input
                  type="text"
                  placeholder="Search title or message..."
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  className="h-8.5 w-full rounded-lg border border-divider bg-surface pl-8 pr-3 text-xs text-ink focus:border-primary focus:outline-none"
                />
              </div>
            </div>

            {/* Notification Items */}
            {isLoadingInbox ? (
              <div className="py-12 text-center text-xs text-ink-muted">
                Loading notifications...
              </div>
            ) : items.length === 0 ? (
              <div className="py-12 px-4 text-center space-y-1">
                <p className="text-sm font-semibold text-ink">No notifications here</p>
                <p className="text-xs text-ink-muted">
                  {statusFilter === 'unread'
                    ? 'You are all caught up.'
                    : 'No notifications match the selected filters.'}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-divider/60">
                {items.map((item) => {
                  const isBusy = busyId === item.id
                  return (
                    <div
                      key={item.id}
                      className={`px-4 sm:px-5 py-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between transition-colors ${
                        item.read ? 'bg-surface' : 'bg-selected/20'
                      }`}
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          {!item.read && (
                            <span
                              className="h-2 w-2 rounded-full bg-primary shrink-0"
                              aria-label="Unread"
                            />
                          )}
                          <span className="font-heading text-sm font-bold text-ink">
                            {item.title}
                          </span>
                          <span className="inline-flex rounded-full bg-app border border-divider px-2 py-0.5 text-[10px] font-semibold text-ink-muted capitalize">
                            {item.category}
                          </span>
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize ${priorityBadgeClass(
                              item.priority,
                            )}`}
                          >
                            {item.priority}
                          </span>
                          {item.pinned && (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 border border-amber-200/80 px-2 py-0.5 text-[10px] font-semibold text-amber-900">
                              <PushPinSvg className="h-3 w-3" />
                              Pinned
                            </span>
                          )}
                        </div>
                        <p className="text-xs sm:text-sm text-ink-muted leading-relaxed">
                          {item.message}
                        </p>
                        <p className="text-[11px] text-ink-muted/80 tabular-nums">
                          {formatDateTime(item.createdAt)}
                          {item.archivedAt ? ` · Archived ${formatDateTime(item.archivedAt)}` : ''}
                        </p>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handlePatchItem(item, { read: !item.read })}
                          className="inline-flex h-8 items-center rounded-lg border border-divider bg-surface px-2.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer disabled:opacity-50"
                        >
                          {item.read ? 'Mark Unread' : 'Mark Read'}
                        </button>
                        {!item.archived && (
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => void handlePatchItem(item, { pinned: !item.pinned })}
                            title={item.pinned ? 'Unpin' : 'Pin to top'}
                            className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition cursor-pointer disabled:opacity-50 ${
                              item.pinned
                                ? 'border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100'
                                : 'border-divider bg-surface text-ink-muted hover:text-ink hover:bg-app'
                            }`}
                          >
                            <PushPinSvg className="h-3.5 w-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handlePatchItem(item, { archived: !item.archived })}
                          title={item.archived ? 'Restore to inbox' : 'Archive'}
                          className="inline-flex h-8 items-center gap-1 rounded-lg border border-divider bg-surface px-2.5 text-xs font-semibold text-ink-muted hover:text-ink hover:bg-app transition cursor-pointer disabled:opacity-50"
                        >
                          <ArchiveBoxSvg className="h-3.5 w-3.5" />
                          <span>{item.archived ? 'Restore' : 'Archive'}</span>
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmModal({ kind: 'delete_one', item })}
                          title="Delete permanently"
                          aria-label={`Delete ${item.title}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-divider bg-surface text-ink-muted hover:text-rose-700 hover:border-rose-200 hover:bg-rose-50 transition cursor-pointer disabled:opacity-50"
                        >
                          <TrashIcon className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}

            {hasMore && nextCursor && (
              <div className="px-4 py-3.5 border-t border-divider/80 flex items-center justify-center bg-app/30">
                <button
                  type="button"
                  disabled={isLoadingMore}
                  onClick={() => void handleLoadMore()}
                  className="inline-flex h-9 items-center justify-center rounded-lg border border-divider bg-surface px-4 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer disabled:opacity-50"
                >
                  {isLoadingMore ? 'Loading more...' : 'Load More Notifications'}
                </button>
              </div>
            )}
          </section>
        </div>
      ) : (
        /* Preferences Tab */
        <div className="space-y-5">
          {prefsError && (
            <Alert variant="danger" onDismiss={() => setPrefsError(null)} className="text-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span>{prefsError}</span>
                {prefsStale && (
                  <button
                    type="button"
                    onClick={triggerPrefsReload}
                    className="rounded-lg border border-rose-300 bg-white px-2.5 py-1 text-xs font-semibold text-rose-800 hover:bg-rose-50 cursor-pointer"
                  >
                    Reload Latest
                  </button>
                )}
              </div>
            </Alert>
          )}

          {prefsLoading || !prefs ? (
            <div className="rounded-xl border border-divider bg-surface p-8 text-center text-xs text-ink-muted">
              Loading notification preferences...
            </div>
          ) : (
            <>
              <section className="rounded-xl border border-divider bg-surface overflow-hidden">
                <div className="px-5 py-4 border-b border-divider/80 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <h2 className="font-heading text-sm sm:text-base font-bold text-black">
                      Category Channels
                    </h2>
                    <p className="text-xs text-ink-muted mt-0.5">
                      Turning off <strong>In-App &amp; Push</strong> hides a category from your
                      inbox, badge, and browser push. Email &amp; SMS choices are saved for future
                      delivery.
                    </p>
                  </div>
                  <span className="text-[11px] font-mono text-ink-muted shrink-0">
                    Version {prefs.version}
                  </span>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full min-w-[600px] text-left text-xs sm:text-sm">
                    <thead>
                      <tr className="border-b border-divider/70 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                        <th className="py-2.5 px-5">Category</th>
                        <th className="py-2.5 px-3 text-center">In-App &amp; Push</th>
                        <th className="py-2.5 px-3 text-center">Email (Saved)</th>
                        <th className="py-2.5 px-5 text-center">SMS (Saved)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-divider/60">
                      {LIVE_NOTIFICATION_CATEGORIES.map((cat) => {
                        const row = prefs.categories[cat] ?? DEFAULT_CHANNEL_PREF
                        return (
                          <tr key={cat}>
                            <td className="py-3 px-5">
                              <p className="font-semibold text-ink">{CATEGORY_LABELS[cat].label}</p>
                              <p className="text-[11px] text-ink-muted">
                                {CATEGORY_LABELS[cat].desc}
                              </p>
                            </td>
                            <td className="py-3 px-3 text-center">
                              <input
                                type="checkbox"
                                aria-label={`${CATEGORY_LABELS[cat].label} In-App`}
                                checked={row.inApp}
                                onChange={(e) =>
                                  toggleCategoryChannel(cat, 'inApp', e.target.checked)
                                }
                                className="h-4 w-4 accent-primary cursor-pointer"
                              />
                            </td>
                            <td className="py-3 px-3 text-center">
                              <input
                                type="checkbox"
                                aria-label={`${CATEGORY_LABELS[cat].label} Email`}
                                checked={row.email}
                                onChange={(e) =>
                                  toggleCategoryChannel(cat, 'email', e.target.checked)
                                }
                                className="h-4 w-4 accent-primary cursor-pointer"
                              />
                            </td>
                            <td className="py-3 px-5 text-center">
                              <input
                                type="checkbox"
                                aria-label={`${CATEGORY_LABELS[cat].label} SMS`}
                                checked={row.sms}
                                onChange={(e) =>
                                  toggleCategoryChannel(cat, 'sms', e.target.checked)
                                }
                                className="h-4 w-4 accent-primary cursor-pointer"
                              />
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              </section>

              <section className="rounded-xl border border-divider bg-surface p-5 space-y-4">
                <h2 className="font-heading text-sm sm:text-base font-bold text-black">
                  Digest &amp; Quiet Hours (Ghana Time)
                </h2>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label htmlFor="pref-digest" className="text-xs font-semibold text-ink">
                      Digest Frequency
                    </label>
                    <select
                      id="pref-digest"
                      value={prefs.digestFrequency}
                      onChange={(e) =>
                        setPrefs((p) =>
                          p ? { ...p, digestFrequency: e.target.value as LiveDigestFrequency } : p,
                        )
                      }
                      className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink cursor-pointer"
                    >
                      <option value="realtime">Real-time (immediate)</option>
                      <option value="hourly">Hourly digest</option>
                      <option value="daily">Daily digest</option>
                    </select>
                  </div>

                  <div className="space-y-2">
                    <label className="flex items-center justify-between gap-2 cursor-pointer">
                      <span className="text-xs font-semibold text-ink">
                        Mute Browser Push During Quiet Hours
                      </span>
                      <input
                        type="checkbox"
                        checked={prefs.quietHoursEnabled}
                        onChange={(e) =>
                          setPrefs((p) =>
                            p
                              ? {
                                  ...p,
                                  quietHoursEnabled: e.target.checked,
                                  quietHoursRange: e.target.checked
                                    ? p.quietHoursRange ?? { start: '22:00', end: '07:00' }
                                    : null,
                                }
                              : p,
                          )
                        }
                        className="h-4 w-4 accent-primary cursor-pointer"
                      />
                    </label>

                    {prefs.quietHoursEnabled && (
                      <div className="grid grid-cols-2 gap-2.5 pt-1">
                        <div className="space-y-1">
                          <label htmlFor="quiet-start" className="text-[11px] text-ink-muted">
                            Start (24h)
                          </label>
                          <input
                            id="quiet-start"
                            type="time"
                            value={prefs.quietHoursRange?.start || '22:00'}
                            onChange={(e) =>
                              setPrefs((p) =>
                                p
                                  ? {
                                      ...p,
                                      quietHoursRange: {
                                        start: e.target.value,
                                        end: p.quietHoursRange?.end || '07:00',
                                      },
                                    }
                                  : p,
                              )
                            }
                            className="h-9.5 w-full rounded-lg border border-divider bg-surface px-2.5 text-sm text-ink"
                          />
                        </div>
                        <div className="space-y-1">
                          <label htmlFor="quiet-end" className="text-[11px] text-ink-muted">
                            End (24h)
                          </label>
                          <input
                            id="quiet-end"
                            type="time"
                            value={prefs.quietHoursRange?.end || '07:00'}
                            onChange={(e) =>
                              setPrefs((p) =>
                                p
                                  ? {
                                      ...p,
                                      quietHoursRange: {
                                        start: p.quietHoursRange?.start || '22:00',
                                        end: e.target.value,
                                      },
                                    }
                                  : p,
                              )
                            }
                            className="h-9.5 w-full rounded-lg border border-divider bg-surface px-2.5 text-sm text-ink"
                          />
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-divider/70">
                  <button
                    type="button"
                    disabled={prefsResetting || prefsSaving}
                    onClick={() => void handleResetPreferences()}
                    className="inline-flex h-9 items-center justify-center rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer disabled:opacity-50"
                  >
                    {prefsResetting ? 'Resetting...' : 'Reset to Defaults'}
                  </button>

                  <button
                    type="button"
                    disabled={prefsSaving || prefsResetting}
                    onClick={() => void handleSavePreferences()}
                    className="inline-flex h-9 items-center justify-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer disabled:opacity-50"
                  >
                    <CheckCircleIcon className="h-4 w-4" />
                    <span>{prefsSaving ? 'Saving...' : 'Save Preferences'}</span>
                  </button>
                </div>
              </section>

              <BrowserPushCard />
            </>
          )}
        </div>
      )}

      {/* Delete / Clear Archived Confirmation Modal */}
      {confirmModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-2xl border border-divider bg-surface p-5 sm:p-6 shadow-xl space-y-4">
            <div>
              <h2 className="font-heading text-base font-bold text-ink">
                {confirmModal.kind === 'delete_one'
                  ? 'Delete Notification?'
                  : 'Clear All Archived Notifications?'}
              </h2>
              <p className="text-xs text-ink-muted mt-1 leading-relaxed">
                {confirmModal.kind === 'delete_one'
                  ? `Permanently delete "${confirmModal.item.title}" from your inbox? This cannot be undone.`
                  : 'Permanently delete all archived notifications from your personal inbox? Nobody else is affected.'}
              </p>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isBulkBusy}
                onClick={() => setConfirmModal(null)}
                className="inline-flex h-9 items-center rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer disabled:opacity-50"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isBulkBusy}
                onClick={() => void handleConfirmAction()}
                className="inline-flex h-9 items-center rounded-lg bg-rose-600 px-4 text-xs font-semibold text-white hover:bg-rose-700 transition cursor-pointer disabled:opacity-50"
              >
                {isBulkBusy ? 'Deleting...' : 'Delete Permanently'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
