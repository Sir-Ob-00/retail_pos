import { RefreshCwIcon } from '../../../shared/ui/icons'
import { BrowserPushCard } from './BrowserPushCard'
import type {
  NotificationCategory,
  NotificationPreference,
  NotificationScope,
  NotificationSettings,
} from '../data/initialNotifications'
import { CategoryGlyph } from './notificationUi'

interface NotificationPreferencesPanelProps {
  scope: NotificationScope
  settings: NotificationSettings
  preferences: NotificationPreference[]
  onUpdatePreference: (
    scope: NotificationScope,
    category: NotificationCategory,
    channel: 'inApp' | 'email' | 'sms',
    value: boolean,
  ) => void
  onUpdateSettings: (
    patch: Partial<
      Pick<NotificationSettings, 'digestFrequency' | 'quietHoursEnabled' | 'quietHoursRange'>
    >,
  ) => void
  onResetDefaults: () => void
  onNotice: (message: string) => void
}

const CHANNELS = [
  { key: 'inApp', label: 'In-App' },
  { key: 'email', label: 'Email' },
  { key: 'sms', label: 'SMS' },
] as const

export function NotificationPreferencesPanel({
  scope,
  settings,
  preferences,
  onUpdatePreference,
  onUpdateSettings,
  onResetDefaults,
  onNotice,
}: NotificationPreferencesPanelProps) {
  return (
    <div className="space-y-5">
      {/* Browser Push Notifications */}
      <BrowserPushCard onNotice={onNotice} />

      {/* Delivery Schedule & Quiet Hours */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-2 bg-gray-200/80 px-5 py-3.5 border-b border-divider">
          <div>
            <h2 className="font-heading text-sm font-bold text-black">
              Delivery Schedule &amp; Quiet Hours
            </h2>
          </div>
          <button
            type="button"
            onClick={onResetDefaults}
            className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
          >
            <RefreshCwIcon className="h-3.5 w-3.5 text-ink-muted" />
            <span>Reset to Defaults</span>
          </button>
        </div>

        <div className="p-5 grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="rounded-xl border border-divider bg-app/30 p-4 space-y-2">
            <label
              htmlFor="digest-frequency"
              className="block font-heading text-sm font-bold text-ink"
            >
              Email Summary Cadence
            </label>
            <p className="text-xs text-ink-muted">
              Choose whether non-critical alerts email immediately or arrive in a scheduled summary.
            </p>
            <select
              id="digest-frequency"
              value={settings.digestFrequency}
              onChange={(e) => {
                const value = e.target.value as 'Instant' | 'Hourly Summary' | 'Daily Digest'
                onUpdateSettings({ digestFrequency: value })
                onNotice(`Saved email cadence: ${value}.`)
              }}
              className="mt-1 h-9 w-full sm:w-64 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink focus:border-primary focus:outline-none cursor-pointer"
            >
              <option value="Instant">Instant (Real-Time)</option>
              <option value="Hourly Summary">Hourly Summary</option>
              <option value="Daily Digest">Daily Digest (08:00)</option>
            </select>
          </div>

          <div className="rounded-xl border border-divider bg-app/30 p-4 flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-heading text-sm font-bold text-ink">Quiet Hours</p>
                <p className="text-xs text-ink-muted mt-0.5">
                  Pause SMS &amp; non-critical email alerts overnight. Critical alerts always come
                  through.
                </p>
              </div>
              <button
                type="button"
                role="switch"
                aria-checked={settings.quietHoursEnabled}
                aria-label="Toggle quiet hours"
                onClick={() => {
                  const next = !settings.quietHoursEnabled
                  onUpdateSettings({ quietHoursEnabled: next })
                  onNotice(next ? 'Quiet hours enabled.' : 'Quiet hours disabled.')
                }}
                className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors cursor-pointer ${
                  settings.quietHoursEnabled ? 'bg-primary' : 'bg-divider'
                }`}
              >
                <span
                  className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                    settings.quietHoursEnabled ? 'translate-x-5' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {settings.quietHoursEnabled && (
              <div className="flex items-center gap-2 pt-1">
                <span className="text-xs font-medium text-ink-muted">Window:</span>
                <select
                  aria-label="Select quiet hours window"
                  value={settings.quietHoursRange}
                  onChange={(e) => {
                    onUpdateSettings({ quietHoursRange: e.target.value })
                    onNotice(`Quiet hours window updated to ${e.target.value}.`)
                  }}
                  className="h-8 rounded-lg border border-divider bg-surface px-2.5 text-xs font-semibold text-ink focus:border-primary focus:outline-none cursor-pointer"
                >
                  <option value="21:00 – 06:00">21:00 – 06:00</option>
                  <option value="22:00 – 06:00">22:00 – 06:00</option>
                  <option value="23:00 – 07:00">23:00 – 07:00</option>
                </select>
              </div>
            )}
          </div>
        </div>
      </section>

      {/* Channel Routing by Category */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
          <h2 className="font-heading text-sm font-bold text-black">
            Alert Channels by Category
          </h2>
          <p className="text-[11px] text-ink-muted mt-0.5">
            Turning off In-App hides alerts in that category from your inbox and unread badges.
          </p>
        </div>

        {/* Mobile Cards */}
        <div className="divide-y divide-divider/60 sm:hidden">
          {preferences.map((pref) => (
            <div key={`${pref.scope}-${pref.category}`} className="p-4 space-y-3">
              <div className="flex items-start gap-2.5">
                <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-app border border-divider text-ink-muted">
                  <CategoryGlyph category={pref.category} />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <p className="text-sm font-bold text-ink">{pref.label}</p>
                    {!pref.inApp && (
                      <span className="inline-flex rounded-full border border-amber-200/80 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                        Muted in Inbox
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-ink-muted mt-0.5">{pref.description}</p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-1">
                {CHANNELS.map(({ key, label }) => {
                  const enabled = pref[key]
                  return (
                    <div
                      key={key}
                      className="flex flex-col items-center gap-1.5 rounded-lg border border-divider bg-app/35 py-2 px-1"
                    >
                      <span className="text-[11px] font-semibold text-ink-muted">{label}</span>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={enabled}
                        aria-label={`Toggle ${label} alerts for ${pref.label}`}
                        onClick={() => {
                          onUpdatePreference(scope, pref.category, key, !enabled)
                          onNotice(
                            `${!enabled ? 'Enabled' : 'Disabled'} ${label} alerts for ${pref.label}.`,
                          )
                        }}
                        className={`relative inline-flex h-5.5 w-10 items-center rounded-full transition-colors cursor-pointer ${
                          enabled ? 'bg-primary' : 'bg-divider'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                            enabled ? 'translate-x-5' : 'translate-x-1'
                          }`}
                        />
                      </button>
                    </div>
                  )
                })}
              </div>
            </div>
          ))}
        </div>

        {/* Desktop Table */}
        <div className="hidden sm:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-divider bg-app/50 text-[11px] font-bold uppercase tracking-wider text-ink-muted">
                <th className="py-3 px-5">Alert Category</th>
                <th className="py-3 px-4 text-center w-28">In-App</th>
                <th className="py-3 px-4 text-center w-28">Email</th>
                <th className="py-3 px-4 text-center w-28">SMS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/60">
              {preferences.map((pref) => (
                <tr key={`${pref.scope}-${pref.category}`} className="hover:bg-app/25">
                  <td className="py-3.5 px-5">
                    <div className="flex items-start gap-3">
                      <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-app border border-divider text-ink-muted">
                        <CategoryGlyph category={pref.category} />
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="text-sm font-bold text-ink">{pref.label}</p>
                          {!pref.inApp && (
                            <span className="inline-flex rounded-full border border-amber-200/80 bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                              Muted in Inbox
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-ink-muted mt-0.5">{pref.description}</p>
                      </div>
                    </div>
                  </td>

                  {CHANNELS.map(({ key, label }) => {
                    const enabled = pref[key]
                    return (
                      <td key={key} className="py-3.5 px-4 text-center">
                        <button
                          type="button"
                          role="switch"
                          aria-checked={enabled}
                          aria-label={`Toggle ${label} alerts for ${pref.label}`}
                          onClick={() => {
                            onUpdatePreference(scope, pref.category, key, !enabled)
                            onNotice(
                              `${!enabled ? 'Enabled' : 'Disabled'} ${label} alerts for ${pref.label}.`,
                            )
                          }}
                          className={`relative inline-flex h-5.5 w-10 items-center rounded-full transition-colors cursor-pointer ${
                            enabled ? 'bg-primary' : 'bg-divider'
                          }`}
                        >
                          <span
                            className={`inline-block h-4 w-4 rounded-full bg-white shadow transition-transform ${
                              enabled ? 'translate-x-5' : 'translate-x-1'
                            }`}
                          />
                        </button>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  )
}
