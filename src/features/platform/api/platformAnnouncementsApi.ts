import { apiRequest, unwrapEnvelope } from '../../../shared/api/httpClient'
import {
  buildQuery,
  compact,
  toCursorPage,
  type CursorListEnvelope,
  type CursorPage,
  type CursorParams,
  type Envelope,
} from '../../../shared/api/apiHelpers'

export type AnnouncementCategory = 'update' | 'general' | 'maintenance' | 'billing' | 'security'
export type AnnouncementAudience = 'owners' | 'managers' | 'everyone'
export type AnnouncementStatus = 'draft' | 'scheduled' | 'published' | 'archived'

export const ANNOUNCEMENT_CATEGORY_LABELS: Record<AnnouncementCategory, string> = {
  update: 'Product update',
  general: 'General',
  maintenance: 'Maintenance',
  billing: 'Billing',
  security: 'Security',
}

export const ANNOUNCEMENT_AUDIENCE_LABELS: Record<AnnouncementAudience, string> = {
  owners: 'Business owners',
  managers: 'Owners & managers',
  everyone: 'Everyone',
}

export interface PlatformAnnouncement {
  id: string
  title: string
  message: string
  category: AnnouncementCategory
  audience: AnnouncementAudience
  status: AnnouncementStatus
  publishAt: string | null
  publishedAt: string | null
  recipientCount: number
  archivedAt: string | null
  createdBy?: { id: string; fullName: string }
  version: number
  createdAt: string
  updatedAt: string
}

export interface AnnouncementPayload {
  title: string
  message: string
  category: AnnouncementCategory
  audience?: AnnouncementAudience
  /** ISO time to schedule; null/omitted keeps it a draft. */
  publishAt?: string | null
}

const BASE = '/superadmin/announcements'
const idPath = (id: string, sub = '') => `${BASE}/${encodeURIComponent(id)}${sub}`

export async function listAnnouncements(
  token: string,
  params: CursorParams & { status?: AnnouncementStatus; search?: string } = {},
): Promise<CursorPage<PlatformAnnouncement>> {
  const qs = buildQuery({ status: params.status, search: params.search, cursor: params.cursor, limit: params.limit })
  const res = await apiRequest<CursorListEnvelope<PlatformAnnouncement>>(`${BASE}${qs}`, {
    token,
    signal: params.signal,
  })
  return toCursorPage(res)
}

export async function createAnnouncement(token: string, payload: AnnouncementPayload) {
  const res = await apiRequest<Envelope<PlatformAnnouncement>>(BASE, {
    method: 'POST',
    token,
    body: compact({
      title: payload.title.trim(),
      message: payload.message.trim(),
      category: payload.category,
      audience: payload.audience,
      publishAt: payload.publishAt,
    }),
  })
  return unwrapEnvelope(res)
}

export async function getAnnouncement(token: string, id: string, signal?: AbortSignal) {
  const res = await apiRequest<Envelope<PlatformAnnouncement>>(idPath(id), { token, signal })
  return unwrapEnvelope(res)
}

export async function updateAnnouncement(
  token: string,
  id: string,
  version: number,
  payload: Partial<AnnouncementPayload>,
) {
  const res = await apiRequest<Envelope<PlatformAnnouncement>>(idPath(id), {
    method: 'PATCH',
    token,
    ifMatch: version,
    body: compact({
      title: payload.title?.trim(),
      message: payload.message?.trim(),
      category: payload.category,
      audience: payload.audience,
      publishAt: payload.publishAt,
    }),
  })
  return unwrapEnvelope(res)
}

export async function publishAnnouncement(token: string, id: string, version: number) {
  const res = await apiRequest<Envelope<PlatformAnnouncement>>(idPath(id, '/publish'), {
    method: 'POST',
    token,
    ifMatch: version,
  })
  return unwrapEnvelope(res)
}

export async function archiveAnnouncement(token: string, id: string, version: number) {
  const res = await apiRequest<Envelope<PlatformAnnouncement>>(idPath(id, '/archive'), {
    method: 'POST',
    token,
    ifMatch: version,
  })
  return unwrapEnvelope(res)
}
