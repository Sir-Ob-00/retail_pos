import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { ApiError, extractErrorMessage } from '../../../shared/api/httpClient'
import { Alert } from '../../../shared/ui/Alert'
import { ArrowLeftIcon, CheckCircleIcon } from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import {
  ANNOUNCEMENT_AUDIENCE_LABELS,
  ANNOUNCEMENT_CATEGORY_LABELS,
  createAnnouncement,
  getAnnouncement,
  publishAnnouncement,
  updateAnnouncement,
  type AnnouncementAudience,
  type AnnouncementCategory,
  type PlatformAnnouncement,
} from '../api/platformAnnouncementsApi'

type PublishMode = 'now' | 'schedule' | 'draft'

const QUICK_TEMPLATES: {
  label: string
  category: AnnouncementCategory
  title: string
  message: string
}[] = [
  {
    label: 'Maintenance Window',
    category: 'maintenance',
    title: 'Scheduled Platform Maintenance (Sunday 02:00 UTC)',
    message:
      'Billing and cloud sync will undergo 15 minutes of scheduled maintenance this Sunday at 02:00 UTC. Offline POS checkouts will continue working normally and sync automatically afterwards.',
  },
  {
    label: 'POS Software Update',
    category: 'update',
    title: 'A new POS terminal version is available',
    message:
      'Update your shop terminals to the latest version for faster barcode lookup, improved offline queueing, and instant customer receipt lookup.',
  },
  {
    label: 'Billing Reminder',
    category: 'billing',
    title: 'Upcoming Monthly Subscription Renewal Reminder',
    message:
      'Please verify your payment method under Subscriptions before the 1st of next month to avoid any service interruption across your branches.',
  },
  {
    label: 'Security Notice',
    category: 'security',
    title: 'Turn on two-step sign-in for your team',
    message:
      'Protect your business by turning on two-step sign-in for owners and managers under Account → Security.',
  },
]

/** `datetime-local` value (local time) for an ISO string. */
function toLocalInput(iso: string | null | undefined): string {
  const date = iso ? new Date(iso) : new Date(Date.now() + 2 * 24 * 60 * 60 * 1000)
  if (Number.isNaN(date.getTime())) return ''
  const offset = date.getTimezoneOffset() * 60_000
  return new Date(date.getTime() - offset).toISOString().slice(0, 16)
}

export function NewAnnouncementPage() {
  const { id } = useParams<{ id: string }>()
  const { session } = useAuth()
  const token = session?.token || ''
  const [existing, setExisting] = useState<PlatformAnnouncement | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)

  useEffect(() => {
    if (!id || !token) return
    const controller = new AbortController()
    getAnnouncement(token, id, controller.signal)
      .then(setExisting)
      .catch((cause) => {
        if (!controller.signal.aborted) setLoadError(extractErrorMessage(cause, 'Could not load the announcement.'))
      })
    return () => controller.abort()
  }, [id, token])

  if (id) {
    if (loadError) {
      return (
        <div className="max-w-xl space-y-4 pb-8">
          <Alert variant="danger">{loadError}</Alert>
          <Link to="/platform/announcements" className="text-sm font-semibold text-primary hover:underline">
            Back to Announcements
          </Link>
        </div>
      )
    }
    if (!existing) return <div className="py-16 text-center text-sm text-ink-muted">Loading announcement…</div>
    return <AnnouncementForm key={existing.id} existing={existing} />
  }
  return <AnnouncementForm existing={null} />
}

