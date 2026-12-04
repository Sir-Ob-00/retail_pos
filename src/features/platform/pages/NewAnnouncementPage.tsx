import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import type {
  AnnouncementAudience,
  AnnouncementStatus,
  PlatformAnnouncement,
} from '../data/platformAdvanced'
import { Alert } from '../../../shared/ui/Alert'
import { ArrowLeftIcon, CheckCircleIcon } from '../../../shared/ui/icons'

export function NewAnnouncementPage() {
  const navigate = useNavigate()
  const { createAnnouncement } = useWorkspaceData()

  const [title, setTitle] = useState('')
  const [message, setMessage] = useState('')
  const [category, setCategory] = useState<PlatformAnnouncement['category']>('Software Update')
  const [audience, setAudience] = useState<AnnouncementAudience>('All Companies')
  const [status, setStatus] = useState<AnnouncementStatus>('Active')
  const [channels, setChannels] = useState<('In-App' | 'Email' | 'SMS')[]>(['In-App', 'Email'])
  const [error, setError] = useState<string | null>(null)

  const toggleChannel = (ch: 'In-App' | 'Email' | 'SMS') => {
    setChannels((prev) =>
      prev.includes(ch) ? (prev.length > 1 ? prev.filter((x) => x !== ch) : prev) : [...prev, ch],
    )
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!title.trim() || !message.trim()) {
      setError('Enter both a broadcast title and message.')
      return
    }
    createAnnouncement({ title, message, category, audience, channels, status })
    navigate('/platform/announcements')
  }

  return (
    <div className="space-y-5 pb-10 max-w-2xl">
      <div className="flex items-center gap-3">
        <Link
          to="/platform/announcements"
          className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-divider bg-surface text-ink hover:bg-app transition"
          aria-label="Back to Announcements"
        >
          <ArrowLeftIcon className="h-4 w-4" />
        </Link>
        <div>
          <h1 className="font-heading text-xl font-bold text-ink">Publish Platform Announcement</h1>
          <p className="text-xs text-ink-muted">
            Target all companies or a specific SaaS plan tier across In-App, Email, and SMS
          </p>
        </div>
      </div>

      {error && (
        <Alert variant="danger" onDismiss={() => setError(null)} className="text-sm">
          {error}
        </Alert>
      )}

      <form onSubmit={handleSubmit} className="rounded-xl border border-divider bg-surface p-5 sm:p-6 space-y-4">
        <div className="space-y-1.5">
          <label htmlFor="ann-title" className="text-xs font-semibold text-ink">
            Announcement Title *
          </label>
          <input
            id="ann-title"
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. POS Terminal v2.5.0 Rollout & Receipt Branding Update"
            className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="space-y-1.5">
            <label htmlFor="ann-cat" className="text-xs font-semibold text-ink">
              Category
            </label>
            <select
              id="ann-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value as PlatformAnnouncement['category'])}
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink cursor-pointer"
            >
              <option value="Software Update">Software Update</option>
              <option value="Maintenance">Maintenance</option>
              <option value="Billing Notice">Billing Notice</option>
              <option value="Feature Release">Feature Release</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="ann-aud" className="text-xs font-semibold text-ink">
              Target Audience
            </label>
            <select
              id="ann-aud"
              value={audience}
              onChange={(e) => setAudience(e.target.value as AnnouncementAudience)}
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink cursor-pointer"
            >
              <option value="All Companies">All Companies</option>
              <option value="Starter Plan">Starter Plan</option>
              <option value="Growth Plan">Growth Plan</option>
              <option value="Enterprise Plan">Enterprise Plan</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="ann-status" className="text-xs font-semibold text-ink">
              Delivery Mode
            </label>
            <select
              id="ann-status"
              value={status}
              onChange={(e) => setStatus(e.target.value as AnnouncementStatus)}
              className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink cursor-pointer"
            >
              <option value="Active">Publish Immediately</option>
              <option value="Scheduled">Save as Scheduled</option>
            </select>
          </div>
        </div>

        <div className="space-y-1.5">
          <span className="text-xs font-semibold text-ink">Delivery Channels</span>
          <div className="flex flex-wrap gap-2">
            {(['In-App', 'Email', 'SMS'] as const).map((ch) => {
              const selected = channels.includes(ch)
              return (
                <button
                  key={ch}
                  type="button"
                  onClick={() => toggleChannel(ch)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition cursor-pointer ${
                    selected
                      ? 'border-primary bg-primary text-on-primary'
                      : 'border-divider bg-surface text-ink-muted hover:text-ink'
                  }`}
                >
                  {ch}
                </button>
              )
            })}
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="ann-msg" className="text-xs font-semibold text-ink">
            Message Body *
          </label>
          <textarea
            id="ann-msg"
            rows={4}
            required
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="Write a concise update for business owners and branch staff..."
            className="w-full rounded-lg border border-divider bg-surface p-3 text-sm text-ink focus:border-primary focus:outline-none"
          />
        </div>

        <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-divider">
          <Link
            to="/platform/announcements"
            className="inline-flex h-10 items-center rounded-lg border border-divider bg-surface px-4 text-sm font-semibold text-ink hover:bg-app transition"
          >
            Cancel
          </Link>
          <button
            type="submit"
            className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-primary px-5 text-sm font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer"
          >
            <CheckCircleIcon className="h-4 w-4" />
            <span>{status === 'Active' ? 'Publish Broadcast' : 'Schedule Broadcast'}</span>
          </button>
        </div>
      </form>
    </div>
  )
}

export default NewAnnouncementPage
