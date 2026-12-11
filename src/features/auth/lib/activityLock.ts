export type LockReason = 'till' | 'session' | null
interface ActivityState { lastActivity: number; locked: LockReason }

// Stored per signed-in session and business. Reloading must not reset inactivity.
export function createActivityLock({ storage, key, minutes, reason, now = Date.now, schedule = setTimeout, cancel = clearTimeout }: {
  storage?: Pick<Storage, 'getItem' | 'setItem'>; key: string; minutes: number; reason: Exclude<LockReason, null>
  now?: () => number; schedule?: typeof setTimeout; cancel?: typeof clearTimeout
}) {
  let state: ActivityState = { lastActivity: now(), locked: null }
  try {
    const saved = JSON.parse(storage?.getItem(key) || 'null') as ActivityState | null
    if (saved && Number.isFinite(saved.lastActivity)) state = { lastActivity: Math.min(saved.lastActivity, now()), locked: saved.locked === 'till' || saved.locked === 'session' ? saved.locked : null }
  } catch { /* Storage unavailable: keep the current tab protected. */ }
  const duration = Number.isFinite(minutes) && minutes > 0 ? minutes * 60_000 : 0
  const listeners = new Set<() => void>()
  let timer: ReturnType<typeof setTimeout> | undefined
  const persist = () => { try { storage?.setItem(key, JSON.stringify(state)) } catch { /* In-memory fallback. */ } }
  const expired = () => duration > 0 && now() - state.lastActivity >= duration
  if (!state.locked && expired()) state.locked = reason
  const check = () => {
    if (!state.locked && expired()) { state.locked = reason; persist(); listeners.forEach((fn) => fn()) }
  }
  const arm = () => {
    if (timer !== undefined) cancel(timer)
    if (duration && !state.locked) timer = schedule(() => { check(); arm() }, Math.max(1, duration - (now() - state.lastActivity)))
  }
  return {
    getSnapshot: () => state.locked,
    subscribe: (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } },
    start: () => { check(); persist(); arm(); return () => { if (timer !== undefined) cancel(timer) } },
    activity: () => { check(); if (state.locked) return; state.lastActivity = now(); persist(); arm() },
    check,
    unlock: () => { state = { lastActivity: now(), locked: null }; persist(); arm(); listeners.forEach((fn) => fn()) },
  }
}

export function validateUnlockInput(password: string, code: string, needsMfa: boolean): string | null {
  if (!password.trim()) return 'Enter your account password to unlock.'
  if (needsMfa && !/^\d{6}$/.test(code.trim())) return 'Enter your 6-digit verification code.'
  return null
}
