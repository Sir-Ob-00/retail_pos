import { useCallback, useContext, useEffect, useState } from 'react'
import { Link } from 'react-router'
import { extractErrorMessage } from '../../../shared/api/httpClient'
import { Alert } from '../../../shared/ui/Alert'
import {
  AlertTriangleIcon,
  ArrowRightIcon,
  BoxesIcon,
  CheckCircleIcon,
  RefreshCwIcon,
  ShoppingCartIcon,
  StoreIcon,
} from '../../../shared/ui/icons'
import { AuthContext } from '../../auth/context/authContextDef'
import {
  getBusinessWorkspace,
  type LiveWorkspaceSummary,
} from '../api/dashboardApi'

function formatQuickLinkLabel(path: string): string {
  const clean = path.replace(/^\/+/, '')
  if (!clean) return 'Home'
  return clean
    .split(/[/-]/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ')
}

export function LiveRoleWorkspaceView() {
  const auth = useContext(AuthContext)
  const token = auth?.session?.token || ''
  const businessId = auth?.session?.activeBusiness.businessId || ''
  const businessName = auth?.session?.activeBusiness.businessName || 'Workspace'

  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [workspace, setWorkspace] = useState<LiveWorkspaceSummary | null>(null)

  const loadWorkspace = useCallback(
    async (signal?: AbortSignal) => {
      if (!token || !businessId || businessId === 'unassigned') return
      setLoading(true)
      setError(null)
      try {
        const data = await getBusinessWorkspace(token, businessId, signal)
        setWorkspace(data)
      } catch (err) {
        if (signal?.aborted) return
        setError(extractErrorMessage(err, 'Could not load workspace summary.'))
      } finally {
        if (!signal?.aborted) setLoading(false)
      }
    },
    [token, businessId],
  )

  useEffect(() => {
    const controller = new AbortController()
    const timer = window.setTimeout(() => {
      void loadWorkspace(controller.signal)
    }, 0)
    return () => {
      window.clearTimeout(timer)
      controller.abort()
    }
  }, [loadWorkspace])

  const branchNameById = new Map(
    (workspace?.branches ?? []).map((b) => [b.id, b.name]),
  )

  return (
    <div className="space-y-5 pb-10">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
            {businessName} Workspace
          </h1>
          <p className="text-xs text-ink-muted mt-0.5">
            Live branch assignments, open shift status, and stock alerts
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadWorkspace()}
          disabled={loading}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer self-start"
        >
          <RefreshCwIcon className="h-3.5 w-3.5 text-ink-muted" />
          <span>Refresh</span>
        </button>
      </div>

      {error && (
        <Alert variant="danger" className="text-sm">
          {error}
        </Alert>
      )}

      {loading && !workspace ? (
        <div className="rounded-xl border border-divider bg-surface p-8 text-center text-sm text-ink-muted">
          Loading workspace summary…
        </div>
      ) : workspace ? (
        <>
          {/* Open Shift Status */}
          <div className="rounded-xl border border-divider bg-surface p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-start gap-3">
              <div
                className={`mt-0.5 rounded-lg p-2 ${
                  workspace.openShift
                    ? 'bg-emerald-50 text-emerald-700'
                    : 'bg-app text-ink-muted'
                }`}
              >
                {workspace.openShift ? (
                  <CheckCircleIcon className="h-5 w-5" />
                ) : (
                  <ShoppingCartIcon className="h-5 w-5" />
                )}
              </div>
              <div>
                <h2 className="font-heading text-sm font-bold text-ink">
                  {workspace.openShift ? 'Active Till Shift Open' : 'No Active Till Shift'}
                </h2>
                <p className="text-xs text-ink-muted mt-0.5">
                  {workspace.openShift
                    ? `${branchNameById.get(workspace.openShift.branchId) || workspace.openShift.branchId} · Business date ${workspace.openShift.businessDate}`
                    : 'Open a shift from Shifts or POS when you are ready to sell.'}
                </p>
              </div>
            </div>

            <Link
              to={workspace.openShift ? '/pos' : '/shifts'}
              className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-3.5 text-xs font-semibold text-white hover:opacity-95 transition self-start sm:self-auto"
            >
              <span>{workspace.openShift ? 'Go to POS' : 'Open Shift'}</span>
              <ArrowRightIcon className="h-3.5 w-3.5" />
            </Link>
          </div>

          {/* Assigned Branches & Stock Alerts */}
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {workspace.branches.map((branch) => {
              const alert = workspace.stockAlerts.find((a) => a.branchId === branch.id)
              const low = alert?.lowStockAlerts ?? 0
              const neg = alert?.negativeStockAlerts ?? 0
              return (
                <div
                  key={branch.id}
                  className="rounded-xl border border-divider bg-surface p-4 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <StoreIcon className="h-4 w-4 text-primary" />
                      <h3 className="font-heading text-sm font-bold text-ink">{branch.name}</h3>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-lg border border-divider/70 bg-app/40 p-2.5">
                      <div className="text-[11px] text-ink-muted">Low Stock</div>
                      <div
                        className={`text-base font-bold mt-0.5 ${
                          low > 0 ? 'text-amber-700' : 'text-ink'
                        }`}
                      >
                        {low}
                      </div>
                    </div>
                    <div className="rounded-lg border border-divider/70 bg-app/40 p-2.5">
                      <div className="text-[11px] text-ink-muted">Negative Stock</div>
                      <div
                        className={`text-base font-bold mt-0.5 ${
                          neg > 0 ? 'text-rose-700' : 'text-ink'
                        }`}
                      >
                        {neg}
                      </div>
                    </div>
                  </div>
                  {(low > 0 || neg > 0) && (
                    <Link
                      to="/inventory"
                      className="inline-flex items-center gap-1 text-xs font-semibold text-primary hover:underline"
                    >
                      <AlertTriangleIcon className="h-3.5 w-3.5" />
                      <span>Review stock alerts</span>
                    </Link>
                  )}
                </div>
              )
            })}
          </div>

          {/* Quick Links */}
          {workspace.quickLinks.length > 0 && (
            <div className="rounded-xl border border-divider bg-surface p-5 space-y-3">
              <div className="flex items-center gap-2">
                <BoxesIcon className="h-4 w-4 text-primary" />
                <h2 className="font-heading text-sm font-bold text-ink">Quick Actions</h2>
              </div>
              <div className="flex flex-wrap gap-2">
                {workspace.quickLinks.map((path) => (
                  <Link
                    key={path}
                    to={path}
                    className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-divider bg-app/50 px-3.5 text-xs font-semibold text-ink hover:bg-app transition"
                  >
                    <span>{formatQuickLinkLabel(path)}</span>
                    <ArrowRightIcon className="h-3.5 w-3.5 text-ink-muted" />
                  </Link>
                ))}
              </div>
            </div>
          )}
        </>
      ) : null}
    </div>
  )
}
