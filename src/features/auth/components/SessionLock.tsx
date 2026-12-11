import { useEffect, useMemo, useState, useSyncExternalStore, type FormEvent, type ReactNode } from 'react'
import { useLocation } from 'react-router'
import { useSettings } from '../../settings/context/useSettings'
import { useAuth } from '../context/useAuth'
import { createActivityLock, validateUnlockInput } from '../lib/activityLock'

export function SessionLock({ children }: { children: ReactNode }) {
  const { session } = useAuth()
  if (!session) return children
  return (
    <SessionLockWorkspace key={`${session.token}-${session.activeBusiness.businessId}`}>
      {children}
    </SessionLockWorkspace>
  )
}

function SessionLockWorkspace({ children }: { children: ReactNode }) {
  const { session, logout, unlockSession } = useAuth()
  const { settings } = useSettings()
  const { pathname } = useLocation()
  const atTill = pathname === '/pos'
  const minutes = atTill
    ? settings.posCheckout.idleLockMinutes
    : settings.security.sessionTimeoutMinutes
  const key = `retail_pos_activity:${session?.user.id}:${session?.token}:${session?.activeBusiness.businessId}`
  const monitor = useMemo(() => {
    let storage: Storage | undefined
    try {
      storage = window.sessionStorage
    } catch {
      // In-memory fallback.
    }
    return createActivityLock({ storage, key, minutes, reason: atTill ? 'till' : 'session' })
  }, [key, minutes, atTill])

  const locked = useSyncExternalStore(monitor.subscribe, monitor.getSnapshot, monitor.getSnapshot)
  const [password, setPassword] = useState('')
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [unlocking, setUnlocking] = useState(false)

  const role = session?.activeBusiness.role
  const needsMfa = Boolean(
    session?.user.mfaEnabled ||
      (settings.security.enforceMfaForManagers &&
        (role === 'business_owner' || role === 'branch_manager' || role === 'platform_operator')),
  )

  useEffect(() => {
    const stop = monitor.start()
    const events = ['pointerdown', 'pointermove', 'keydown', 'touchstart', 'scroll']
    const activity = (event: Event) => {
      const wasLocked = monitor.getSnapshot()
      monitor.activity()
      // The first click/key after a sleeping tab must not reach checkout.
      if (!wasLocked && monitor.getSnapshot()) {
        event.preventDefault()
        event.stopImmediatePropagation()
      }
    }
    events.forEach((event) => window.addEventListener(event, activity, { capture: true }))
    window.addEventListener('focus', monitor.check)
    document.addEventListener('visibilitychange', monitor.check)
    return () => {
      stop()
      events.forEach((event) => window.removeEventListener(event, activity, true))
      window.removeEventListener('focus', monitor.check)
      document.removeEventListener('visibilitychange', monitor.check)
    }
  }, [monitor])

  const handleUnlock = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)

    const validationError = validateUnlockInput(password, code, needsMfa)
    if (validationError) {
      setError(validationError)
      return
    }

    setUnlocking(true)
    try {
      const result = await unlockSession({
        password,
        ...(needsMfa ? { code: code.trim() } : {}),
      })
      if (!result.ok) {
        setError(result.message)
        return
      }
      setPassword('')
      setCode('')
      setError(null)
      monitor.unlock()
    } finally {
      setUnlocking(false)
    }
  }

  return (
    <>
      <div
        inert={Boolean(locked)}
        aria-hidden={locked ? true : undefined}
        className={locked ? 'invisible h-dvh overflow-hidden' : undefined}
      >
        {children}
      </div>
      {locked && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-app p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="session-lock-title"
        >
          <form
            className="w-full max-w-sm rounded-2xl border border-divider bg-surface p-6 shadow-xl space-y-4"
            onSubmit={handleUnlock}
          >
            <h1 id="session-lock-title" className="text-xl font-bold">
              {locked === 'till' ? 'Till locked' : 'Session locked'}
            </h1>
            <p className="text-sm text-ink-muted">
              Locked after inactivity. {session?.user.fullName}, enter your credentials to continue.
              Your current work and queued sales are preserved.
            </p>
            {error && (
              <p role="alert" className="text-sm text-rose-700">
                {error}
              </p>
            )}
            <label className="block text-sm font-medium text-ink">
              Password
              <input
                autoFocus
                type="password"
                autoComplete="current-password"
                required
                disabled={unlocking}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="mt-1 block w-full rounded-lg border border-divider bg-surface p-2 text-sm text-ink focus:border-primary focus:outline-none"
              />
            </label>
            {needsMfa && (
              <label className="block text-sm font-medium text-ink">
                Verification code
                <input
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="[0-9]{6}"
                  maxLength={6}
                  required
                  disabled={unlocking}
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  className="mt-1 block w-full rounded-lg border border-divider bg-surface p-2 text-sm text-ink focus:border-primary focus:outline-none"
                />
              </label>
            )}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => void logout()}
                className="rounded-lg border border-divider px-3 py-2 text-sm cursor-pointer"
              >
                Sign out
              </button>
              <button
                className="rounded-lg bg-primary text-on-primary px-3 py-2 text-sm font-semibold disabled:opacity-50 cursor-pointer"
                type="submit"
                disabled={unlocking}
              >
                {unlocking ? 'Unlocking...' : 'Unlock'}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  )
}