function AnnouncementForm({ existing }: { existing: PlatformAnnouncement | null }) {
  const navigate = useNavigate()
  const { session } = useAuth()

  const [title, setTitle] = useState(existing?.title || '')
  const [message, setMessage] = useState(existing?.message || '')
  const [category, setCategory] = useState<AnnouncementCategory>(existing?.category || 'update')
  const [audience, setAudience] = useState<AnnouncementAudience>(existing?.audience || 'everyone')
  const [mode, setMode] = useState<PublishMode>(
    existing ? (existing.status === 'scheduled' ? 'schedule' : 'draft') : 'now',
  )
  const [scheduledAt, setScheduledAt] = useState(() => toLocalInput(existing?.publishAt))
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const editable = !existing || existing.status === 'draft' || existing.status === 'scheduled'

  const applyTemplate = (tpl: (typeof QUICK_TEMPLATES)[number]) => {
    setCategory(tpl.category)
    setTitle(tpl.title)
    setMessage(tpl.message)
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    if (!title.trim() || !message.trim()) {
      setError('Enter both a title and message.')
      return
    }
    let publishAt: string | null = null
    if (mode === 'schedule') {
      const when = new Date(scheduledAt)
      if (!scheduledAt || Number.isNaN(when.getTime()) || when.getTime() <= Date.now()) {
        setError('Pick a date and time in the future to schedule this announcement.')
        return
      }
      publishAt = when.toISOString()
    }
    const token = session?.token
    if (!token) {
      setError('Your session expired. Please sign in again.')
      return
    }

    setSaving(true)
    setError(null)
    try {
      const payload = { title, message, category, audience, publishAt }
      let saved = existing
        ? await updateAnnouncement(token, existing.id, existing.version, payload)
        : await createAnnouncement(token, payload)
      if (mode === 'now') saved = await publishAnnouncement(token, saved.id, saved.version)
      const notice =
        mode === 'now'
          ? `Published "${saved.title}" to ${saved.recipientCount} recipient${saved.recipientCount === 1 ? '' : 's'}.`
          : mode === 'schedule'
            ? `Scheduled "${saved.title}" for ${new Date(publishAt as string).toLocaleString()}.`
            : `Saved "${saved.title}" as a draft.`
      navigate('/platform/announcements', { state: { notice } })
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 412) {
        setError('This announcement was changed by someone else. Reload it and try again.')
      } else {
        setError(extractErrorMessage(cause, 'Could not save the announcement.'))
      }
    } finally {
      setSaving(false)
    }
  }

  const inputClass =
    'w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none'

  return (
    <div className="w-full space-y-5 pb-12">
      <div className="flex items-center gap-3">
        <Link
          to="/platform/announcements"
          className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition"
          aria-label="Back to Announcements"
        >
          <ArrowLeftIcon className="h-4 w-4" />
        </Link>
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            {existing ? 'Edit Announcement' : 'New Announcement'}
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Announcements appear in the notification inbox of every matching user
          </p>
        </div>
      </div>

      {!editable && (
        <Alert variant="warning" className="text-sm">
          This announcement is {existing?.status} and can no longer be edited.
        </Alert>
      )}
      {error && (
        <Alert variant="danger" onDismiss={() => setError(null)} className="text-sm">
          {error}
        </Alert>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-8 space-y-5">
          {!existing && (
            <section className="rounded-2xl border border-divider bg-surface p-5 space-y-3">
              <h2 className="font-heading text-sm font-bold text-black">Quick Templates</h2>
              <div className="flex flex-wrap gap-2">
                {QUICK_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.label}
                    type="button"
                    onClick={() => applyTemplate(tpl)}
                    className="h-8 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>
            </section>
          )}

          <section className="rounded-2xl border border-divider bg-surface p-5 space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="ann-title" className="text-xs font-semibold text-ink">
                Title *
              </label>
              <input
                id="ann-title"
                value={title}
                maxLength={160}
                disabled={!editable}
                onChange={(e) => setTitle(e.target.value)}
                className={`${inputClass} h-10`}
              />
            </div>
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="ann-message" className="text-xs font-semibold text-ink">
                  Message *
                </label>
                <span className="text-[11px] text-ink-muted tabular-nums">{message.length}/2000</span>
              </div>
              <textarea
                id="ann-message"
                rows={6}
                maxLength={2000}
                value={message}
                disabled={!editable}
                onChange={(e) => setMessage(e.target.value)}
                className={`${inputClass} py-2 resize-none`}
              />
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="ann-category" className="text-xs font-semibold text-ink">
                  Category
                </label>
                <select
                  id="ann-category"
                  value={category}
                  disabled={!editable}
                  onChange={(e) => setCategory(e.target.value as AnnouncementCategory)}
                  className={`${inputClass} h-10 cursor-pointer`}
                >
                  {(Object.keys(ANNOUNCEMENT_CATEGORY_LABELS) as AnnouncementCategory[]).map((key) => (
                    <option key={key} value={key}>
                      {ANNOUNCEMENT_CATEGORY_LABELS[key]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="ann-audience" className="text-xs font-semibold text-ink">
                  Audience
                </label>
                <select
                  id="ann-audience"
                  value={audience}
                  disabled={!editable}
                  onChange={(e) => setAudience(e.target.value as AnnouncementAudience)}
                  className={`${inputClass} h-10 cursor-pointer`}
                >
                  {(Object.keys(ANNOUNCEMENT_AUDIENCE_LABELS) as AnnouncementAudience[]).map((key) => (
                    <option key={key} value={key}>
                      {ANNOUNCEMENT_AUDIENCE_LABELS[key]}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>
        </div>

        <aside className="xl:col-span-4 space-y-5">
          <section className="rounded-2xl border border-divider bg-surface p-5 space-y-3">
            <h2 className="font-heading text-sm font-bold text-black">Delivery</h2>
            {(
              [
                ['now', 'Publish now', 'Sends to every matching user immediately.'],
                ['schedule', 'Schedule', 'Publishes automatically at the chosen time.'],
                ['draft', 'Save as draft', 'Keeps it private until you publish it.'],
              ] as const
            ).map(([value, label, hint]) => (
              <label
                key={value}
                className={`flex items-start gap-2.5 rounded-xl border p-3 cursor-pointer ${
                  mode === value ? 'border-primary bg-primary/5' : 'border-divider'
                }`}
              >
                <input
                  type="radio"
                  name="ann-mode"
                  value={value}
                  checked={mode === value}
                  disabled={!editable}
                  onChange={() => setMode(value)}
                  className="mt-0.5"
                />
                <span>
                  <span className="block text-xs font-semibold text-ink">{label}</span>
                  <span className="block text-[11px] text-ink-muted">{hint}</span>
                </span>
              </label>
            ))}
            {mode === 'schedule' && (
              <input
                type="datetime-local"
                aria-label="Publish at"
                value={scheduledAt}
                disabled={!editable}
                onChange={(e) => setScheduledAt(e.target.value)}
                className={`${inputClass} h-10`}
              />
            )}
          </section>

          <button
            type="submit"
            disabled={saving || !editable}
            className="inline-flex w-full h-10 items-center justify-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer disabled:opacity-50"
          >
            <CheckCircleIcon className="h-4 w-4" />
            <span>
              {saving
                ? 'Saving...'
                : mode === 'now'
                  ? 'Publish Announcement'
                  : mode === 'schedule'
                    ? 'Schedule Announcement'
                    : 'Save Draft'}
            </span>
          </button>
        </aside>
      </form>
    </div>
  )
}

export default NewAnnouncementPage
