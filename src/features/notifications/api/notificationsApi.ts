import {
  apiRequest,
  unwrapEnvelope,
  type ApiSuccessEnvelope,
} from '../../../shared/api/httpClient'

export type NotificationInboxScope =
  | { kind: 'superadmin' }
  | { kind: 'business'; businessId: string }

export type LiveNotificationCategory =
  | 'staff'
  | 'security'
  | 'inventory'
  | 'sales'
  | 'billing'
  | 'system'

export type LiveNotificationPriority = 'low' | 'normal' | 'high'
export type LiveNotificationStatusFilter = 'all' | 'unread' | 'pinned' | 'archived'
export type LiveDigestFrequency = 'realtime' | 'hourly' | 'daily'

export const LIVE_NOTIFICATION_CATEGORIES: LiveNotificationCategory[] = [
  'staff',
  'security',
  'inventory',
  'sales',
  'billing',
  'system',
]

export interface LiveNotification {
  id: string
  title: string
  message: string
  type: string
  category: LiveNotificationCategory
  priority: LiveNotificationPriority
  read: boolean
  pinned: boolean
  archived: boolean
  archivedAt: string | null
  createdAt: string
}

export interface ListNotificationsParams {
  status?: LiveNotificationStatusFilter
  category?: LiveNotificationCategory
  priority?: LiveNotificationPriority
  search?: string
  cursor?: string | null
  limit?: number
  signal?: AbortSignal
}

export interface ListNotificationsResult {
  notifications: LiveNotification[]
  unreadCount: number
  nextCursor: string | null
  hasMore: boolean
}

export interface NotificationChannelPref {
  inApp: boolean
  email: boolean
  sms: boolean
}

export interface QuietHoursRange {
  start: string
  end: string
}

export interface LiveNotificationPreferences {
  categories: Partial<Record<LiveNotificationCategory, NotificationChannelPref>>
  digestFrequency: LiveDigestFrequency
  quietHoursEnabled: boolean
  quietHoursRange: QuietHoursRange | null
  version: number
}

export interface UpdateNotificationPreferencesPayload {
  categories?: Partial<Record<LiveNotificationCategory, Partial<NotificationChannelPref>>>
  digestFrequency?: LiveDigestFrequency
  quietHoursEnabled?: boolean
  quietHoursRange?: QuietHoursRange | null
}

interface NotificationsListMeta {
  requestId?: string
  unreadCount?: number
  nextCursor?: string | null
  hasMore?: boolean
}

interface NotificationsListEnvelope {
  data: LiveNotification[]
  meta?: NotificationsListMeta
}

export const NOTIFICATIONS_UNREAD_EVENT = 'retail_pos:notifications_unread_updated'

export function broadcastUnreadCount(count: number) {
  if (typeof window === 'undefined') return
  window.dispatchEvent(new CustomEvent<number>(NOTIFICATIONS_UNREAD_EVENT, { detail: count }))
}

function scopePrefix(scope: NotificationInboxScope): string {
  if (scope.kind === 'superadmin') return '/superadmin'
  return `/businesses/${encodeURIComponent(scope.businessId)}`
}

export async function listNotifications(
  token: string,
  scope: NotificationInboxScope,
  params: ListNotificationsParams = {},
): Promise<ListNotificationsResult> {
  const query = new URLSearchParams()
  if (params.status) query.set('status', params.status)
  if (params.category) query.set('category', params.category)
  if (params.priority) query.set('priority', params.priority)
  if (params.search?.trim()) query.set('search', params.search.trim())
  if (params.cursor) query.set('cursor', params.cursor)
  if (typeof params.limit === 'number') {
    query.set('limit', String(Math.min(100, Math.max(1, params.limit))))
  }

  const qs = query.toString()
  const base = `${scopePrefix(scope)}/notifications`
  const path = qs ? `${base}?${qs}` : base
  const response = await apiRequest<NotificationsListEnvelope>(path, {
    method: 'GET',
    token,
    signal: params.signal,
  })

  const unreadCount =
    typeof response?.meta?.unreadCount === 'number' ? response.meta.unreadCount : 0

  return {
    notifications: Array.isArray(response?.data) ? response.data : [],
    unreadCount,
    nextCursor: response?.meta?.nextCursor ?? null,
    hasMore: Boolean(response?.meta?.hasMore),
  }
}

