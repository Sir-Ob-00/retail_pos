import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import { useAuth } from '../../auth/context/useAuth'
import type {
  AppNotification,
  NotificationCategory,
  NotificationPriority,
  NotificationScope,
} from '../data/initialNotifications'
import { Alert } from '../../../shared/ui/Alert'
import {
  ArrowRightIcon,
  BellIcon,
  BoxesIcon,
  BuildingIcon,
  CheckCircleIcon,
  EyeIcon,
  MailIcon,
  PlusIcon,
  ReceiptIcon,
  RefreshCwIcon,
  SearchIcon,
  SettingsIcon,
  ShieldCheckIcon,
  ShoppingCartIcon,
  TrashIcon,
  XIcon,
} from '../../../shared/ui/icons'

type ActiveTab = 'inbox' | 'archived' | 'preferences'
type InboxFilter = 'all' | 'unread' | 'pinned'

const PLATFORM_CATEGORIES: NotificationCategory[] = [
  'Security',
  'Billing',
  'Operations',
  'Companies',
  'System',
]

const MERCHANT_CATEGORIES: NotificationCategory[] = [
  'Operations',
  'Inventory',
  'Sales',
  'Billing',
  'System',
]

function PinIcon({ filled = false, className = 'h-4 w-4' }: { filled?: boolean; className?: string }) {
  return (
    <svg
      fill={filled ? 'currentColor' : 'none'}
      viewBox="0 0 24 24"
      strokeWidth={1.75}
      stroke="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="M11.48 3.499a.562.562 0 0 1 1.04 0l2.125 5.111a.563.563 0 0 0 .475.345l5.518.442c.499.04.701.663.321.988l-4.204 3.602a.563.563 0 0 0-.182.557l1.285 5.385a.562.562 0 0 1-.84.61l-4.725-2.885a.562.562 0 0 0-.586 0L6.982 20.54a.562.562 0 0 1-.84-.61l1.285-5.386a.562.562 0 0 0-.182-.557l-4.204-3.602a.562.562 0 0 1 .321-.988l5.518-.442a.563.563 0 0 0 .475-.345L11.48 3.5Z"
      />
    </svg>
  )
}

function ArchiveIcon({ className = 'h-4 w-4' }: { className?: string }) {
  return (
    <svg
      fill="none"
      viewBox="0 0 24 24"
      strokeWidth={1.75}
      stroke="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path
        strokeLinecap="round"
        strokeLinejoin="round"
        d="m20.25 7.5-.625 10.632a2.25 2.25 0 0 1-2.247 2.118H6.622a2.25 2.25 0 0 1-2.247-2.118L3.75 7.5m8.25 3v6.75m0 0-3-3m3 3 3-3M3.375 7.5h17.25c.621 0 1.125-.504 1.125-1.125v-1.5c0-.621-.504-1.125-1.125-1.125H3.375c-.621 0-1.125.504-1.125 1.125v1.5c0 .621.504 1.125 1.125 1.125Z"
      />
    </svg>
  )
}

function CategoryGlyph({ category }: { category: NotificationCategory }) {
  const cls = 'h-4 w-4'
  switch (category) {
    case 'Security':
      return <ShieldCheckIcon className={cls} />
    case 'Billing':
      return <ReceiptIcon className={cls} />
    case 'Operations':
      return <RefreshCwIcon className={cls} />
    case 'Companies':
      return <BuildingIcon className={cls} />
    case 'Inventory':
      return <BoxesIcon className={cls} />
    case 'Sales':
      return <ShoppingCartIcon className={cls} />
    case 'System':
    default:
      return <SettingsIcon className={cls} />
  }
}

function categoryIconStyle(priority: NotificationPriority) {
  if (priority === 'Critical') return 'bg-rose-50 text-rose-700 border-rose-200/80'
  if (priority === 'High') return 'bg-amber-50 text-amber-800 border-amber-200/80'
  return 'bg-app text-ink-muted border-divider'
}

