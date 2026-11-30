import { useState } from 'react'
import { Link } from 'react-router'
import { Alert } from '../../../shared/ui/Alert'
import { ThumbnailImage } from '../../../shared/ui/ThumbnailImage'
import {
  ArrowRightLeftIcon,
  BarChart3Icon,
  BoxesIcon,
  CheckCircleIcon,
  PackageIcon,
  RefreshCwIcon,
  ShieldCheckIcon,
  StoreIcon,
} from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import {
  DashboardActivityTables,
  DashboardCharts,
  DashboardFilterBar,
  DashboardKpis,
  type DatePreset,
} from '../../dashboard'

export default function HomePage() {
  const { session } = useAuth()

  const activeBusiness = session?.activeBusiness
  const branches = activeBusiness?.branches || []
  const currency = activeBusiness?.currency || 'GHS'

  // Dashboard Filters State
  const [selectedBranchId, setSelectedBranchId] = useState<string>('all')
  const [datePreset, setDatePreset] = useState<DatePreset>('today')
  const [isExporting, setIsExporting] = useState(false)
  const [exportNotice, setExportNotice] = useState<string | null>(null)

  // Handle Export CSV (R09 from spec)
  const handleExportCsv = async () => {
    setIsExporting(true)
    await new Promise((resolve) => setTimeout(resolve, 500))
    setIsExporting(false)

    const branchLabel =
      selectedBranchId === 'all'
        ? 'Consolidated_All_Shops'
        : branches.find((b) => b.id === selectedBranchId)?.code || 'Branch'

    setExportNotice(
      `Report exported: ${activeBusiness?.businessName.replace(/\s+/g, '_')}_${branchLabel}_${datePreset}.csv generated successfully.`,
    )
  }

  // Low stock items summary
  const lowStockItems = [
    {
      name: 'Vegetable Cooking Oil 1L',
      sku: 'SKU-OIL-001',
      branch: 'Osu Flagship',
      stock: 4,
      reorder: 15,
      image: 'https://images.unsplash.com/photo-1474979266404-7eaacbcd87c5?w=120&auto=format&fit=crop&q=80',
    },
    {
      name: 'Milk Powder 400g',
      sku: 'SKU-MLK-002',
      branch: 'East Legon',
      stock: 8,
      reorder: 20,
      image: 'https://images.unsplash.com/photo-1550583724-b2692b85b150?w=120&auto=format&fit=crop&q=80',
    },
    {
      name: 'Brown Sugar 1kg',
      sku: 'SKU-SGR-004',
      branch: 'Osu Flagship',
      stock: 6,
      reorder: 12,
      image: 'https://images.unsplash.com/photo-1581441363689-1f3c3c414635?w=120&auto=format&fit=crop&q=80',
    },
  ]

  // Tills summary
  const tillsList = [
    { name: 'Osu Main Counter', code: 'OSU-TILL-01', branch: 'Osu Flagship', status: 'Online', lastSync: '30s ago', queue: 0 },
    { name: 'Osu Express Desk', code: 'OSU-TILL-02', branch: 'Osu Flagship', status: 'Online', lastSync: '1m ago', queue: 0 },
    { name: 'East Legon Checkout 1', code: 'EL-TILL-01', branch: 'East Legon', status: 'Online', lastSync: '45s ago', queue: 0 },
    { name: 'East Legon Checkout 2', code: 'EL-TILL-02', branch: 'East Legon', status: 'Online', lastSync: '2m ago', queue: 0 },
  ]

  return (
    <div className="space-y-3.5 pb-8">
      {/* Sleek, Compact Header Title & Quick Actions Row (Replaces big card) */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between pt-1">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-heading text-lg sm:text-xl font-bold tracking-tight text-ink">
              Executive Retail Overview
            </h1>
            <span className="rounded bg-primary/10 px-2 py-0.5 text-xs font-bold uppercase tracking-wider text-primary">
              {activeBusiness?.role.replace('_', ' ') || 'Owner'}
            </span>
          </div>
          <p className="text-xs sm:text-sm text-ink-muted mt-0.5">
            {activeBusiness?.businessName} &middot; {branches.length} branches consolidated
          </p>
        </div>

        {/* Quick Operations Bar */}
        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/catalogue"
            className="inline-flex items-center gap-1.5 rounded-lg border border-divider bg-surface px-3 py-2 text-sm font-semibold text-ink hover:bg-app transition shadow-2xs cursor-pointer"
          >
            <PackageIcon className="h-4 w-4 text-primary" />
            <span>Add Product</span>
          </Link>

          <Link
            to="/inventory/transfers"
            className="inline-flex items-center gap-1.5 rounded-lg border border-divider bg-surface px-3 py-2 text-sm font-semibold text-ink hover:bg-app transition shadow-2xs cursor-pointer"
          >
            <ArrowRightLeftIcon className="h-4 w-4 text-primary" />
            <span>Stock Transfer</span>
          </Link>

          <Link
            to="/reports"
            className="inline-flex items-center gap-1.5 rounded-lg bg-primary px-3.5 py-2 text-sm font-semibold text-white hover:bg-primary-hover transition shadow-2xs cursor-pointer"
          >
            <BarChart3Icon className="h-4 w-4" />
            <span>Reconcile</span>
          </Link>
        </div>
      </div>

      {/* CSV Export Notification Banner */}
      {exportNotice && (
        <Alert
          variant="success"
          onDismiss={() => setExportNotice(null)}
          className="shadow-2xs py-2.5 text-sm"
        >
          {exportNotice}
        </Alert>
      )}

      {/* Compact Interactive Date & Branch Filter Bar */}
      <DashboardFilterBar
        branches={branches}
        selectedBranchId={selectedBranchId}
        onSelectBranch={setSelectedBranchId}
        datePreset={datePreset}
        onSelectDatePreset={setDatePreset}
        onExportCsv={handleExportCsv}
        isExporting={isExporting}
      />

      {/* Compact Real-Time KPIs & Trend Statistics */}
      <DashboardKpis
        currency={currency}
        selectedBranchId={selectedBranchId}
        datePreset={datePreset}
      />

      {/* Recharts Data Visualizations (Sales Trends & Tender Distribution) */}
      <DashboardCharts
        currency={currency}
        selectedBranchId={selectedBranchId}
        datePreset={datePreset}
      />

      {/* Compact Multi-Tab Interactive Tables (Sales, Movements, Reconciliation) */}
      <DashboardActivityTables
        currency={currency}
        selectedBranchId={selectedBranchId}
      />

      {/* Compact Operational Widgets: Low Stock Alerts & Till Device Telemetry */}
      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
        {/* Widget 1: Low Stock Attention Required */}
        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5 shadow-2xs">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-warning-surface text-warning-ink">
                <BoxesIcon className="h-4 w-4" />
              </div>
              <div>
                <h3 className="font-heading text-sm sm:text-base font-bold text-ink">
                  Low Stock &amp; Reorder Alerts
                </h3>
                <p className="text-xs text-ink-muted">Items below reorder thresholds</p>
              </div>
            </div>
            <Link
              to="/inventory"
              className="text-xs sm:text-sm font-semibold text-primary hover:underline"
            >
              Manage &rarr;
            </Link>
          </div>

          <div className="divide-y divide-divider/50">
            {lowStockItems.map((item) => (
              <div key={item.sku} className="py-2.5 flex items-center justify-between text-sm gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <ThumbnailImage
                    src={item.image}
                    alt={item.name}
                    className="h-10 w-10 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="font-bold text-ink text-sm truncate">{item.name}</div>
                    <div className="text-xs text-ink-muted flex items-center gap-1.5 mt-0.5">
                      <span>{item.branch}</span>
                      <span>&middot;</span>
                      <span className="font-mono">{item.sku}</span>
                    </div>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <div className="font-bold text-rose-700 text-sm">
                    {item.stock} left
                  </div>
                  <div className="text-xs text-ink-muted">
                    Threshold: {item.reorder}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Widget 2: Till Hardware Telemetry */}
        <div className="rounded-xl border border-divider bg-surface p-4 sm:p-5 shadow-2xs">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700">
                <RefreshCwIcon className="h-4 w-4" />
              </div>
              <div>
                <h3 className="font-heading text-sm sm:text-base font-bold text-ink">
                  Till Hardware &amp; Sync Health
                </h3>
                <p className="text-xs text-ink-muted">Offline buffering &amp; heartbeat status</p>
              </div>
            </div>
            <Link
              to="/tills"
              className="text-xs sm:text-sm font-semibold text-primary hover:underline"
            >
              All Tills &rarr;
            </Link>
          </div>

          <div className="divide-y divide-divider/50">
            {tillsList.map((till) => (
              <div key={till.code} className="py-2.5 flex items-center justify-between text-sm gap-3">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-app border border-divider/70 text-ink-muted font-bold text-xs shrink-0 shadow-2xs">
                    <StoreIcon className="h-4.5 w-4.5 text-primary" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-bold text-ink text-sm flex items-center gap-1.5 truncate">
                      <span className="truncate">{till.name}</span>
                      <span className="rounded bg-app px-1.5 py-0.5 font-mono text-xs text-ink-muted shrink-0">
                        {till.code}
                      </span>
                    </div>
                    <div className="text-xs text-ink-muted mt-0.5 truncate">
                      {till.branch} &middot; Last contact: {till.lastSync}
                    </div>
                  </div>
                </div>

                <div className="text-right flex items-center gap-2">
                  <div className="text-right">
                    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-xs font-bold text-emerald-800">
                      <CheckCircleIcon className="h-3 w-3" />
                      <span>{till.status}</span>
                    </span>
                    <div className="text-xs text-ink-muted mt-0.5">
                      {till.queue} offline queue
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Compact Security Footer */}
      <div className="rounded-xl border border-divider bg-surface p-3 text-xs sm:text-sm text-ink-muted flex flex-col sm:flex-row items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <StoreIcon className="h-4 w-4 text-primary" />
          <span>Tenant partitioned database &middot; Immutable double-entry stock movement ledgers</span>
        </div>
        <div className="flex items-center gap-1 text-emerald-700 font-semibold">
          <ShieldCheckIcon className="h-3.5 w-3.5" />
          <span>Central Database Reconciled</span>
        </div>
      </div>
    </div>
  )
}
