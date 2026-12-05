import { useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import type {
  AnnouncementAudience,
  AnnouncementStatus,
  PlatformAnnouncement,
} from '../data/platformAdvanced'
import { Alert } from '../../../shared/ui/Alert'
import { ArrowLeftIcon, CheckCircleIcon } from '../../../shared/ui/icons'

const QUICK_TEMPLATES: {
  label: string
  category: PlatformAnnouncement['category']
  title: string
  message: string
}[] = [
  {
    label: 'Maintenance Window',
    category: 'Maintenance',
    title: 'Scheduled Platform Maintenance (Sunday 02:00 UTC)',
    message:
      'Billing and cloud sync will undergo 15 minutes of scheduled maintenance this Sunday at 02:00 UTC. Offline POS checkouts will continue working normally and sync automatically afterwards.',
  },
  {
    label: 'POS Software Update',
    category: 'Software Update',
    title: 'POS Terminal v2.5.0 Now Available',
    message:
      'Update your shop terminals to v2.5.0 for faster barcode lookup, improved offline Mobile Money queueing, and instant customer receipt lookup.',
  },
  {
    label: 'Billing Reminder',
    category: 'Billing Notice',
    title: 'Upcoming Monthly Subscription Renewal Reminder',
    message:
      'Please verify your payment method under Subscriptions before the 1st of next month to avoid any service interruption across your branches.',
  },
  {
    label: 'New Feature',
    category: 'Feature Release',
    title: 'New Customer Insights & Profit Analytics Live',
    message:
      'Business Owners can now track top repeat customers, branch expenses, and net profit margins directly from the executive dashboard.',
  },
]

export function NewAnnouncementPage() {
  const navigate = useNavigate()
  const { platformBusinesses, platformUsers, createAnnouncement } = useWorkspaceData()

  const [title, setTitle] = useState('')
  const [message, setMessage] = useState('')
  const [category, setCategory] = useState<PlatformAnnouncement['category']>('Software Update')
  const [audience, setAudience] = useState<AnnouncementAudience>('All Companies')
  const [status, setStatus] = useState<AnnouncementStatus>('Active')
  const [scheduledDate, setScheduledDate] = useState(() => {
    const d = new Date(Date.now() + 2 * 24 * 60 * 60 * 1000)
    return d.toISOString().slice(0, 10)
  })
  const [channels, setChannels] = useState<('In-App' | 'Email' | 'SMS')[]>(['In-App', 'Email'])
  const [error, setError] = useState<string | null>(null)

  const estimatedReach = useMemo(() => {
    const matchingCompanies =
      audience === 'All Companies'
        ? platformBusinesses
        : platformBusinesses.filter((b) => audience.toLowerCase().startsWith(b.planId))
    const companyIds = new Set(matchingCompanies.map((b) => b.id))
    const matchingUsers = platformUsers.filter((u) => companyIds.has(u.businessId)).length
    return { companies: matchingCompanies.length, users: matchingUsers }
  }, [audience, platformBusinesses, platformUsers])

  const toggleChannel = (ch: 'In-App' | 'Email' | 'SMS') => {
    setChannels((prev) =>
      prev.includes(ch) ? (prev.length > 1 ? prev.filter((x) => x !== ch) : prev) : [...prev, ch],
    )
  }

  const applyTemplate = (tpl: (typeof QUICK_TEMPLATES)[number]) => {
    setCategory(tpl.category)
    setTitle(tpl.title)
    setMessage(tpl.message)
  }

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    if (!title.trim() || !message.trim()) {
      setError('Enter both a title and message.')
      return
    }
    const created = createAnnouncement({
      title,
      message,
      category,
      audience,
      channels,
      status,
      publishedAt: status === 'Scheduled' ? scheduledDate : new Date().toISOString().slice(0, 10),
    })
    navigate('/platform/announcements', {
      state: {
        notice:
          status === 'Scheduled'
            ? `Scheduled "${created.title}" for ${scheduledDate}.`
            : `Published "${created.title}" to ${created.audience}.`,
      },
    })
  }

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
            New Announcement
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Compose and preview an announcement across In-App, Email, and SMS channels
          </p>
        </div>
      </div>

      {error && (
        <Alert variant="danger" onDismiss={() => setError(null)} className="text-sm">
          {error}
        </Alert>
      )}

      <form onSubmit={handleSubmit} className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        <div className="xl:col-span-8 space-y-5">
          {/* Quick Templates */}
          <section className="rounded-xl border border-divider bg-surface p-5 space-y-3">
            <p className="text-xs font-bold uppercase tracking-wider text-ink-muted">
              Quick Templates
            </p>
            <div className="flex flex-wrap gap-2">
              {QUICK_TEMPLATES.map((tpl) => (
                <button
                  key={tpl.label}
                  type="button"
                  onClick={() => applyTemplate(tpl)}
                  className="rounded-lg border border-divider bg-app/60 px-3 py-1.5 text-xs font-semibold text-ink hover:border-primary/40 hover:text-primary transition cursor-pointer"
                >
                  {tpl.label}
                </button>
              ))}
            </div>
          </section>

          {/* 1. Content */}
          <section className="rounded-xl border border-divider bg-surface p-5 sm:p-6 space-y-4">
            <div className="border-b border-divider/70 pb-3">
              <h2 className="font-heading text-sm sm:text-base font-bold text-black">
                1. Message Content
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="md:col-span-2 space-y-1.5">
                <label htmlFor="ann-title" className="text-xs font-semibold text-ink">
                  Announcement Title *
                </label>
                <input
                  id="ann-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. POS Terminal v2.5.0 Rollout"
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3.5 text-sm text-ink focus:border-primary focus:outline-none"
                />
              </div>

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
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="ann-msg" className="text-xs font-semibold text-ink">
                  Message Body *
                </label>
                <span className="text-[11px] text-ink-muted tabular-nums">
                  {message.length} characters{channels.includes('SMS') ? ` · ${Math.max(1, Math.ceil(message.length / 160))} SMS segment(s)` : ''}
                </span>
              </div>
              <textarea
                id="ann-msg"
                rows={5}
                required
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="Write a clear update for business owners and branch staff..."
                className="w-full rounded-lg border border-divider bg-surface p-3.5 text-sm text-ink focus:border-primary focus:outline-none"
              />
            </div>
          </section>

          {/* 2. Audience & Delivery */}
          <section className="rounded-xl border border-divider bg-surface p-5 sm:p-6 space-y-4">
            <div className="border-b border-divider/70 pb-3">
              <h2 className="font-heading text-sm sm:text-base font-bold text-black">
                2. Audience &amp; Delivery
              </h2>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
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
                  Delivery Timing
                </label>
                <select
                  id="ann-status"
                  value={status}
                  onChange={(e) => setStatus(e.target.value as AnnouncementStatus)}
                  className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink cursor-pointer"
                >
                  <option value="Active">Publish Immediately</option>
                  <option value="Scheduled">Schedule for Later</option>
                </select>
              </div>

              {status === 'Scheduled' && (
                <div className="space-y-1.5">
                  <label htmlFor="ann-date" className="text-xs font-semibold text-ink">
                    Publish Date *
                  </label>
                  <input
                    id="ann-date"
                    type="date"
                    required
                    value={scheduledDate}
                    onChange={(e) => setScheduledDate(e.target.value)}
                    className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
                  />
                </div>
              )}
            </div>

            <div className="space-y-2 pt-1">
              <span className="text-xs font-semibold text-ink">Delivery Channels</span>
              <div className="flex flex-wrap gap-2">
                {(['In-App', 'Email', 'SMS'] as const).map((ch) => {
                  const selected = channels.includes(ch)
                  return (
                    <button
                      key={ch}
                      type="button"
                      onClick={() => toggleChannel(ch)}
                      className={`rounded-lg border px-3.5 py-2 text-xs font-semibold transition cursor-pointer ${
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
          </section>
        </div>

        {/* Sticky Live Merchant Preview */}
        <aside className="xl:col-span-4 rounded-xl border border-divider bg-surface p-5 sm:p-6 space-y-5 xl:sticky xl:top-20">
          <div className="border-b border-divider/70 pb-3">
            <h2 className="font-heading text-sm sm:text-base font-bold text-black">
              Live Merchant Preview
            </h2>
            <p className="text-xs text-ink-muted mt-0.5">
              Preview of the notice inside merchant workspaces
            </p>
          </div>

          <div className="rounded-xl border border-primary/25 bg-selected/25 p-4 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="inline-flex rounded-full bg-surface border border-divider px-2 py-0.5 text-[10px] font-bold text-primary">
                {category}
              </span>
              <span className="text-[10px] text-ink-muted tabular-nums">
                {status === 'Scheduled' ? scheduledDate : 'Today'}
              </span>
            </div>
            <p className="font-heading text-sm font-bold text-ink">
              {title.trim() || 'Your announcement title will appear here'}
            </p>
            <p className="text-xs text-ink-muted leading-relaxed">
              {message.trim() || 'Write a message or choose a template on the left to preview.'}
            </p>
          </div>

          <div className="rounded-lg bg-app/70 p-3.5 space-y-2 text-xs">
            <p className="text-[11px] font-bold uppercase tracking-wider text-ink-muted">
              Estimated Reach
            </p>
            <div className="flex justify-between">
              <span className="text-ink-muted">Audience</span>
              <span className="font-semibold text-ink">{audience}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-ink-muted">Companies</span>
              <span className="font-semibold text-ink tabular-nums">
                {estimatedReach.companies} companies
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-ink-muted">Company Users</span>
              <span className="font-semibold text-ink tabular-nums">
                {estimatedReach.users} accounts
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-ink-muted">Channels</span>
              <span className="font-semibold text-ink">{channels.join(', ')}</span>
            </div>
          </div>

          <div className="flex flex-col gap-2 pt-1">
            <button
              type="submit"
              className="inline-flex h-10.5 w-full items-center justify-center gap-1.5 rounded-lg bg-primary px-4 text-sm font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer"
            >
              <CheckCircleIcon className="h-4 w-4" />
              <span>{status === 'Active' ? 'Publish Announcement' : 'Schedule Announcement'}</span>
            </button>
            <Link
              to="/platform/announcements"
              className="inline-flex h-9.5 w-full items-center justify-center rounded-lg border border-divider bg-surface px-4 text-xs font-semibold text-ink hover:bg-app transition"
            >
              Cancel
            </Link>
          </div>
        </aside>
      </form>
    </div>
  )
}

export default NewAnnouncementPage
