import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import { downloadCsvFile } from '../../../shared/lib/exportUtils'
import { Alert } from '../../../shared/ui/Alert'
import { TablePagination } from '../../../shared/ui/TablePagination'
import { DownloadIcon, SearchIcon } from '../../../shared/ui/icons'

export function PlatformTerminalsPage() {
  const {
    platformTerminals,
    platformBusinesses,
    syncPlatformTerminal,
    togglePlatformTerminalRevoke,
  } = useWorkspaceData()

  const [companyFilter, setCompanyFilter] = useState('All')
  const [statusFilter, setStatusFilter] = useState<'All' | 'Online' | 'Offline' | 'Revoked'>('All')
  const [searchQuery, setSearchQuery] = useState('')
  const [currentPage, setCurrentPage] = useState(1)
  const [pageSize, setPageSize] = useState(8)
  const [notice, setNotice] = useState<string | null>(null)

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return platformTerminals.filter((t) => {
      if (companyFilter !== 'All' && t.businessId !== companyFilter) return false
      if (statusFilter !== 'All' && t.status !== statusFilter) return false
      if (!q) return true
      return (
        t.code.toLowerCase().includes(q) ||
        t.name.toLowerCase().includes(q) ||
        t.businessName.toLowerCase().includes(q) ||
        t.branchName.toLowerCase().includes(q) ||
        t.activeCashier.toLowerCase().includes(q)
      )
    })
  }, [platformTerminals, companyFilter, statusFilter, searchQuery])

  const safePage = Math.min(currentPage, Math.max(1, Math.ceil(filtered.length / pageSize)))
  const paginated = filtered.slice((safePage - 1) * pageSize, safePage * pageSize)

  const onlineCount = platformTerminals.filter((t) => t.status === 'Online').length
  const offlineCount = platformTerminals.filter((t) => t.status === 'Offline').length
  const revokedCount = platformTerminals.filter((t) => t.status === 'Revoked').length
  const totalQueued = platformTerminals.reduce((s, t) => s + t.pendingOfflineTx, 0)

  const statusPill = (status: 'Online' | 'Offline' | 'Revoked') => {
    if (status === 'Online') return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
    if (status === 'Offline') return 'bg-amber-50 text-amber-900 border border-amber-200/80'
    return 'bg-rose-50 text-rose-800 border border-rose-200/80'
  }

  const handleExport = () => {
    downloadCsvFile(`platform_terminals_${new Date().toISOString().slice(0, 10)}.csv`, [
      ['Code', 'Terminal Name', 'Company', 'Branch', 'Status', 'Version', 'Last Sync', 'Queued Offline Tx', 'Active Cashier'],
      ...filtered.map((t) => [
        t.code,
        t.name,
        t.businessName,
        t.branchName,
        t.status,
        t.appVersion,
        t.lastSyncAt,
        t.pendingOfflineTx,
        t.activeCashier,
      ]),
    ])
    setNotice(`Exported ${filtered.length} POS terminal records to CSV.`)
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
        <Alert variant="info" onDismiss={() => setNotice(null)} className="text-sm">
          {notice}
        </Alert>
      )}

      {/* 4 KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm font-bold text-black">Registered Terminals</p>
          <p className="mt-2 font-heading text-xl font-extrabold text-ink tabular-nums">
            {platformTerminals.length}
          </p>
          <p className="mt-1 text-xs text-ink-muted">
            Across {platformBusinesses.reduce((s, b) => s + b.activeShops, 0)} active branches
          </p>
        </div>

        <div className="rounded-xl border border-emerald-200/80 bg-emerald-50/35 p-4 sm:p-5">
          <p className="text-sm font-bold text-black">Online Now</p>
          <p className="mt-2 font-heading text-xl font-extrabold text-emerald-700 tabular-nums">
            {onlineCount}
          </p>
          <p className="mt-1 text-xs text-ink-muted">Live heartbeat verified</p>
        </div>

        <div
          className={`rounded-xl border p-4 sm:p-5 ${
            offlineCount > 0 || totalQueued > 0
              ? 'border-amber-200/80 bg-amber-50/35'
              : 'border-divider bg-surface'
          }`}
        >
          <p className="text-sm font-bold text-black">Offline / Queued</p>
          <p
            className={`mt-2 font-heading text-xl font-extrabold tabular-nums ${
              offlineCount > 0 ? 'text-amber-800' : 'text-ink'
            }`}
          >
            {offlineCount} tills
          </p>
          <p className="mt-1 text-xs text-ink-muted tabular-nums">
            {totalQueued} pending offline tx
          </p>
        </div>

        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5">
          <p className="text-sm font-bold text-black">Revoked Devices</p>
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
              {platformBusinesses.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter terminals by status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value as 'All' | 'Online' | 'Offline' | 'Revoked')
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
              placeholder="Search code, branch, cashier..."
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
                <th className="py-2.5 px-3">Active Cashier</th>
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
                    No terminals match your filter.
                  </td>
                </tr>
              ) : (
                paginated.map((t) => (
                  <tr key={t.id} className="hover:bg-app/40 transition-colors">
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-mono font-semibold text-ink">{t.code}</div>
                      <div className="text-[11px] text-ink-muted">{t.name}</div>
                    </td>
                    <td className="py-3 px-3">
                      <Link
                        to={`/platform/businesses/${t.businessId}`}
                        className="font-semibold text-ink hover:text-primary hover:underline"
                      >
                        {t.businessName}
                      </Link>
                      <div className="text-[11px] text-ink-muted">{t.branchName}</div>
                    </td>
                    <td className="py-3 px-3 text-ink whitespace-nowrap">{t.activeCashier}</td>
                    <td className="py-3 px-3 font-mono text-xs text-ink-muted whitespace-nowrap">
                      {t.appVersion}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="text-xs text-ink">{t.lastSyncAt}</div>
                      {t.pendingOfflineTx > 0 && (
                        <div className="text-[10px] font-semibold text-amber-800 tabular-nums">
                          {t.pendingOfflineTx} offline tx queued
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${statusPill(t.status)}`}>
                        {t.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-2.5">
                      {(t.status === 'Offline' || t.pendingOfflineTx > 0) && (
                        <button
                          type="button"
                          onClick={() => {
                            syncPlatformTerminal(t.id)
                            setNotice(`Triggered sync on ${t.code} (${t.businessName}).`)
                          }}
                          className="text-xs font-semibold text-primary hover:underline cursor-pointer"
                        >
                          Force Sync
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => {
                          togglePlatformTerminalRevoke(t.id)
                          setNotice(
                            `${t.status === 'Revoked' ? 'Reactivated' : 'Revoked'} terminal ${t.code}.`,
                          )
                        }}
                        className={`text-xs font-semibold hover:underline cursor-pointer ${
                          t.status === 'Revoked' ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {t.status === 'Revoked' ? 'Reactivate' : 'Revoke'}
                      </button>
                    </td>
                  </tr>
                ))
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
