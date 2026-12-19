import { useEffect, useState } from 'react'
import { getClientConfig } from '../../shared/api/systemApi'

/** Shows the platform maintenance message from GET /client-config, when one is set. */
export function MaintenanceBanner() {
  const [message, setMessage] = useState<string | null>(null)
  const [dismissed, setDismissed] = useState(false)

  useEffect(() => {
    const controller = new AbortController()
    getClientConfig(controller.signal)
      .then((config) => setMessage(config.maintenanceMessage?.trim() || null))
      .catch(() => setMessage(null))
    return () => controller.abort()
  }, [])

  if (!message || dismissed) return null
  return (
    <div
      role="status"
      className="flex items-center justify-between gap-3 border-b border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-amber-900 sm:px-6"
    >
      <span>{message}</span>
      <button
        type="button"
        onClick={() => setDismissed(true)}
        className="shrink-0 font-semibold underline cursor-pointer"
      >
        Dismiss
      </button>
    </div>
  )
}
