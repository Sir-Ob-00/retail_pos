import { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import { Alert } from '../../../shared/ui/Alert'
import { TablePagination } from '../../../shared/ui/TablePagination'
import {
  AlertTriangleIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  BellIcon,
  CheckCircleIcon,
  EyeIcon,
  MailIcon,
  PlusIcon,
  RefreshCwIcon,
  SearchIcon,
  SettingsIcon,
  TrashIcon,
  XIcon,
} from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { canVisit } from '../../auth/lib/permissions'
import { LiveNotificationsView } from '../components/LiveNotificationsView'
import { NotificationDetailDrawer } from '../components/NotificationDetailDrawer'
import { NotificationPreferencesPanel } from '../components/NotificationPreferencesPanel'
import {
  ArchiveBoxSvg,
  CategoryGlyph,
  GridSvg,
  ListSvg,
  PushPinSvg,
} from '../components/notificationUi'
import {
  canRoleAccessNotification,
  categoryIconStyle,
  isInAppCategoryEnabled,
  priorityPill,
  type AppNotification,
  type NotificationCategory,
  type NotificationPriority,
  type NotificationScope,
} from '../data/initialNotifications'

type PageSection = 'feed' | 'preferences'
type FeedFolder = 'inbox' | 'archived'
type InboxQuickFilter = 'all' | 'unread' | 'pinned'
type FeedViewMode = 'cards' | 'list'

type ConfirmAction =
  | { type: 'clear_archived'; count: number }
  | { type: 'delete_one'; item: AppNotification }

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

export function NotificationsPage() {
  const { session } = useAuth()
  if (session?.activeBusiness.role === 'platform_operator') {
    return <LiveNotificationsView scope={{ kind: 'superadmin' }} />
  }
  return <MerchantNotificationsPage />
}

function MerchantNotificationsPage() {
  const navigate = useNavigate()
  const { session } = useAuth()
  const role = session?.activeBusiness.role
  const isSuperAdmin = role === 'platform_operator'
  const scope: NotificationScope = isSuperAdmin ? 'platform' : 'merchant'

  const {
    notifications,
    notificationSettings,
    markNotificationRead,
    markAllNotificationsRead,
    toggleNotificationArchive,
    archiveReadNotifications,
    toggleNotificationPin,
    deleteNotification,
    clearArchivedNotifications,
    updateNotificationPreference,
    updateNotificationSettings,
    resetNotificationPreferences,
  } = useWorkspaceData()

  const [pageSection, setPageSection] = useState<PageSection>('feed')
  const [folder, setFolder] = useState<FeedFolder>('inbox')
  const [inboxFilter, setInboxFilter] = useState<InboxQuickFilter>('all')
  const [categoryFilter, setCategoryFilter] = useState<'All' | NotificationCategory>('All')
  const [priorityFilter, setPriorityFilter] = useState<'All' | NotificationPriority>('All')
  const [searchQuery, setSearchQuery] = useState('')
  const [viewMode, setViewMode] = useState<FeedViewMode>('cards')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(9)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [confirmAction, setConfirmAction] = useState<ConfirmAction | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  useEffect(() => {
    if (!confirmAction) return
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setConfirmAction(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [confirmAction])

  const categories = isSuperAdmin ? PLATFORM_CATEGORIES : MERCHANT_CATEGORIES

  const scopedPreferences = useMemo(
    () => notificationSettings.preferences.filter((p) => p.scope === scope),
    [notificationSettings.preferences, scope],
  )

  const mutedPreferences = useMemo(
    () => scopedPreferences.filter((p) => !p.inApp),
    [scopedPreferences],
  )

  const roleAccessible = useMemo(
    () =>
      notifications.filter(
        (n) => n.scope === scope && canRoleAccessNotification(n, role),
      ),
    [notifications, scope, role],
  )

  const inboxItems = useMemo(
    () =>
      roleAccessible.filter(
        (n) => !n.archived && isInAppCategoryEnabled(scope, n.category, scopedPreferences),
      ),
    [roleAccessible, scope, scopedPreferences],
  )

  const mutedInboxCount = useMemo(
    () =>
      roleAccessible.filter(
        (n) => !n.archived && !isInAppCategoryEnabled(scope, n.category, scopedPreferences),
      ).length,
    [roleAccessible, scope, scopedPreferences],
  )

  const archivedItems = useMemo(
    () => roleAccessible.filter((n) => n.archived),
    [roleAccessible],
  )

  const unreadItems = useMemo(() => inboxItems.filter((n) => !n.read), [inboxItems])
  const readUnpinnedItems = useMemo(
    () => inboxItems.filter((n) => n.read && !n.pinned),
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

  const selectedNotification = useMemo(
    () => (selectedId ? roleAccessible.find((n) => n.id === selectedId) : undefined),
    [selectedId, roleAccessible],
  )

  const hasFilters =
    (folder === 'inbox' && inboxFilter !== 'all') ||
    categoryFilter !== 'All' ||
    priorityFilter !== 'All' ||
    searchQuery.trim() !== ''

  const visibleItems = useMemo(() => {
    const base = folder === 'archived' ? archivedItems : inboxItems
    const q = searchQuery.trim().toLowerCase()

    const filtered = base.filter((item) => {
      if (folder === 'inbox') {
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

    if (folder === 'inbox') {
      return [...filtered].sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)))
    }
    return filtered
  }, [folder, archivedItems, inboxItems, inboxFilter, categoryFilter, priorityFilter, searchQuery])

  const safePage = Math.min(currentPage, Math.max(1, Math.ceil(visibleItems.length / pageSize)))
  const paginatedItems = visibleItems.slice((safePage - 1) * pageSize, safePage * pageSize)

  const resetFilters = () => {
    setInboxFilter('all')
    setCategoryFilter('All')
    setPriorityFilter('All')
    setSearchQuery('')
    setCurrentPage(1)
  }

  const canOpenActionPath = (item: AppNotification) =>
    Boolean(item.actionPath && canVisit(role, item.actionPath))

  const openDetails = (item: AppNotification) => {
    setSelectedId(item.id)
    if (!item.read) {
      markNotificationRead(item.id, true)
    }
  }

  const handleOpenSource = (item: AppNotification) => {
    if (!canOpenActionPath(item) || !item.actionPath) return
    if (!item.read) {
      markNotificationRead(item.id, true)
    }
    navigate(item.actionPath)
  }

  const handleMarkAllRead = () => {
    if (unreadItems.length === 0) return
    markAllNotificationsRead(
      scope,
      unreadItems.map((n) => n.id),
    )
    setNotice(
      `Marked ${unreadItems.length} unread notification${unreadItems.length === 1 ? '' : 's'} as read.`,
    )
  }

  const handleArchiveRead = () => {
    if (readUnpinnedItems.length === 0) return
    const archivedCount = archiveReadNotifications(
      scope,
      readUnpinnedItems.map((n) => n.id),
    )
    if (archivedCount > 0) {
      setNotice(
        `Archived ${archivedCount} read notification${archivedCount === 1 ? '' : 's'} (pinned items kept in inbox).`,
      )
    }
  }

  const handleArchiveToggle = (item: AppNotification) => {
    toggleNotificationArchive(item.id)
    if (selectedId === item.id && !item.archived) {
      setSelectedId(null)
    }
    setNotice(
      item.archived ? `Restored "${item.title}" to your inbox.` : `Archived "${item.title}".`,
    )
  }

  const handleConfirmModal = () => {
    if (!confirmAction) return
    if (confirmAction.type === 'clear_archived') {
      const ids = archivedItems.map((n) => n.id)
      clearArchivedNotifications(scope, ids)
      setSelectedId(null)
      setNotice(
        `Permanently cleared ${confirmAction.count} archived notification${
          confirmAction.count === 1 ? '' : 's'
        }.`,
      )
    } else {
      deleteNotification(confirmAction.item.id)
      if (selectedId === confirmAction.item.id) {
        setSelectedId(null)
      }
      setNotice(`Deleted "${confirmAction.item.title}".`)
    }
    setConfirmAction(null)
  }

  const handleResetPreferences = () => {
    resetNotificationPreferences(scope)
    setNotice('Reset alert preferences to default settings.')
  }

  const isUnreadKpiActive =
    pageSection === 'feed' && folder === 'inbox' && inboxFilter === 'unread'
  const isCriticalKpiActive =
    pageSection === 'feed' && folder === 'inbox' && priorityFilter === 'Critical'
  const isPinnedKpiActive =
    pageSection === 'feed' && folder === 'inbox' && inboxFilter === 'pinned'
  const isArchivedKpiActive = pageSection === 'feed' && folder === 'archived'

  const renderRowActions = (item: AppNotification) => {
    const actionAllowed = canOpenActionPath(item)
    return (
      <div className="inline-flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
        {!item.archived && (
          <button
            type="button"
            onClick={() => toggleNotificationPin(item.id)}
            title={item.pinned ? 'Unpin notification' : 'Pin notification'}
            aria-label={item.pinned ? 'Unpin notification' : 'Pin notification'}
            className={`inline-flex h-7.5 w-7.5 items-center justify-center rounded-lg border transition cursor-pointer ${
              item.pinned
                ? 'border-amber-300 bg-amber-100 text-amber-800 hover:bg-amber-200/80'
                : 'border-amber-200/80 bg-amber-50 text-amber-700 hover:bg-amber-100'
            }`}
          >
            <PushPinSvg filled={Boolean(item.pinned)} className="h-3.5 w-3.5" />
          </button>
        )}

        <button
          type="button"
          onClick={() => openDetails(item)}
          title="View details"
          aria-label={`View ${item.title}`}
          className="inline-flex h-7.5 w-7.5 items-center justify-center rounded-lg border border-sky-200/80 bg-sky-50 text-sky-700 hover:bg-sky-100 transition cursor-pointer"
        >
          <EyeIcon className="h-3.5 w-3.5" />
        </button>

        {!item.archived && (
          <button
            type="button"
            onClick={() => markNotificationRead(item.id, !item.read)}
            title={item.read ? 'Mark as unread' : 'Mark as read'}
            aria-label={item.read ? `Mark ${item.title} unread` : `Mark ${item.title} read`}
            className="inline-flex h-7.5 w-7.5 items-center justify-center rounded-lg border border-emerald-200/80 bg-emerald-50 text-emerald-700 hover:bg-emerald-100 transition cursor-pointer"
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
          aria-label={item.archived ? `Restore ${item.title}` : `Archive ${item.title}`}
          className={`inline-flex h-7.5 w-7.5 items-center justify-center rounded-lg border transition cursor-pointer ${
            item.archived
              ? 'border-emerald-200/80 bg-emerald-50 text-emerald-700 hover:bg-emerald-100'
              : 'border-indigo-200/80 bg-indigo-50 text-indigo-700 hover:bg-indigo-100'
          }`}
        >
          {item.archived ? (
            <RefreshCwIcon className="h-3.5 w-3.5" />
          ) : (
            <ArchiveBoxSvg className="h-3.5 w-3.5" />
          )}
        </button>

        {item.archived && (
          <button
            type="button"
            onClick={() => setConfirmAction({ type: 'delete_one', item })}
            title="Delete permanently"
            aria-label={`Delete ${item.title}`}
            className="inline-flex h-7.5 w-7.5 items-center justify-center rounded-lg border border-rose-200/80 bg-rose-50 text-rose-700 hover:bg-rose-100 transition cursor-pointer"
          >
            <TrashIcon className="h-3.5 w-3.5" />
          </button>
        )}

        {actionAllowed && (
          <button
            type="button"
            onClick={() => handleOpenSource(item)}
            title={item.actionLabel || 'Open related page'}
            aria-label={item.actionLabel || `Open ${item.title}`}
            className="inline-flex h-7.5 w-7.5 items-center justify-center rounded-lg border border-primary/30 bg-selected/50 text-primary hover:bg-primary hover:text-white transition cursor-pointer"
          >
            <ArrowRightIcon className="h-3.5 w-3.5" />
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-5 pb-10">
      {/* Page Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            Notifications
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            {isSuperAdmin
              ? 'Monitor security alerts, overdue invoices, webhook failures, and platform activity'
              : 'Track open shifts, stock alerts, approval requests, and store notices'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {pageSection === 'feed' ? (
            <>
              <button
                type="button"
                onClick={handleMarkAllRead}
                disabled={unreadItems.length === 0}
                className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3 text-xs sm:text-sm font-medium text-ink hover:bg-app transition disabled:opacity-45 disabled:pointer-events-none cursor-pointer whitespace-nowrap"
              >
                <CheckCircleIcon className="h-3.5 w-3.5 text-emerald-700" />
                <span>Mark All Read</span>
              </button>

              <button
                type="button"
                onClick={handleArchiveRead}
                disabled={readUnpinnedItems.length === 0}
                className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3 text-xs sm:text-sm font-medium text-ink hover:bg-app transition disabled:opacity-45 disabled:pointer-events-none cursor-pointer whitespace-nowrap"
              >
                <ArchiveBoxSvg className="h-3.5 w-3.5 text-indigo-700" />
                <span>Archive Read</span>
              </button>

              <button
                type="button"
                onClick={() => setPageSection('preferences')}
                className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3 text-xs sm:text-sm font-medium text-ink hover:border-primary/40 hover:text-primary transition cursor-pointer whitespace-nowrap"
              >
                <SettingsIcon className="h-3.5 w-3.5 text-ink-muted" />
                <span>Preferences</span>
              </button>
            </>
          ) : (
            <button
              type="button"
              onClick={() => setPageSection('feed')}
              className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3 text-xs sm:text-sm font-semibold text-ink hover:bg-app transition cursor-pointer whitespace-nowrap"
            >
              <ArrowLeftIcon className="h-3.5 w-3.5" />
              <span>Back to Feed</span>
            </button>
          )}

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

      {/* 4 Compact Uniform White Clickable KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <button
          type="button"
          onClick={() => {
            setPageSection('feed')
            setFolder('inbox')
            setPriorityFilter('All')
            setInboxFilter((prev) => (isUnreadKpiActive || prev === 'unread' ? 'all' : 'unread'))
            setCurrentPage(1)
          }}
          className={`text-left rounded-xl border bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 transition cursor-pointer ${
            isUnreadKpiActive
              ? 'border-primary/60 ring-1 ring-primary/15'
              : 'border-divider hover:border-primary/40'
          }`}
        >
          <p className="text-xs sm:text-sm font-bold text-black">Unread</p>
          <p
            className={`mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight tabular-nums ${
              unreadItems.length > 0 ? 'text-primary' : 'text-emerald-700'
            }`}
          >
            {unreadItems.length}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">
            {unreadItems.length > 0 ? 'Waiting for review' : 'All caught up'}
          </p>
        </button>

        <button
          type="button"
          onClick={() => {
            setPageSection('feed')
            setFolder('inbox')
            setInboxFilter('all')
            setPriorityFilter((prev) => (prev === 'Critical' && folder === 'inbox' ? 'All' : 'Critical'))
            setCurrentPage(1)
          }}
          className={`text-left rounded-xl border bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 transition cursor-pointer ${
            isCriticalKpiActive
              ? 'border-primary/60 ring-1 ring-primary/15'
              : 'border-divider hover:border-primary/40'
          }`}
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
            setPageSection('feed')
            setFolder('inbox')
            setPriorityFilter('All')
            setInboxFilter((prev) => (isPinnedKpiActive || prev === 'pinned' ? 'all' : 'pinned'))
            setCurrentPage(1)
          }}
          className={`text-left rounded-xl border bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 transition cursor-pointer ${
            isPinnedKpiActive
              ? 'border-primary/60 ring-1 ring-primary/15'
              : 'border-divider hover:border-primary/40'
          }`}
        >
          <p className="text-xs sm:text-sm font-bold text-black">Pinned</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-amber-700 tabular-nums">
            {pinnedCount}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">Saved for follow-up</p>
        </button>

        <button
          type="button"
          onClick={() => {
            setPageSection('feed')
            setFolder((prev) => (prev === 'archived' ? 'inbox' : 'archived'))
            setInboxFilter('all')
            setPriorityFilter('All')
            setCurrentPage(1)
          }}
          className={`text-left rounded-xl border bg-surface px-3.5 py-3 sm:px-4 sm:py-3.5 transition cursor-pointer ${
            isArchivedKpiActive
              ? 'border-primary/60 ring-1 ring-primary/15'
              : 'border-divider hover:border-primary/40'
          }`}
        >
          <p className="text-xs sm:text-sm font-bold text-black">Archived</p>
          <p className="mt-1 font-heading text-base sm:text-lg xl:text-xl font-extrabold leading-tight text-ink tabular-nums">
            {archivedItems.length}
          </p>
          <p className="mt-1 text-[11px] text-ink-muted">Resolved &amp; dismissed</p>
        </button>
      </div>

      {/* Muted Categories Banner */}
      {pageSection === 'feed' && folder === 'inbox' && mutedPreferences.length > 0 && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between rounded-xl border border-amber-200/80 bg-amber-50/60 px-4 py-2.5 text-xs text-amber-900">
          <span>
            In-App alerts are muted for{' '}
            <strong>{mutedPreferences.map((p) => p.label).join(', ')}</strong>
            {mutedInboxCount > 0
              ? ` (${mutedInboxCount} alert${mutedInboxCount === 1 ? '' : 's'} hidden).`
              : '.'}
          </span>
          <button
            type="button"
            onClick={() => setPageSection('preferences')}
            className="self-start sm:self-auto font-semibold text-amber-900 underline hover:text-black cursor-pointer shrink-0"
          >
            Manage Preferences
          </button>
        </div>
      )}

      {pageSection === 'preferences' ? (
        <NotificationPreferencesPanel
          scope={scope}
          settings={notificationSettings}
          preferences={scopedPreferences}
          onUpdatePreference={updateNotificationPreference}
          onUpdateSettings={updateNotificationSettings}
          onResetDefaults={handleResetPreferences}
          onNotice={setNotice}
        />
      ) : (
        /* Feed Container */
        <section className="rounded-xl border border-divider bg-surface overflow-hidden">
          {/* Single Unified Filter Toolbar */}
          <div className="flex flex-col gap-2.5 xl:flex-row xl:items-center xl:justify-between border-b border-divider px-4 py-3">
            <div className="flex flex-wrap items-center gap-2 flex-1">
              {/* Folder Switcher: Inbox / Archived */}
              <div
                className="inline-flex rounded-lg border border-divider bg-app/60 p-0.5"
                role="group"
                aria-label="Notification folder"
              >
                <button
                  type="button"
                  onClick={() => {
                    setFolder('inbox')
                    setCurrentPage(1)
                  }}
                  aria-pressed={folder === 'inbox'}
                  className={`inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold transition cursor-pointer ${
                    folder === 'inbox'
                      ? 'bg-surface text-primary shadow-2xs'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <span>Inbox</span>
                  <span className="tabular-nums text-[11px] opacity-80">({inboxItems.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setFolder('archived')
                    setInboxFilter('all')
                    setCurrentPage(1)
                  }}
                  aria-pressed={folder === 'archived'}
                  className={`inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold transition cursor-pointer ${
                    folder === 'archived'
                      ? 'bg-surface text-primary shadow-2xs'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <span>Archived</span>
                  <span className="tabular-nums text-[11px] opacity-80">
                    ({archivedItems.length})
                  </span>
                </button>
              </div>

              {/* Search with Inline Clear X */}
              <div className="relative w-full sm:w-64">
                <SearchIcon className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted" />
                <input
                  type="text"
                  placeholder={
                    isSuperAdmin
                      ? 'Search alerts, references, companies...'
                      : 'Search alerts, references, sources...'
                  }
                  value={searchQuery}
                  onChange={(e) => {
                    setSearchQuery(e.target.value)
                    setCurrentPage(1)
                  }}
                  className="h-8.5 w-full rounded-lg border border-divider bg-surface pl-8.5 pr-7 text-xs text-ink focus:border-primary focus:outline-none"
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('')
                      setCurrentPage(1)
                    }}
                    aria-label="Clear search"
                    className="absolute right-2 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink cursor-pointer"
                  >
                    <XIcon className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <select
                aria-label="Filter notifications by category"
                value={categoryFilter}
                onChange={(e) => {
                  setCategoryFilter(e.target.value as 'All' | NotificationCategory)
                  setCurrentPage(1)
                }}
                className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink focus:border-primary focus:outline-none cursor-pointer"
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
                onChange={(e) => {
                  setPriorityFilter(e.target.value as 'All' | NotificationPriority)
                  setCurrentPage(1)
                }}
                className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink focus:border-primary focus:outline-none cursor-pointer"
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
                  className="inline-flex h-8.5 items-center gap-1 rounded-lg border border-divider bg-app/50 px-2.5 text-xs font-medium text-ink-muted hover:text-ink transition cursor-pointer"
                >
                  <XIcon className="h-3 w-3" />
                  <span>Clear</span>
                </button>
              )}
            </div>

            <div className="flex items-center justify-between xl:justify-end gap-2.5 shrink-0">
              {folder === 'archived' && archivedItems.length > 0 && (
                <button
                  type="button"
                  onClick={() =>
                    setConfirmAction({ type: 'clear_archived', count: archivedItems.length })
                  }
                  className="inline-flex items-center gap-1.5 h-8 rounded-lg border border-rose-200/80 bg-rose-50 px-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition cursor-pointer"
                >
                  <TrashIcon className="h-3.5 w-3.5" />
                  <span>Clear Archived</span>
                </button>
              )}

              <span className="text-xs text-ink-muted tabular-nums">
                {visibleItems.length} alert{visibleItems.length === 1 ? '' : 's'}
              </span>

              {/* Card / List Switcher */}
              <div
                className="inline-flex rounded-lg border border-divider bg-app/60 p-0.5"
                role="group"
                aria-label="View mode"
              >
                <button
                  type="button"
                  onClick={() => setViewMode('cards')}
                  aria-pressed={viewMode === 'cards'}
                  title="Card view"
                  className={`inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold transition cursor-pointer ${
                    viewMode === 'cards'
                      ? 'bg-surface text-primary shadow-2xs'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <GridSvg />
                  <span>Cards</span>
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('list')}
                  aria-pressed={viewMode === 'list'}
                  title="List view"
                  className={`inline-flex h-7 items-center gap-1.5 rounded-md px-2.5 text-xs font-semibold transition cursor-pointer ${
                    viewMode === 'list'
                      ? 'bg-surface text-primary shadow-2xs'
                      : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <ListSvg />
                  <span>List</span>
                </button>
              </div>
            </div>
          </div>

          {/* Empty State */}
          {visibleItems.length === 0 ? (
            <div className="py-12 px-4 text-center space-y-2">
              <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-app border border-divider text-ink-muted">
                <BellIcon className="h-5 w-5" />
              </div>
              <p className="font-heading text-sm font-bold text-ink">
                {folder === 'archived'
                  ? 'No archived notifications'
                  : hasFilters
                    ? 'No matching notifications'
                    : 'You are all caught up'}
              </p>
              <p className="text-xs text-ink-muted max-w-sm mx-auto">
                {folder === 'archived'
                  ? 'Notifications you archive from your inbox will be kept here for reference.'
                  : hasFilters
                    ? 'Try clearing or adjusting your active filters to see more alerts.'
                    : 'New alerts for your role and active categories will appear here.'}
              </p>
              {hasFilters && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-1 inline-flex items-center h-8.5 rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-primary hover:bg-app transition cursor-pointer"
                >
                  Clear Filters
                </button>
              )}
            </div>
          ) : viewMode === 'cards' ? (
            /* Compact 3-per-row Cards */
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5 p-4">
              {paginatedItems.map((item) => {
                const isUnread = !item.read && !item.archived
                return (
                  <div
                    key={item.id}
                    onClick={() => openDetails(item)}
                    className={`relative rounded-xl border p-3.5 hover:border-primary/40 hover:shadow-xs transition cursor-pointer flex flex-col justify-between gap-3 ${
                      isUnread
                        ? 'border-primary/35 bg-primary/[0.02]'
                        : 'border-divider bg-surface'
                    }`}
                  >
                    {/* Top-Right Priority Pill */}
                    <span
                      className={`absolute top-3 right-3 inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${priorityPill(
                        item.priority,
                      )}`}
                    >
                      {item.priority}
                    </span>

                    {/* Card Header */}
                    <div className="space-y-2">
                      <div className="flex items-start gap-2.5 pr-16 min-w-0">
                        <div
                          className={`mt-0.5 flex h-8.5 w-8.5 shrink-0 items-center justify-center rounded-lg border ${categoryIconStyle(
                            item.priority,
                          )}`}
                        >
                          <CategoryGlyph category={item.category} className="h-4 w-4" />
                        </div>
                        <div className="min-w-0">
                          <h3
                            className={`font-heading text-sm leading-snug line-clamp-2 ${
                              isUnread ? 'font-bold text-ink' : 'font-semibold text-ink/90'
                            }`}
                          >
                            {item.title}
                          </h3>
                          <p className="text-[11px] text-ink-muted mt-0.5 truncate">
                            {item.category} · {item.createdAt}
                            {isUnread ? ' · Unread' : ''}
                          </p>
                        </div>
                      </div>

                      <p className="text-xs text-ink-muted leading-relaxed line-clamp-2">
                        {item.message}
                      </p>
                    </div>

                    {/* Footer: Source + Semantic Icon Actions */}
                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-divider/60">
                      <span className="text-[11px] font-medium text-ink-muted truncate">
                        {item.source}
                      </span>
                      {renderRowActions(item)}
                    </div>
                  </div>
                )
              })}
            </div>
          ) : (
            /* Simplified List View */
            <div className="divide-y divide-divider/60">
              {paginatedItems.map((item) => {
                const isUnread = !item.read && !item.archived
                return (
                  <div
                    key={item.id}
                    onClick={() => openDetails(item)}
                    className={`p-4 sm:px-5 transition-colors hover:bg-app/40 cursor-pointer ${
                      isUnread
                        ? 'bg-primary/[0.025] border-l-[3px] border-l-primary'
                        : 'border-l-[3px] border-l-transparent'
                    }`}
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                      <div
                        className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border ${categoryIconStyle(
                          item.priority,
                        )}`}
                      >
                        <CategoryGlyph category={item.category} />
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`font-heading text-sm ${
                              isUnread ? 'font-bold text-ink' : 'font-semibold text-ink/90'
                            }`}
                          >
                            {item.title}
                          </span>
                          <span
                            className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-semibold ${priorityPill(
                              item.priority,
                            )}`}
                          >
                            {item.priority}
                          </span>
                        </div>
                        <p className="text-xs text-ink-muted line-clamp-1">{item.message}</p>
                        <p className="text-[11px] text-ink-muted">
                          <span className="font-medium text-ink/80">{item.source}</span> ·{' '}
                          {item.category} · <span className="tabular-nums">{item.createdAt}</span>
                        </p>
                      </div>

                      <div className="shrink-0">{renderRowActions(item)}</div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}

          {visibleItems.length > pageSize && (
            <TablePagination
              currentPage={safePage}
              totalItems={visibleItems.length}
              pageSize={pageSize}
              pageSizeOptions={[9, 18, 27]}
              onPageChange={setCurrentPage}
              onPageSizeChange={(size) => {
                setPageSize(size)
                setCurrentPage(1)
              }}
              itemLabel="notifications"
            />
          )}
        </section>
      )}

      {/* Slide-Over Detail Drawer */}
      {selectedNotification && (
        <NotificationDetailDrawer
          notification={selectedNotification}
          canOpenAction={canOpenActionPath(selectedNotification)}
          onClose={() => setSelectedId(null)}
          onTogglePin={toggleNotificationPin}
          onToggleRead={markNotificationRead}
          onToggleArchive={handleArchiveToggle}
          onRequestDelete={(item) => setConfirmAction({ type: 'delete_one', item })}
          onOpenSource={handleOpenSource}
        />
      )}

      {/* Destructive Confirmation Dialog */}
      {confirmAction && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="confirm-notification-action-title"
          onClick={() => setConfirmAction(null)}
        >
          <div
            className="w-full max-w-md rounded-xl border border-divider bg-surface shadow-xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <div className="flex items-center gap-2">
                <AlertTriangleIcon className="h-4.5 w-4.5 text-rose-700" />
                <h2
                  id="confirm-notification-action-title"
                  className="font-heading text-sm font-bold text-black"
                >
                  {confirmAction.type === 'clear_archived'
                    ? 'Clear Archived Notifications'
                    : 'Delete Notification'}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                aria-label="Close dialog"
                className="text-ink-muted hover:text-ink cursor-pointer"
              >
                <XIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 text-xs sm:text-sm text-ink-muted">
              {confirmAction.type === 'clear_archived' ? (
                <p>
                  Permanently remove all{' '}
                  <strong className="text-ink">
                    {confirmAction.count} archived notification
                    {confirmAction.count === 1 ? '' : 's'}
                  </strong>
                  ? This action cannot be undone.
                </p>
              ) : (
                <p>
                  Permanently delete{' '}
                  <strong className="text-ink">{confirmAction.item.title}</strong>? This action
                  cannot be undone.
                </p>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-divider px-5 py-3 bg-app/30">
              <button
                type="button"
                onClick={() => setConfirmAction(null)}
                className="inline-flex h-9 items-center rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmModal}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-rose-600 px-3.5 text-xs font-semibold text-white hover:bg-rose-700 transition cursor-pointer"
              >
                <TrashIcon className="h-3.5 w-3.5" />
                <span>
                  {confirmAction.type === 'clear_archived' ? 'Clear Archived' : 'Delete'}
                </span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

export default NotificationsPage
