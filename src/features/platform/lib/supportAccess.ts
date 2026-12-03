import type { SupportAccessSession } from '../../../app/context/workspaceDataDef'

export function expireSupportSessions(sessions: SupportAccessSession[], now = Date.now()) {
  let changed = false
  const next = sessions.map((session) => {
    if (session.status !== 'Active' || Date.parse(session.expiresAt) > now) return session
    changed = true
    return { ...session, status: 'Expired' as const }
  })
  return changed ? next : sessions
}