export async function markAllNotificationsRead(
  token: string,
  scope: NotificationInboxScope,
  body?: { ids?: string[]; throughCreatedAt?: string },
): Promise<{ updated: number }> {
  const response = await apiRequest<ApiSuccessEnvelope<{ updated: number }>>(
    `${scopePrefix(scope)}/notifications/read-all`,
    {
      method: 'POST',
      token,
      body: body ?? {},
    },
  )
  return unwrapEnvelope(response)
}

export async function archiveReadNotifications(
  token: string,
  scope: NotificationInboxScope,
  body?: { ids?: string[] },
): Promise<{ archived: number }> {
  const response = await apiRequest<ApiSuccessEnvelope<{ archived: number }>>(
    `${scopePrefix(scope)}/notifications/archive-read`,
    {
      method: 'POST',
      token,
      body: body ?? {},
    },
  )
  return unwrapEnvelope(response)
}

export async function clearArchivedNotifications(
  token: string,
  scope: NotificationInboxScope,
  body?: { ids?: string[] },
): Promise<{ deleted: number }> {
  const response = await apiRequest<ApiSuccessEnvelope<{ deleted: number }>>(
    `${scopePrefix(scope)}/notifications/archived`,
    {
      method: 'DELETE',
      token,
      body: body ?? {},
    },
  )
  return unwrapEnvelope(response)
}

export async function patchNotification(
  token: string,
  scope: NotificationInboxScope,
  notificationId: string,
  body: { read?: boolean; pinned?: boolean; archived?: boolean },
): Promise<LiveNotification> {
  const response = await apiRequest<ApiSuccessEnvelope<LiveNotification>>(
    `${scopePrefix(scope)}/notifications/${encodeURIComponent(notificationId)}`,
    {
      method: 'PATCH',
      token,
      body,
    },
  )
  return unwrapEnvelope(response)
}

export async function deleteNotification(
  token: string,
  scope: NotificationInboxScope,
  notificationId: string,
): Promise<void> {
  await apiRequest<void>(
    `${scopePrefix(scope)}/notifications/${encodeURIComponent(notificationId)}`,
    {
      method: 'DELETE',
      token,
    },
  )
}

export async function getNotificationPreferences(
  token: string,
  scope: NotificationInboxScope,
  signal?: AbortSignal,
): Promise<LiveNotificationPreferences> {
  const response = await apiRequest<ApiSuccessEnvelope<LiveNotificationPreferences>>(
    `${scopePrefix(scope)}/notification-preferences`,
    {
      method: 'GET',
      token,
      signal,
    },
  )
  return unwrapEnvelope(response)
}

export async function updateNotificationPreferences(
  token: string,
  scope: NotificationInboxScope,
  version: number,
  body: UpdateNotificationPreferencesPayload,
): Promise<LiveNotificationPreferences> {
  const response = await apiRequest<ApiSuccessEnvelope<LiveNotificationPreferences>>(
    `${scopePrefix(scope)}/notification-preferences`,
    {
      method: 'PATCH',
      token,
      ifMatch: version,
      body,
    },
  )
  return unwrapEnvelope(response)
}

export async function resetNotificationPreferences(
  token: string,
  scope: NotificationInboxScope,
): Promise<LiveNotificationPreferences> {
  const response = await apiRequest<ApiSuccessEnvelope<LiveNotificationPreferences>>(
    `${scopePrefix(scope)}/notification-preferences/reset`,
    {
      method: 'POST',
      token,
      body: {},
    },
  )
  return unwrapEnvelope(response)
}
