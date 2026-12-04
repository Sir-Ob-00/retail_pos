import { useState } from 'react'
import { Link } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import { Alert } from '../../../shared/ui/Alert'
import { CheckCircleIcon, ShieldCheckIcon } from '../../../shared/ui/icons'

export function PlatformSupportPage() {
  const {
    platformBusinesses,
    supportSessions,
    platformSettings,
    revokeSupportAccess,
    updatePlatformSettings,
  } = useWorkspaceData()

  const [bannerDraft, setBannerDraft] = useState(platformSettings.maintenanceBanner)
  const [graceDaysDraft, setGraceDaysDraft] = useState(String(platformSettings.autoGracePeriodDays))
  const [notice, setNotice] = useState<string | null>(null)

  const activeSessions = supportSessions.filter((s) => s.status === 'Active')
  const fleetWatchlist = platformBusinesses.filter(
    (b) => b.pendingSyncEvents > 0 || b.onlineTills < b.activeTills || b.healthStatus !== 'Healthy',
  )

  const handleSavePolicy = () => {
    updatePlatformSettings({
      maintenanceBanner: bannerDraft.trim(),
      autoGracePeriodDays: Math.max(1, Math.min(30, Number(graceDaysDraft) || 7)),
    })
    setNotice('Saved global platform policies and logged in Audit History.')
  }

  return (
    <div className="space-y-5 pb-10">
      <div>
        <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
          Support Desk &amp; Fleet Controls
        </h1>
        <p className="text-xs text-ink-muted mt-0.5">
          Monitor active timed support grants, degraded sync queues, and global platform governance policies
        </p>
      </div>

      {notice && (
        <Alert variant="success" onDismiss={() => setNotice(null)} className="text-sm">
          {notice}
        </Alert>
      )}

      {/* Active & Historical Support Sessions */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-divider/80 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ShieldCheckIcon className="h-4.5 w-4.5 text-amber-600" />
            <h2 className="font-heading text-sm sm:text-base font-bold text-black">
              Audited Support Access Sessions ({activeSessions.length} active)
            </h2>
          </div>
          <Link to="/platform/companies" className="text-xs font-semibold text-primary hover:underline">
            Grant access from a company &rarr;
          </Link>
        </div>

        {supportSessions.length === 0 ? (
          <p className="p-5 text-xs text-ink-muted">
            No timed support sessions have been granted yet. Open any company in the Companies Directory to grant a 15–120 minute audited session.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-divider/70 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  <th className="py-2.5 px-4">Session / Company</th>
                  <th className="py-2.5 px-3">Granted By</th>
                  <th className="py-2.5 px-3">Ticket / Reason</th>
                  <th className="py-2.5 px-3">Duration</th>
                  <th className="py-2.5 px-3">Status</th>
                  <th className="py-2.5 px-4 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider/60">
                {supportSessions.map((sess) => (
                  <tr key={sess.id} className="hover:bg-app/40 transition-colors">
                    <td className="py-2.5 px-4">
                      <div className="font-mono font-semibold text-ink">{sess.id}</div>
                      <Link
                        to={`/platform/businesses/${sess.businessId}`}
                        className="text-xs text-primary hover:underline"
                      >
                        {sess.businessName}
                      </Link>
                    </td>
                    <td className="py-2.5 px-3 text-ink">{sess.grantedBy}</td>
                    <td className="py-2.5 px-3 text-ink-muted max-w-[260px] truncate">{sess.reason}</td>
                    <td className="py-2.5 px-3 tabular-nums text-ink">{sess.durationMinutes} min</td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                          sess.status === 'Active'
                            ? 'bg-amber-50 text-amber-900 border border-amber-200/80'
                            : 'bg-app text-ink-muted border border-divider'
                        }`}
                      >
                        {sess.status}
                      </span>
                    </td>
                    <td className="py-2.5 px-4 text-right">
                      {sess.status === 'Active' ? (
                        <button
                          type="button"
                          onClick={() => {
                            revokeSupportAccess(sess.id)
                            setNotice(`Revoked support session ${sess.id} for ${sess.businessName}.`)
                          }}
                          className="inline-flex items-center h-7.5 rounded-lg border border-rose-200 bg-rose-50 px-2.5 text-xs font-semibold text-rose-800 hover:bg-rose-100 cursor-pointer"
                        >
                          Revoke
                        </button>
                      ) : (
                        <span className="text-[11px] text-ink-muted">{sess.status}</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Fleet Sync Watchlist & Platform Policy Controls */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-7 rounded-xl border border-divider bg-surface overflow-hidden">
          <div className="px-4 sm:px-5 py-3.5 border-b border-divider/80">
            <h2 className="font-heading text-sm sm:text-base font-bold text-black">
              Fleet Sync &amp; Offline Till Watchlist ({fleetWatchlist.length})
            </h2>
          </div>
          {fleetWatchlist.length === 0 ? (
            <p className="p-5 text-xs text-ink-muted">
              All tenant tills are online with zero queued offline sync events.
            </p>
          ) : (
            <div className="divide-y divide-divider/60">
              {fleetWatchlist.map((biz) => (
                <div
                  key={biz.id}
                  className="px-4 sm:px-5 py-3 flex items-center justify-between gap-3 text-xs"
                >
                  <div className="min-w-0">
                    <Link
                      to={`/platform/businesses/${biz.id}`}
                      className="text-sm font-semibold text-ink hover:text-primary hover:underline"
                    >
                      {biz.name}
                    </Link>
                    <p className="text-ink-muted mt-0.5 tabular-nums">
                      {biz.onlineTills}/{biz.activeTills} tills online · {biz.pendingSyncEvents} queued sync events · Last active {biz.lastActivityAt}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                        biz.healthStatus === 'Critical'
                          ? 'bg-rose-50 text-rose-800 border border-rose-200/80'
                          : 'bg-amber-50 text-amber-900 border border-amber-200/80'
                      }`}
                    >
                      {biz.healthStatus}
                    </span>
                    <Link
                      to={`/platform/businesses/${biz.id}`}
                      className="inline-flex items-center h-7.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-semibold text-primary hover:bg-selected/40"
                    >
                      Inspect
                    </Link>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-5 rounded-xl border border-divider bg-surface p-5 space-y-4">
          <h2 className="font-heading text-sm sm:text-base font-bold text-black">
            Global Platform Policies
          </h2>

          <label className="flex items-start justify-between gap-3 cursor-pointer">
            <div>
              <p className="text-xs font-semibold text-ink">Allow Self-Serve Company Signups</p>
              <p className="text-[11px] text-ink-muted">
                Let new business owners register trials directly from the landing page
              </p>
            </div>
            <input
              type="checkbox"
              checked={platformSettings.allowSelfServeSignups}
              onChange={(e) => {
                updatePlatformSettings({ allowSelfServeSignups: e.target.checked })
                setNotice(
                  `Self-serve signups ${e.target.checked ? 'enabled' : 'paused'} across the platform.`,
                )
              }}
              className="mt-0.5 h-4 w-4 accent-primary cursor-pointer"
            />
          </label>

          <label className="flex items-start justify-between gap-3 cursor-pointer pt-2 border-t border-divider/60">
            <div>
              <p className="text-xs font-semibold text-ink">Enforce MFA for Business Owners</p>
              <p className="text-[11px] text-ink-muted">
                Require 2-step verification on all company admin accounts
              </p>
            </div>
            <input
              type="checkbox"
              checked={platformSettings.enforceOwnerMfa}
              onChange={(e) => {
                updatePlatformSettings({ enforceOwnerMfa: e.target.checked })
                setNotice(
                  `Owner MFA enforcement ${e.target.checked ? 'enabled' : 'disabled'}.`,
                )
              }}
              className="mt-0.5 h-4 w-4 accent-primary cursor-pointer"
            />
          </label>

          <div className="space-y-1.5 pt-2 border-t border-divider/60">
            <label htmlFor="grace-days" className="text-xs font-semibold text-ink">
              Auto-Grace Window Before Suspension (days)
            </label>
            <input
              id="grace-days"
              type="number"
              min="1"
              max="30"
              value={graceDaysDraft}
              onChange={(e) => setGraceDaysDraft(e.target.value)}
              className="h-9.5 w-full rounded-lg border border-divider bg-surface px-3 text-sm tabular-nums text-ink focus:border-primary focus:outline-none"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="maint-banner" className="text-xs font-semibold text-ink">
              Maintenance Notice Banner (leave blank to hide)
            </label>
            <input
              id="maint-banner"
              type="text"
              value={bannerDraft}
              onChange={(e) => setBannerDraft(e.target.value)}
              placeholder="e.g. Scheduled billing gateway maintenance Sunday 02:00 UTC"
              className="h-9.5 w-full rounded-lg border border-divider bg-surface px-3 text-xs text-ink focus:border-primary focus:outline-none"
            />
          </div>

          <button
            type="button"
            onClick={handleSavePolicy}
            className="inline-flex h-9.5 w-full items-center justify-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer"
          >
            <CheckCircleIcon className="h-4 w-4" />
            <span>Save Governance Settings</span>
          </button>
        </section>
      </div>
    </div>
  )
}

export default PlatformSupportPage
