import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { extractErrorMessage } from '../../../shared/api/httpClient'
import { useAllPages } from '../../../shared/hooks/useAllPages'
import { downloadCsvFile } from '../../../shared/lib/exportUtils'
import { formatDateTime } from '../../../shared/lib/money'
import { Alert } from '../../../shared/ui/Alert'
import { TablePagination } from '../../../shared/ui/TablePagination'
import { DownloadIcon, SearchIcon } from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import {
  getDeviceHealth,
  listTerminals,
  requestTerminalSync,
  revokeTerminal,
  type DeviceHealth,
  type PlatformTerminal,
  type TerminalConnection,
} from '../api/platformTerminalsApi'

type StatusLabel = 'Online' | 'Offline' | 'Revoked'
const STATUS_LABEL: Record<TerminalConnection, StatusLabel> = {
  online: 'Online',
  offline: 'Offline',
  revoked: 'Revoked',
}

export function PlatformTerminalsPage() {
  const { session } = useAuth()
  const token = session?.token || ''

  const {
    items: platformTerminals,
    loading,
    error: loadError,
    truncated,
    reload,
  } = useAllPages<PlatformTerminal>(
    token ? 'terminals:all' : null,
    (cursor, signal) => listTerminals(token, { cursor, limit: 100, signal }),
    'Unable to load terminals.',
  )
  const [health, setHealth] = useState<DeviceHealth | null>(null)
  const [healthTick, setHealthTick] = useState(0)

  useEffect(() => {
    if (!token) return
    const controller = new AbortController()
    getDeviceHealth(token, controller.signal)
      .then(setHealth)
      .catch(() => setHealth(null))
    return () => controller.abort()
  }, [token, healthTick])

  const [companyFilter, setCompanyFilter] = useState('All')
  const [statusFilter, setStatusFilter] = useState<'All' | StatusLabel>('All')
  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(8)
  const [notice, setNotice] = useState<{ variant: 'info' | 'danger'; text: string } | null>(null)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [revokeTarget, setRevokeTarget] = useState<PlatformTerminal | null>(null)
  const [revokeReason, setRevokeReason] = useState('')

  const companies = useMemo(() => {
    const map = new Map<string, string>()
    for (const t of platformTerminals) if (t.business?.id) map.set(t.business.id, t.business.name)
    return [...map.entries()].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name))
  }, [platformTerminals])

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return platformTerminals.filter((t) => {
      if (companyFilter !== 'All' && t.business?.id !== companyFilter) return false
      if (statusFilter !== 'All' && STATUS_LABEL[t.connection] !== statusFilter) return false
      if (!q) return true
      return [t.receiptPrefix, t.till?.name, t.business?.name, t.branch?.name, t.installationId, t.appVersion]
        .join(' ')
        .toLowerCase()
        .includes(q)
    })
  }, [platformTerminals, companyFilter, statusFilter, searchQuery])

  const safePage = Math.min(currentPage, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paginated = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  const onlineCount = health?.terminals.online ?? platformTerminals.filter((t) => t.connection === 'online').length
  const offlineCount =
    health?.terminals.offline ?? platformTerminals.filter((t) => t.connection === 'offline').length
  const revokedCount = platformTerminals.filter((t) => t.connection === 'revoked').length
  const totalQueued =
    health?.uploads.reportedQueued ?? platformTerminals.reduce((s, t) => s + (t.reported?.queueDepth ?? 0), 0)
  const branchCount = new Set(platformTerminals.map((t) => t.branch?.id).filter(Boolean)).size

  const statusPill = (status: StatusLabel) => {
    if (status === 'Online') return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
    if (status === 'Offline') return 'bg-amber-50 text-amber-900 border border-amber-200/80'
    return 'bg-rose-50 text-rose-800 border border-rose-200/80'
  }

  const handleSync = async (t: PlatformTerminal) => {
    setBusyId(t.id)
    try {
      const res = await requestTerminalSync(token, t.id, 'Requested from the Super Admin terminal list')
      setNotice({
        variant: 'info',
        text: `Asked ${t.till?.name || t.receiptPrefix} (${t.business?.name}) to upload. Status: ${res.status}.`,
      })
    } catch (cause) {
      setNotice({ variant: 'danger', text: extractErrorMessage(cause, 'Could not request a sync.') })
    } finally {
      setBusyId(null)
    }
  }

  const handleRevoke = async () => {
    if (!revokeTarget || !revokeReason.trim()) return
    setBusyId(revokeTarget.id)
    try {
      await revokeTerminal(token, revokeTarget.id, revokeReason)
      setNotice({ variant: 'info', text: `Revoked terminal ${revokeTarget.till?.name || revokeTarget.receiptPrefix}.` })
      setRevokeTarget(null)
      setRevokeReason('')
      reload()
      setHealthTick((x) => x + 1)
    } catch (cause) {
      setNotice({ variant: 'danger', text: extractErrorMessage(cause, 'Could not revoke the terminal.') })
    } finally {
      setBusyId(null)
    }
  }

  const handleExport = () => {
    downloadCsvFile(`platform_terminals_${new Date().toISOString().slice(0, 10)}.csv`, [
      ['Receipt Prefix', 'Till', 'Company', 'Branch', 'Status', 'Platform', 'Version', 'Last Seen', 'Last Upload', 'Queued Events', 'Open Exceptions'],
      ...filtered.map((t) => [
        t.receiptPrefix,
        t.till?.name || '',
        t.business?.name || '',
        t.branch?.name || '',
        STATUS_LABEL[t.connection],
        t.platform,
        t.appVersion,
        t.lastSeenAt || '',
        t.lastPushAt || '',
        t.reported?.queueDepth ?? '',
        t.openExceptions,
      ]),
    ])
    setNotice({ variant: 'info', text: `Exported ${filtered.length} POS terminal records to CSV.` })
  }

  return (
    <div className="space-y-5 pb-10">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            Branches &amp; POS Terminals
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Monitor device connectivity, offline sync queues, software versions, and remote terminal revocation
          </p>
        </div>

        <button
          type="button"
          onClick={handleExport}
          className="inline-flex items-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3.5 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer self-start sm:self-auto"
        >
          <DownloadIcon className="h-3.5 w-3.5 text-ink-muted" />
          <span>Export CSV</span>
        </button>
      </div>

      {notice && (
        <Alert variant={notice.variant} onDismiss={() => setNotice(null)} className="text-sm">
          {notice.text}
        </Alert>
      )}

      {loadError && (
        <Alert variant="danger" className="text-sm">
          <span>{loadError}</span>{' '}
          <button type="button" onClick={reload} className="font-semibold underline cursor-pointer">
            Retry
          </button>
        </Alert>
      )}

      {truncated && (
        <Alert variant="warning" className="text-sm">
          Showing the first {platformTerminals.length} terminals.
        </Alert>
      )}

      {health && health.versions.belowMinimum > 0 && (
        <Alert variant="warning" className="text-sm">
          {health.versions.belowMinimum} terminal{health.versions.belowMinimum === 1 ? ' is' : 's are'} below the
          minimum till version {health.versions.minimum}.
        </Alert>
      )}

      {revokeTarget && (
        <section className="rounded-xl border border-rose-200 bg-surface p-4 space-y-3">
          <p className="text-sm font-semibold text-ink">
            Revoke {revokeTarget.till?.name || revokeTarget.receiptPrefix} at {revokeTarget.business?.name}? The till
            must be enrolled again before it can sell or upload.
          </p>
          <input
            type="text"
            value={revokeReason}
            maxLength={500}
            onChange={(e) => setRevokeReason(e.target.value)}
            placeholder="Reason (required)"
            className="h-9 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setRevokeTarget(null)
                setRevokeReason('')
              }}
              className="h-8.5 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!revokeReason.trim() || busyId === revokeTarget.id}
              onClick={() => void handleRevoke()}
              className="h-8.5 rounded-lg bg-rose-600 px-3 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
            >
              Revoke Terminal
            </button>
          </div>
        </section>
      )}

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm font-bold text-black">Total Terminals</p>
          <p className="mt-2 font-heading text-xl font-extrabold text-ink tabular-nums">
            {platformTerminals.length}
          </p>
          <p className="mt-1 text-xs text-ink-muted">Across {branchCount} branches</p>
        </div>

        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm font-bold text-black">Online</p>
          <p className="mt-2 font-heading text-xl font-extrabold text-emerald-700 tabular-nums">
            {onlineCount}
          </p>
          <p className="mt-1 text-xs text-ink-muted">Connected now</p>
        </div>

        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm font-bold text-black">Offline</p>
          <p
            className={`mt-2 font-heading text-xl font-extrabold tabular-nums ${
              offlineCount > 0 ? 'text-amber-800' : 'text-ink'
            }`}
          >
            {offlineCount}
          </p>
          <p className="mt-1 text-xs text-ink-muted tabular-nums">
            {totalQueued} queued events
          </p>
        </div>

        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm font-bold text-black">Revoked</p>
          <p className="mt-2 font-heading text-xl font-extrabold text-ink tabular-nums">
            {revokedCount}
          </p>
          <p className="mt-1 text-xs text-ink-muted">Remote token invalidated</p>
        </div>
      </div>

      {/* Terminals Table */}
      <section className="rounded-xl border border-divider bg-surface overflow-hidden">
        <div className="px-4 sm:px-5 py-3.5 border-b border-divider/80 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex flex-wrap items-center gap-2">
            <select
              aria-label="Filter terminals by company"
              value={companyFilter}
              onChange={(e) => {
                setCompanyFilter(e.target.value)
                setCurrentPage(1)
              }}
              className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
            >
              <option value="All">All Companies</option>
              {companies.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter terminals by status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as 'All' | StatusLabel)
                setCurrentPage(1)
              }}
              className="h-8.5 rounded-lg border border-divider bg-surface px-2.5 text-xs font-medium text-ink cursor-pointer"
            >
              <option value="All">All Statuses</option>
              <option value="Online">Online</option>
              <option value="Offline">Offline</option>
              <option value="Revoked">Revoked</option>
            </select>
          </div>

          <div className="relative w-full lg:w-64">
            <SearchIcon className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-ink-muted" />
            <input
              type="text"
              placeholder="Search till, branch, version..."
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value)
                setCurrentPage(1)
              }}
              className="h-8.5 w-full rounded-lg border border-divider bg-surface pl-8 pr-3 text-xs text-ink focus:border-primary focus:outline-none"
            />
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[840px] text-left text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-divider/80 bg-app/50 text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                <th className="py-2.5 px-4">Terminal</th>
                <th className="py-2.5 px-3">Company / Branch</th>
                <th className="py-2.5 px-3">Platform</th>
                <th className="py-2.5 px-3">App Version</th>
                <th className="py-2.5 px-3">Sync &amp; Queue</th>
                <th className="py-2.5 px-3">Status</th>
                <th className="py-2.5 px-4 text-right">Remote Control</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-divider/60">
              {paginated.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-xs text-ink-muted">
                    {loading ? 'Loading terminals…' : 'No terminals match your filter.'}
                  </td>
                </tr>
              ) : (
                paginated.map((t) => {
                  const status = STATUS_LABEL[t.connection]
                  const queued = t.reported?.queueDepth ?? 0
                  return (
                    <tr key={t.id} className="hover:bg-app/40 transition-colors">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-mono font-semibold text-ink">{t.receiptPrefix}</div>
                        <div className="text-[11px] text-ink-muted">{t.till?.name}</div>
                      </td>
                      <td className="py-3 px-3">
                        <Link
                          to={`/platform/businesses/${t.business?.id}`}
                          className="font-semibold text-ink hover:text-primary hover:underline"
                        >
                          {t.business?.name}
                        </Link>
                        <div className="text-[11px] text-ink-muted">{t.branch?.name}</div>
                      </td>
                      <td className="py-3 px-3 text-ink whitespace-nowrap">{t.platform}</td>
                      <td className="py-3 px-3 font-mono text-xs text-ink-muted whitespace-nowrap">{t.appVersion}</td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="text-xs text-ink">
                          {t.lastPushAt ? formatDateTime(t.lastPushAt) : 'Never uploaded'}
                        </div>
                        {queued > 0 && (
                          <div className="text-[10px] font-semibold text-amber-800 tabular-nums">
                            {queued} offline events queued
                          </div>
                        )}
                        {t.openExceptions > 0 && (
                          <div className="text-[10px] font-semibold text-rose-700 tabular-nums">
                            {t.openExceptions} open exception{t.openExceptions === 1 ? '' : 's'}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusPill(status)}`}>
                          {status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap space-x-2.5">
                        {t.connection !== 'revoked' && (
                          <>
                            <button
                              type="button"
                              disabled={busyId === t.id}
                              onClick={() => void handleSync(t)}
                              className="text-xs font-semibold text-primary hover:underline cursor-pointer disabled:opacity-50"
                            >
                              Force Sync
                            </button>
                            <button
                              type="button"
                              disabled={busyId === t.id}
                              onClick={() => {
                                setRevokeTarget(t)
                                setRevokeReason('')
                              }}
                              className="text-xs font-semibold text-rose-700 hover:underline cursor-pointer disabled:opacity-50"
                            >
                              Revoke
                            </button>
                          </>
                        )}
                        {t.connection === 'revoked' && (
                          <span className="text-[11px] text-ink-muted" title={t.revokedReason || undefined}>
                            Re-enrol to restore
                          </span>
                        )}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>

        {filtered.length > pageSize && (
          <TablePagination
            currentPage={safePage}
            totalItems={filtered.length}
            pageSize={pageSize}
            onPageChange={setCurrentPage}
            onPageSizeChange={(s) => {
              setPageSize(s)
              setCurrentPage(1)
            }}
            itemLabel="terminals"
          />
        )}
      </section>
    </div>
  )
}

export default PlatformTerminalsPage
