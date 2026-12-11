import { useEffect } from 'react'
import {
  ArrowRightIcon,
  CheckCircleIcon,
  MailIcon,
  RefreshCwIcon,
  TrashIcon,
  XIcon,
} from '../../../shared/ui/icons'
import { priorityPill, type AppNotification } from '../data/initialNotifications'
import { ArchiveBoxSvg, PushPinSvg } from './notificationUi'

interface NotificationDetailDrawerProps {
  notification: AppNotification
  canOpenAction: boolean
  onClose: () => void
  onTogglePin: (id: string) => void
  onToggleRead: (id: string, read: boolean) => void
  onToggleArchive: (item: AppNotification) => void
  onRequestDelete: (item: AppNotification) => void
  onOpenSource: (item: AppNotification) => void
}

export function NotificationDetailDrawer({
  notification,
  canOpenAction,
  onClose,
  onTogglePin,
  onToggleRead,
  onToggleArchive,
  onRequestDelete,
  onOpenSource,
}: NotificationDetailDrawerProps) {
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [onClose])

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="notification-detail-title"
    >
      <div
        className="fixed inset-0 bg-black/40 backdrop-blur-[1px]"
        onClick={onClose}
        aria-hidden="true"
      />

      <div className="relative z-10 flex h-full w-full max-w-lg flex-col bg-surface shadow-2xl border-l border-divider">
        {/* Drawer Header */}
        <div className="flex items-start justify-between gap-3 bg-gray-200/80 border-b border-divider px-5 py-4">
          <div className="space-y-1.5 min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${priorityPill(
                  notification.priority,
                )}`}
              >
                {notification.priority}
              </span>
              <span className="inline-flex rounded-full bg-surface border border-divider px-2.5 py-0.5 text-[11px] font-semibold text-ink-muted">
                {notification.category}
              </span>
              {notification.pinned && !notification.archived && (
                <span className="inline-flex rounded-full bg-amber-50 border border-amber-200/80 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                  Pinned
                </span>
              )}
              {notification.archived && (
                <span className="inline-flex rounded-full bg-surface border border-divider px-2.5 py-0.5 text-[11px] font-semibold text-ink-muted">
                  Archived
                </span>
              )}
            </div>
            <h2
              id="notification-detail-title"
              className="font-heading text-base font-bold text-black leading-snug"
            >
              {notification.title}
            </h2>
            <p className="text-xs text-ink-muted">
              {notification.source} &middot; {notification.createdAt}
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close detail drawer"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-divider bg-surface text-ink-muted hover:bg-app hover:text-ink cursor-pointer"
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
            <p className="text-sm text-ink leading-relaxed">{notification.message}</p>
          </div>

          <div className="space-y-2.5">
            <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
              Alert Metadata
            </p>
            <div className="grid grid-cols-2 gap-2.5">
              <div className="rounded-xl border border-divider bg-surface p-3">
                <p className="text-[11px] text-ink-muted">Notification ID</p>
                <p className="mt-0.5 text-xs font-bold font-mono text-ink">{notification.id}</p>
              </div>
              <div className="rounded-xl border border-divider bg-surface p-3">
                <p className="text-[11px] text-ink-muted">Reference</p>
                <p className="mt-0.5 text-xs font-bold font-mono text-ink">
                  {notification.entityRef || '—'}
                </p>
              </div>
              {notification.meta?.map((entry) => (
                <div key={entry.label} className="rounded-xl border border-divider bg-surface p-3">
                  <p className="text-[11px] text-ink-muted">{entry.label}</p>
                  <p className="mt-0.5 text-xs font-bold text-ink break-words">{entry.value}</p>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Drawer Footer */}
        <div className="border-t border-divider px-5 py-3.5 bg-app/30 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            {!notification.archived && (
              <button
                type="button"
                onClick={() => onTogglePin(notification.id)}
                className={`inline-flex items-center gap-1.5 h-8.5 rounded-lg border px-2.5 text-xs font-semibold transition cursor-pointer ${
                  notification.pinned
                    ? 'border-amber-200/80 bg-amber-50 text-amber-800 hover:bg-amber-100'
                    : 'border-divider bg-surface text-ink hover:bg-app'
                }`}
              >
                <PushPinSvg filled={Boolean(notification.pinned)} className="h-3.5 w-3.5" />
                <span>{notification.pinned ? 'Unpin' : 'Pin'}</span>
              </button>
            )}

            {!notification.archived && (
              <button
                type="button"
                onClick={() => onToggleRead(notification.id, !notification.read)}
                className="inline-flex items-center gap-1.5 h-8.5 rounded-lg border border-emerald-200/80 bg-emerald-50 px-2.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 transition cursor-pointer"
              >
                {notification.read ? (
                  <MailIcon className="h-3.5 w-3.5" />
                ) : (
                  <CheckCircleIcon className="h-3.5 w-3.5" />
                )}
                <span>{notification.read ? 'Mark Unread' : 'Mark Read'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => onToggleArchive(notification)}
              className="inline-flex items-center gap-1.5 h-8.5 rounded-lg border border-indigo-200/80 bg-indigo-50 px-2.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 transition cursor-pointer"
            >
              {notification.archived ? (
                <RefreshCwIcon className="h-3.5 w-3.5" />
              ) : (
                <ArchiveBoxSvg className="h-3.5 w-3.5" />
              )}
              <span>{notification.archived ? 'Restore' : 'Archive'}</span>
            </button>

            {notification.archived && (
              <button
                type="button"
                onClick={() => onRequestDelete(notification)}
                className="inline-flex items-center gap-1.5 h-8.5 rounded-lg border border-rose-200/80 bg-rose-50 px-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition cursor-pointer"
              >
                <TrashIcon className="h-3.5 w-3.5" />
                <span>Delete</span>
              </button>
            )}
          </div>

          {canOpenAction && notification.actionPath && (
            <button
              type="button"
              onClick={() => onOpenSource(notification)}
              className="inline-flex items-center gap-1.5 h-8.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer"
            >
              <span>{notification.actionLabel || 'Open Page'}</span>
              <ArrowRightIcon className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}
