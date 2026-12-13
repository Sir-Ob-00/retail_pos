import { useEffect, useState } from 'react'
import {
  listNotifications,
  NOTIFICATIONS_UNREAD_EVENT,
  type NotificationInboxScope,
} from '../api/notificationsApi'

export function useLiveUnreadCount(
  token: string | undefined,
  scope: NotificationInboxScope | null,
): number | null {
  const [unreadCount, setUnreadCount] = useState<number | null>(null)

  const scopeKind = scope?.kind ?? null
  const scopeBusinessId = scope?.kind === 'business' ? scope.businessId : ''

  useEffect(() => {
    if (!token || !scopeKind) return

    const resolvedScope: NotificationInboxScope =
      scopeKind === 'superadmin'
        ? { kind: 'superadmin' }
        : { kind: 'business', businessId: scopeBusinessId }

    const controller = new AbortController()
    let active = true

    ;(async () => {
      try {
        const res = await listNotifications(token, resolvedScope, {
          status: 'unread',
          limit: 1,
          signal: controller.signal,
        })
        if (active) setUnreadCount(res.unreadCount)
      } catch {
        // Silently ignore background badge fetch failures
      }
    })()

    const onUpdated = (event: Event) => {
      const custom = event as CustomEvent<number>
      if (typeof custom.detail === 'number') {
        setUnreadCount(custom.detail)
      }
    }
    window.addEventListener(NOTIFICATIONS_UNREAD_EVENT, onUpdated)

    return () => {
      active = false
      controller.abort()
      window.removeEventListener(NOTIFICATIONS_UNREAD_EVENT, onUpdated)
    }
  }, [token, scopeKind, scopeBusinessId])

  return scopeKind ? unreadCount : null
}