function priorityPill(priority: NotificationPriority) {
  if (priority === 'Critical') return 'bg-rose-50 text-rose-800 border border-rose-200/80'
  if (priority === 'High') return 'bg-amber-50 text-amber-900 border border-amber-200/80'
  return 'bg-app text-ink-muted border border-divider'
}

export function NotificationsPage() {
  const navigate = useNavigate()
  const { session } = useAuth()
  const isSuperAdmin = session?.activeBusiness.role === 'platform_operator'
  const scope: NotificationScope = isSuperAdmin ? 'platform' : 'merchant'

  const {
    notifications,
    notificationSettings,
    markNotificationRead,
    markAllNotificationsRead,
    toggleNotificationArchive,
    toggleNotificationPin,
    clearArchivedNotifications,
    updateNotificationPreference,
    updateNotificationSettings,
  } = useWorkspaceData()

  const [activeTab, setActiveTab] = useState<ActiveTab>('inbox')
  const [inboxFilter, setInboxFilter] = useState<InboxFilter>('all')
  const [categoryFilter, setCategoryFilter] = useState<'All' | NotificationCategory>('All')
  const [priorityFilter, setPriorityFilter] = useState<'All' | NotificationPriority>('All')
  const [searchQuery, setSearchQuery] = useState('')
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const categories = isSuperAdmin ? PLATFORM_CATEGORIES : MERCHANT_CATEGORIES

  const scopedNotifications = useMemo(
    () => notifications.filter((n) => n.scope === scope),
    [notifications, scope],
  )

  const inboxItems = useMemo(
    () => scopedNotifications.filter((n) => !n.archived),
    [scopedNotifications],
  )

  const archivedItems = useMemo(
    () => scopedNotifications.filter((n) => n.archived),
    [scopedNotifications],
  )

  const unreadCount = useMemo(
    () => inboxItems.filter((n) => !n.read).length,
    [inboxItems],
  )

  const criticalCount = useMemo(
    () => inboxItems.filter((n) => n.priority === 'Critical').length,
    [inboxItems],
  )

  const pinnedCount = useMemo(
    () => inboxItems.filter((n) => n.pinned).length,
    [inboxItems],
  )

  const scopedPreferences = useMemo(
    () => notificationSettings.preferences.filter((p) => p.scope === scope),
    [notificationSettings.preferences, scope],
  )

  const selectedNotification = useMemo(
    () => (selectedId ? scopedNotifications.find((n) => n.id === selectedId) : undefined),
    [selectedId, scopedNotifications],
  )

  const hasFilters =
    (activeTab === 'inbox' && inboxFilter !== 'all') ||
    categoryFilter !== 'All' ||
    priorityFilter !== 'All' ||
    searchQuery.trim() !== ''

  const visibleItems = useMemo(() => {
    const base = activeTab === 'archived' ? archivedItems : inboxItems
    const q = searchQuery.trim().toLowerCase()

    const filtered = base.filter((item) => {
      if (activeTab === 'inbox') {
        if (inboxFilter === 'unread' && item.read) return false
        if (inboxFilter === 'pinned' && !item.pinned) return false
      }
      if (categoryFilter !== 'All' && item.category !== categoryFilter) return false
      if (priorityFilter !== 'All' && item.priority !== priorityFilter) return false
      if (!q) return true
      return (
        item.title.toLowerCase().includes(q) ||
        item.message.toLowerCase().includes(q) ||
        item.source.toLowerCase().includes(q) ||
        (item.entityRef?.toLowerCase().includes(q) ?? false) ||
        item.category.toLowerCase().includes(q)
      )
    })

    // Sort pinned items first in Inbox while preserving recency order
    if (activeTab === 'inbox') {
      return [...filtered].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)))
    }
    return filtered
  }, [activeTab, archivedItems, inboxItems, inboxFilter, categoryFilter, priorityFilter, searchQuery])

  const resetFilters = () => {
    setInboxFilter('all')
    setCategoryFilter('All')
    setPriorityFilter('All')
    setSearchQuery('')
  }

  const openDetails = (item: AppNotification) => {
    setSelectedId(item.id)
    if (!item.read) {
      markNotificationRead(item.id, true)
    }
  }

  const handleOpenSource = (item: AppNotification) => {
    if (!item.read) {
      markNotificationRead(item.id, true)
    }
    if (item.actionPath) {
      navigate(item.actionPath)
    }
  }

  const handleMarkAllRead = () => {
    if (unreadCount === 0) return
    markAllNotificationsRead(scope)
    setNotice(`Marked all ${unreadCount} unread notification${unreadCount === 1 ? '' : 's'} as read.`)
  }

  const handleArchiveToggle = (item: AppNotification) => {
    toggleNotificationArchive(item.id)
    if (selectedId === item.id && !item.archived) {
      setSelectedId(null)
    }
    setNotice(
      item.archived
        ? `Restored "${item.title}" to your inbox.`
        : `Archived "${item.title}".`,
    )
  }

  const handleClearArchived = () => {
    if (archivedItems.length === 0) return
    const count = archivedItems.length
    clearArchivedNotifications(scope)
    setSelectedId(null)
    setNotice(`Cleared ${count} archived notification${count === 1 ? '' : 's'}.`)
  }

  return (
    <div className="space-y-5 pb-10">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            Notifications
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            {isSuperAdmin
              ? 'Monitor security incidents, overdue invoices, webhook failures, and platform activity'
              : 'Track cash shifts, low stock alerts, approval requests, and platform notices'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={handleMarkAllRead}
            disabled={unreadCount === 0}
            className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3 text-xs sm:text-sm font-semibold text-ink hover:bg-app transition disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer whitespace-nowrap"
          >
            <CheckCircleIcon className="h-4 w-4 text-emerald-700" />
            <span>Mark All Read</span>
          </button>

          {isSuperAdmin && (
            <Link
              to="/platform/announcements/new"
              className="inline-flex items-center gap-1.5 h-9 rounded-lg bg-primary px-3.5 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition whitespace-nowrap"
            >
              <PlusIcon className="h-4 w-4" />
              <span>Send Announcement</span>
            </Link>
          )}
        </div>
      </div>

      {notice && (
        <Alert variant="success" onDismiss={() => setNotice(null)} className="text-sm">
          {notice}
        </Alert>
      )}

      {/* 4 Uniform Clickable KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => {
            setActiveTab('inbox')
            setInboxFilter('unread')
            setPriorityFilter('All')
          }}
          className="text-left rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 hover:border-primary/40 transition cursor-pointer"
        >
          <p className="text-xs sm:text-sm font-bold text-black">Unread</p>
          <p
            className={`mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight tabular-nums ${
              unreadCount > 0 ? 'text-primary' : 'text-emerald-700'
            }`}
          >
            {unreadCount}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">
            {unreadCount > 0 ? 'Waiting for review' : 'All caught up'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('inbox')
            setInboxFilter('all')
            setPriorityFilter('Critical')
          }}
          className="text-left rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 hover:border-primary/40 transition cursor-pointer"
        >
          <p className="text-xs sm:text-sm font-bold text-black">Critical</p>
          <p
            className={`mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight tabular-nums ${
              criticalCount > 0 ? 'text-rose-700' : 'text-emerald-700'
            }`}
          >
            {criticalCount}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">Urgent action needed</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('inbox')
            setInboxFilter('pinned')
            setPriorityFilter('All')
          }}
          className="text-left rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 hover:border-primary/40 transition cursor-pointer"
        >
          <p className="text-xs sm:text-sm font-bold text-black">Pinned</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-amber-800 tabular-nums">
            {pinnedCount}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">Saved for follow-up</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setActiveTab('archived')
            setPriorityFilter('All')
          }}
          className="text-left rounded-xl border border-divider bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 hover:border-primary/40 transition cursor-pointer"
        >
          <p className="text-xs sm:text-sm font-bold text-black">Archived</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-ink tabular-nums">
            {archivedItems.length}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">Resolved &amp; dismissed</p>
        </button>
      </div>

      {/* Main Container: Tabs + Feed or Preferences */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        {/* Top Tab Strip */}
        <div className="px-4 sm:px-5 pt-3 border-b border-divider/80 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-1 -mb-px">
            <button
              type="button"
              onClick={() => setActiveTab('inbox')}
              className={`inline-flex items-center gap-2 px-3.5 py-2.5 text-xs sm:text-sm font-semibold border-b-2 transition cursor-pointer ${
                activeTab === 'inbox'
                  ? 'border-primary text-primary'
                  : 'border-transparent text-ink-muted hover:text-ink'
              }`}
            >
              <span>Inbox</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                  activeTab === 'inbox'
                    ? 'bg-selected/70 text-primary'
                    : 'bg-app text-ink-muted'
                }`}
              >
                {inboxItems.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('archived')}
              className={`inline-flex items-center gap-2 px-3.5 py-2.5 text-xs sm:text-sm font-semibold border-b-2 transition cursor-pointer ${
                activeTab === 'archived'
                  ? 'border-primary text-primary'
                  : 'border-transparent text-ink-muted hover:text-ink'
              }`}
            >
              <span>Archived</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums ${
                  activeTab === 'archived'
                    ? 'bg-selected/70 text-primary'
                    : 'bg-app text-ink-muted'
                }`}
              >
                {archivedItems.length}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('preferences')}
              className={`inline-flex items-center gap-2 px-3.5 py-2.5 text-xs sm:text-sm font-semibold border-b-2 transition cursor-pointer ${
                activeTab === 'preferences'
                  ? 'border-primary text-primary'
                  : 'border-transparent text-ink-muted hover:text-ink'
              }`}
            >
              <span>Alert Preferences</span>
            </button>
          </div>

          {activeTab === 'archived' && archivedItems.length > 0 && (
            <button
              type="button"
              onClick={handleClearArchived}
              className="mb-2 inline-flex items-center gap-1.5 h-8 rounded-lg border border-divider bg-surface px-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 transition cursor-pointer"
            >
              <TrashIcon className="h-3.5 w-3.5" />
              <span>Clear Archived</span>
            </button>
          )}
        </div>

        {/* Inbox / Archived View */}
        {activeTab !== 'preferences' ? (
          <>
            {/* Filter Toolbar */}
            <div className="px-4 sm:px-5 py-3.5 border-b border-divider/80 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
              <div className="flex flex-wrap items-center gap-2">
                {activeTab === 'inbox' && (
                  <div className="inline-flex rounded-lg border border-divider bg-app/70 p-0.5">
                    {(
                      [
                        { id: 'all', label: 'All' },
                        { id: 'unread', label: `Unread (${unreadCount})` },
                        { id: 'pinned', label: `Pinned (${pinnedCount})` },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setInboxFilter(opt.id)}
                        className={`h-7.5 rounded-md px-2.5 text-xs font-semibold transition cursor-pointer ${
                          inboxFilter === opt.id
                            ? 'bg-surface text-ink shadow-2xs'
                            : 'text-ink-muted hover:text-ink'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                )}

                <select
                  aria-label="Filter notifications by category"
                  value={categoryFilter}
                  onChange={(e) =>
                    setCategoryFilter(e.target.value as 'All' | NotificationCategory)
                  }
                  className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
                >
                  <option value="All">All Categories</option>
                  {categories.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>

                <select
                  aria-label="Filter notifications by priority"
                  value={priorityFilter}
                  onChange={(e) =>
                    setPriorityFilter(e.target.value as 'All' | NotificationPriority)
                  }
                  className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
                >
                  <option value="All">All Priorities</option>
                  <option value="Critical">Critical</option>
                  <option value="High">High</option>
                  <option value="Normal">Normal</option>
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

              <div className="relative w-full xl:w-68">
                <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted" />
                <input
                  type="text"
                  placeholder="Search alerts, references, companies..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="h-8.5 w-full rounded-lg border border-divider bg-surface pl-8 pr-3 text-xs text-ink focus:border-primary focus:outline-none"
                />
              </div>
            </div>

            {/* Notification Feed */}
            <div className="divide-y divide-divider/60">
              {visibleItems.length === 0 ? (
                <div className="py-12 px-4 text-center space-y-2">
                  <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-app border border-divider text-ink-muted">
                    <BellIcon className="h-5 w-5" />
                  </div>
                  <p className="text-sm font-semibold text-ink">
                    {activeTab === 'archived'
                      ? 'No archived notifications'
                      : hasFilters
                        ? 'No matching notifications'
                        : 'You are all caught up'}
                  </p>
                  <p className="text-xs text-ink-muted max-w-sm mx-auto">
                    {activeTab === 'archived'
                      ? 'Notifications you archive from your inbox will be kept here for reference.'
                      : hasFilters
                        ? 'Try clearing or adjusting your active filters to see more alerts.'
                        : 'New alerts from security, billing, sync queues, and operations will appear here.'}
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
                visibleItems.map((item) => {
                  const isUnread = !item.read && !item.archived
                  return (
                    <div
                      key={item.id}
                      className={`p-4 sm:px-5 transition-colors hover:bg-app/40 ${
                        isUnread
                          ? 'bg-primary/[0.025] border-l-[3px] border-l-primary'
                          : 'border-l-[3px] border-l-transparent'
                      }`}
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start gap-3">
                        {/* Category Icon */}
                        <div
                          className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${categoryIconStyle(
                            item.priority,
                          )}`}
                        >
                          <CategoryGlyph category={item.category} />
                        </div>

                        {/* Content */}
                        <div className="min-w-0 flex-1 space-y-1.5">
                          <div className="flex flex-wrap items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openDetails(item)}
                              className={`font-heading text-sm text-left hover:text-primary hover:underline cursor-pointer ${
                                isUnread ? 'font-bold text-ink' : 'font-semibold text-ink/90'
                              }`}
                            >
                              {item.title}
                            </button>

                            {isUnread && (
                              <span className="inline-flex rounded-full bg-selected/80 border border-primary/20 px-2 py-0.5 text-[10px] font-bold text-primary">
                                Unread
                              </span>
                            )}

                            <span
                              className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${priorityPill(
                                item.priority,
                              )}`}
                            >
                              {item.priority}
                            </span>

                            <span className="inline-flex rounded-full bg-app border border-divider px-2 py-0.5 text-[10px] font-semibold text-ink-muted">
                              {item.category}
                            </span>
                          </div>

                          <p className="text-xs sm:text-[13px] text-ink-muted leading-relaxed line-clamp-2">
                            {item.message}
                          </p>

                          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 text-[11px] text-ink-muted">
                            <span className="font-medium text-ink/80">{item.source}</span>
                            {item.entityRef && (
                              <span className="font-mono text-[11px] bg-app border border-divider/80 rounded px-1.5 py-0.2">
                                {item.entityRef}
                              </span>
                            )}
                            <span className="tabular-nums">{item.createdAt}</span>
                          </div>
                        </div>

                        {/* Icon-Only Row Actions */}
                        <div className="flex items-center gap-1 shrink-0 sm:pt-0.5">
                          {!item.archived && (
                            <button
                              type="button"
                              onClick={() => toggleNotificationPin(item.id)}
                              title={item.pinned ? 'Unpin notification' : 'Pin notification'}
                              aria-label={item.pinned ? 'Unpin notification' : 'Pin notification'}
                              className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition cursor-pointer ${
                                item.pinned
                                  ? 'border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100/70'
                                  : 'border-divider bg-surface text-ink-muted hover:bg-app hover:text-ink'
                              }`}
                            >
                              <PinIcon filled={Boolean(item.pinned)} className="h-3.5 w-3.5" />
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => openDetails(item)}
                            title="View notification details"
                            aria-label="View notification details"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-divider bg-surface text-ink-muted hover:bg-app hover:text-primary transition cursor-pointer"
                          >
                            <EyeIcon className="h-3.5 w-3.5" />
                          </button>

                          {!item.archived && (
                            <button
                              type="button"
                              onClick={() => markNotificationRead(item.id, !item.read)}
                              title={item.read ? 'Mark as unread' : 'Mark as read'}
                              aria-label={item.read ? 'Mark as unread' : 'Mark as read'}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-divider bg-surface text-ink-muted hover:bg-app hover:text-emerald-700 transition cursor-pointer"
                            >
                              {item.read ? (
                                <MailIcon className="h-3.5 w-3.5" />
                              ) : (
                                <CheckCircleIcon className="h-3.5 w-3.5" />
                              )}
                            </button>
                          )}

                          <button
                            type="button"
                            onClick={() => handleArchiveToggle(item)}
                            title={item.archived ? 'Restore to inbox' : 'Archive notification'}
                            aria-label={item.archived ? 'Restore to inbox' : 'Archive notification'}
                            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-divider bg-surface text-ink-muted hover:bg-app hover:text-ink transition cursor-pointer"
                          >
                            {item.archived ? (
                              <RefreshCwIcon className="h-3.5 w-3.5" />
                            ) : (
                              <ArchiveIcon className="h-3.5 w-3.5" />
                            )}
                          </button>

                          {item.actionPath && (
                            <button
                              type="button"
                              onClick={() => handleOpenSource(item)}
                              title={item.actionLabel || 'Open related page'}
                              aria-label={item.actionLabel || 'Open related page'}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-primary/25 bg-selected/40 text-primary hover:bg-primary hover:text-white transition cursor-pointer"
                            >
                              <ArrowRightIcon className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  )
                })
              )}
            </div>
          </>
        ) : (
          /* Preferences Tab */
          <div className="p-4 sm:p-6 space-y-6">
            {/* Delivery Cadence & Quiet Hours */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="rounded-xl border border-divider bg-app/35 p-4 space-y-2">
                <label
                  htmlFor="digest-frequency"
                  className="block font-heading text-sm font-bold text-ink"
                >
                  Email Summary Cadence
                </label>
                <p className="text-xs text-ink-muted">
                  Choose whether non-critical alerts email immediately or arrive in a scheduled summary.
                </p>
                <select
                  id="digest-frequency"
                  value={notificationSettings.digestFrequency}
                  onChange={(e) => {
                    updateNotificationSettings({
                      digestFrequency: e.target.value as
                        | 'Instant'
                        | 'Hourly Summary'
                        | 'Daily Digest',
                    })
                    setNotice(`Saved notification cadence: ${e.target.value}.`)
                  }}
                  className="mt-1 h-9 w-full sm:w-64 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink cursor-pointer"
                >
                  <option value="Instant">Instant (Real-Time)</option>
                  <option value="Hourly Summary">Hourly Summary</option>
                  <option value="Daily Digest">Daily Digest (08:00)</option>
                </select>
              </div>

              <div className="rounded-xl border border-divider bg-app/35 p-4 flex flex-col justify-between gap-3">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="font-heading text-sm font-bold text-ink">Quiet Hours</p>
                    <p className="text-xs text-ink-muted mt-0.5">
                      Pause SMS &amp; non-critical email alerts overnight. Critical security alerts always come through.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={notificationSettings.quietHoursEnabled}
                    aria-label="Toggle quiet hours"
                    onClick={() => {
                      const next = !notificationSettings.quietHoursEnabled
                      updateNotificationSettings({ quietHoursEnabled: next })
                      setNotice(next ? 'Quiet hours enabled.' : 'Quiet hours disabled.')
                    }}
                    className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors cursor-pointer ${
                      notificationSettings.quietHoursEnabled ? 'bg-primary' : 'bg-divider'
                    }`}
                  >
                    <span
                      className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                        notificationSettings.quietHoursEnabled ? 'translate-x-5' : 'translate-x-0'
                      }`}
                    />
                  </button>
                </div>

                {notificationSettings.quietHoursEnabled && (
                  <div className="flex items-center gap-2 pt-1">
                    <span className="text-xs font-medium text-ink-muted">Window:</span>
                    <select
                      aria-label="Select quiet hours window"
                      value={notificationSettings.quietHoursRange}
                      onChange={(e) => {
                        updateNotificationSettings({ quietHoursRange: e.target.value })
                        setNotice(`Quiet hours window updated to ${e.target.value}.`)
                      }}
                      className="h-8 rounded-lg border border-divider bg-surface px-2.5 text-xs font-semibold text-ink cursor-pointer"
                    >
                      <option value="21:00 – 06:00">21:00 – 06:00</option>
                      <option value="22:00 – 06:00">22:00 – 06:00</option>
                      <option value="23:00 – 07:00">23:00 – 07:00</option>
                    </select>
                  </div>
                )}
              </div>
            </div>

            {/* Channel Routing Table */}
            <div className="rounded-xl border border-divider overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-divider bg-app/50 text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                      <th className="py-3 px-4">Alert Category</th>
                      <th className="py-3 px-4 text-center w-28">In-App</th>
                      <th className="py-3 px-4 text-center w-28">Email</th>
                      <th className="py-3 px-4 text-center w-28">SMS</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-divider/60">
                    {scopedPreferences.map((pref) => (
                      <tr key={`${pref.scope}-${pref.category}`} className="hover:bg-app/25">
                        <td className="py-3.5 px-4">
                          <div className="flex items-start gap-3">
                            <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-app border border-divider text-ink-muted">
                              <CategoryGlyph category={pref.category} />
                            </div>
                            <div>
                              <p className="text-sm font-bold text-ink">{pref.label}</p>
                              <p className="text-xs text-ink-muted mt-0.5">{pref.description}</p>
                            </div>
                          </div>
                        </td>

                        {(['inApp', 'email', 'sms'] as const).map((channel) => {
                          const enabled = pref[channel]
                          const channelLabel =
                            channel === 'inApp' ? 'In-App' : channel === 'email' ? 'Email' : 'SMS'
                          return (
                            <td key={channel} className="py-3.5 px-4 text-center">
                              <button
                                type="button"
                                role="switch"
                                aria-checked={enabled}
                                aria-label={`Toggle ${channelLabel} alerts for ${pref.label}`}
                                onClick={() => {
                                  updateNotificationPreference(scope, pref.category, channel, !enabled)
                                  setNotice(
                                    `${!enabled ? 'Enabled' : 'Disabled'} ${channelLabel} alerts for ${pref.label}.`,
                                  )
                                }}
                                className={`relative inline-flex h-5.5 w-10 items-center rounded-full transition-colors cursor-pointer ${
                                  enabled ? 'bg-primary' : 'bg-divider'
                                }`}
                              >
                                <span
                                  className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                                    enabled ? 'translate-x-5' : 'translate-x-1'
                                  }`}
                                />
                              </button>
                            </td>
                          )
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Slide-Over Notification Detail Drawer */}
      {selectedNotification && (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-label="Notification details"
        >
          <div
            className="fixed inset-0 bg-black/40 backdrop-blur-[1px]"
            onClick={() => setSelectedId(null)}
            aria-hidden="true"
          />

          <div className="relative z-10 flex h-full w-full max-w-lg flex-col bg-surface shadow-2xl border-l border-divider">
            {/* Drawer Header */}
            <div className="flex items-start justify-between gap-3 border-b border-divider px-5 py-4">
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${priorityPill(
                      selectedNotification.priority,
                    )}`}
                  >
                    {selectedNotification.priority}
                  </span>
                  <span className="inline-flex rounded-full bg-app border border-divider px-2.5 py-0.5 text-[11px] font-semibold text-ink-muted">
                    {selectedNotification.category}
                  </span>
                  {selectedNotification.archived && (
                    <span className="inline-flex rounded-full bg-app border border-divider px-2.5 py-0.5 text-[11px] font-semibold text-ink-muted">
                      Archived
                    </span>
                  )}
                </div>
                <h2 className="font-heading text-base font-bold text-ink leading-snug">
                  {selectedNotification.title}
                </h2>
                <p className="text-xs text-ink-muted">
                  {selectedNotification.source} &middot; {selectedNotification.createdAt}
                </p>
              </div>

              <button
                type="button"
                onClick={() => setSelectedId(null)}
                aria-label="Close detail drawer"
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-divider text-ink-muted hover:bg-app hover:text-ink cursor-pointer"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>

            {/* Drawer Body */}
            <div className="flex-1 overflow-y-auto p-5 space-y-5">
              <div className="rounded-xl border border-divider bg-app/35 p-4 space-y-1.5">
                <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                  Summary
                </p>
                <p className="text-sm text-ink leading-relaxed">{selectedNotification.message}</p>
              </div>

              {/* Metadata Grid */}
              <div className="space-y-2.5">
                <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
                  Alert Metadata
                </p>
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-xl border border-divider bg-surface p-3">
                    <p className="text-[11px] text-ink-muted">Notification ID</p>
                    <p className="mt-0.5 text-xs font-bold font-mono text-ink">
                      {selectedNotification.id}
                    </p>
                  </div>
                  <div className="rounded-xl border border-divider bg-surface p-3">
                    <p className="text-[11px] text-ink-muted">Reference</p>
                    <p className="mt-0.5 text-xs font-bold font-mono text-ink">
                      {selectedNotification.entityRef || '—'}
                    </p>
                  </div>
                  {selectedNotification.meta?.map((entry) => (
                    <div
                      key={entry.label}
                      className="rounded-xl border border-divider bg-surface p-3"
                    >
                      <p className="text-[11px] text-ink-muted">{entry.label}</p>
                      <p className="mt-0.5 text-xs font-bold text-ink break-words">
                        {entry.value}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Drawer Footer */}
            <div className="border-t border-divider px-5 py-3.5 bg-app/30 flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {!selectedNotification.archived && (
                  <button
                    type="button"
                    onClick={() => toggleNotificationPin(selectedNotification.id)}
                    className="inline-flex items-center gap-1.5 h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
                  >
                    <PinIcon
                      filled={Boolean(selectedNotification.pinned)}
                      className={`h-3.5 w-3.5 ${
                        selectedNotification.pinned ? 'text-amber-600' : 'text-ink-muted'
                      }`}
                    />
                    <span>{selectedNotification.pinned ? 'Unpin' : 'Pin'}</span>
                  </button>
                )}

                {!selectedNotification.archived && (
                  <button
                    type="button"
                    onClick={() =>
                      markNotificationRead(selectedNotification.id, !selectedNotification.read)
                    }
                    className="inline-flex items-center gap-1.5 h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
                  >
                    <span>{selectedNotification.read ? 'Mark Unread' : 'Mark Read'}</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => handleArchiveToggle(selectedNotification)}
                  className="inline-flex items-center gap-1.5 h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
                >
                  <span>{selectedNotification.archived ? 'Restore' : 'Archive'}</span>
                </button>
              </div>

              {selectedNotification.actionPath && (
                <button
                  type="button"
                  onClick={() => handleOpenSource(selectedNotification)}
                  className="inline-flex items-center gap-1.5 h-8.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer"
                >
                  <span>{selectedNotification.actionLabel || 'Open Module'}</span>
                  <ArrowRightIcon className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default NotificationsPage
