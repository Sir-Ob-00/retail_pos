import { useEffect, useState } from 'react'
import { Alert } from '../../../shared/ui/Alert'
import { BellIcon } from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import {
  disableBrowserPush,
  enableBrowserPush,
  getBrowserPushStatus,
  type BrowserPushStatus,
} from '../lib/pushNotifications'

interface BrowserPushCardProps {
  onNotice?: (message: string) => void
}

export function BrowserPushCard({ onNotice }: BrowserPushCardProps) {
  const { session } = useAuth()
  const token = session?.token

  const [status, setStatus] = useState<BrowserPushStatus>({
    state: 'loading',
    serverEnabled: false,
    publicKey: null,
    endpoint: null,
  })
  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<{
    variant: 'success' | 'danger' | 'info'
    message: string
  } | null>(null)

  useEffect(() => {
    if (!token) return
    let active = true
    void getBrowserPushStatus(token).then((result) => {
      if (active) setStatus(result)
    })
    return () => {
      active = false
    }
  }, [token])

  if (!token) return null

  const isSubscribed = status.state === 'subscribed'
  const canToggle =
    !busy && (status.state === 'subscribed' || status.state === 'unsubscribed')

  const handleToggle = async () => {
    if (!canToggle) return
    setFeedback(null)
    setBusy(true)
    try {
      if (isSubscribed) {
        const res = await disableBrowserPush(token)
        if (res.ok) {
          setStatus((prev) => ({ ...prev, state: 'unsubscribed', endpoint: null }))
          onNotice?.(res.message)
          setFeedback({ variant: 'info', message: res.message })
        } else {
          setFeedback({ variant: 'danger', message: res.message })
        }
      } else {
        const res = await enableBrowserPush(token)
        if (res.status) setStatus(res.status)
        if (res.ok) {
          onNotice?.(res.message)
          setFeedback({ variant: 'success', message: res.message })
        } else {
          setFeedback({ variant: 'danger', message: res.message })
        }
      }
    } finally {
      setBusy(false)
    }
  }

  const badgeText =
    status.state === 'loading'
      ? 'Checking...'
      : status.state === 'subscribed'
        ? 'Active on this browser'
        : status.state === 'permission_denied'
          ? 'Blocked in browser'
          : status.state === 'server_disabled'
            ? 'Not configured'
            : status.state === 'unsupported'
              ? 'Unsupported'
              : 'Off'

  const badgeClass =
    status.state === 'subscribed'
      ? 'bg-emerald-100 border-emerald-200 text-emerald-800'
      : status.state === 'permission_denied'
        ? 'bg-rose-50 border-rose-200 text-rose-700'
        : 'bg-app border-divider text-ink-muted'

  return (
    <section className="rounded-xl border border-divider bg-surface overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 bg-gray-200/80 px-5 py-3.5 border-b border-divider">
        <h2 className="font-heading text-sm font-bold text-black">Browser Push Notifications</h2>
        <span className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${badgeClass}`}>
          {badgeText}
        </span>
      </div>

      <div className="p-5 space-y-3">
        {feedback && (
          <Alert
            variant={feedback.variant}
            onDismiss={() => setFeedback(null)}
            className="text-sm"
          >
            {feedback.message}
          </Alert>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-divider bg-app/30 px-4 py-3.5">
          <div className="flex items-start gap-2.5 min-w-0">
            <BellIcon
              className={`h-5 w-5 shrink-0 mt-0.5 ${
                isSubscribed ? 'text-primary' : 'text-ink-muted'
              }`}
            />
            <div>
              <p className="text-xs sm:text-sm font-semibold text-ink">
                Receive desktop &amp; browser alerts on this device
              </p>
              <p className="text-[11px] text-ink-muted mt-0.5">
                {status.message ||
                  'Respects your muted categories and Quiet Hours automatically. Automatically unsubscribes when you sign out.'}
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={!canToggle}
            onClick={() => void handleToggle()}
            className={`inline-flex h-9 shrink-0 items-center rounded-lg px-3.5 text-xs font-semibold transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
              isSubscribed
                ? 'border border-divider bg-surface text-ink hover:bg-app'
                : 'bg-primary text-on-primary hover:bg-primary-hover'
            }`}
          >
            {busy
              ? isSubscribed
                ? 'Turning off...'
                : 'Enabling...'
              : isSubscribed
                ? 'Turn Off Push'
                : 'Enable Push'}
          </button>
        </div>
      </div>
    </section>
  )
}
