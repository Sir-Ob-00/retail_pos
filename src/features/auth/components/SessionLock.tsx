import { useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react'
import { useLocation } from 'react-router'
import { useSettings } from '../../settings/context/useSettings'
import { useAuth } from '../context/useAuth'
import { createActivityLock } from '../lib/activityLock'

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
  const { session, logout, refreshSession } = useAuth()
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
  const [error, setError] = useState<string | null>(null)
  const [resuming, setResuming] = useState(false)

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

  const handleResume = async () => {
    setError(null)
    setResuming(true)
    try {
      const ok = await refreshSession()
      if (!ok) {
        setError('Your session has expired. Please sign in again.')
        return
      }
      monitor.unlock()
    } finally {
      setResuming(false)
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
          <div className="w-full max-w-sm rounded-2xl border border-divider bg-surface p-6 shadow-xl space-y-4">
            <h1 id="session-lock-title" className="text-xl font-bold">
              {locked === 'till' ? 'Till locked' : 'Session locked'}
            </h1>
            <p className="text-sm text-ink-muted">
              Locked after inactivity. {session?.user.fullName}, verify your active session to
              continue or sign out. Your current work and queued sales are preserved.
            </p>
            {error && (
              <p role="alert" className="text-sm text-rose-700">
                {error}
              </p>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => void logout()}
                className="rounded-lg border border-divider px-3.5 py-2 text-sm font-medium text-ink hover:bg-app transition cursor-pointer"
              >
                Sign out
              </button>
              <button
                type="button"
                onClick={() => void handleResume()}
                disabled={resuming}
                className="rounded-lg bg-primary text-on-primary px-3.5 py-2 text-sm font-semibold hover:bg-primary-hover disabled:opacity-50 transition cursor-pointer"
              >
                {resuming ? 'Verifying...' : 'Resume session'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}
