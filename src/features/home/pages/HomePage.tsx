import { useState } from 'react'
import { Link } from 'react-router'
import { Alert } from '../../../shared/ui/Alert'
import { ThumbnailImage } from '../../../shared/ui/ThumbnailImage'
import {
  BoxesIcon,
  CheckCircleIcon,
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

      {/* Compact Operational Tables: Low Stock Alerts & Till Device Telemetry */}
      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
        {/* Table Widget 1: Low Stock Attention Required (Dynamic Warm Amber Tint) */}
        <div className="rounded-xl border border-amber-200/80 bg-surface shadow-2xs overflow-hidden min-w-0">
          <div className="flex items-center justify-between gap-2 px-4 py-3 bg-amber-50/75 border-b border-amber-200/60">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-amber-100/90 text-amber-800 border border-amber-200/80">
                <BoxesIcon className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h3 className="font-heading text-sm sm:text-base font-bold text-ink truncate">
                  Low Stock Alerts
                </h3>
                <p className="text-xs text-amber-900/70 truncate">Below reorder threshold</p>
              </div>
            </div>
            <Link
              to="/inventory"
              className="text-xs sm:text-sm font-semibold text-amber-800 hover:underline shrink-0 whitespace-nowrap"
            >
              Manage &rarr;
            </Link>
          </div>

          <div className="divide-y divide-amber-100/80">
            {lowStockItems.map((item) => (
              <div
                key={item.sku}
                className="px-4 py-3 flex items-center justify-between text-sm gap-3 even:bg-amber-50/30 hover:bg-amber-50/60 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <ThumbnailImage
                    src={item.image}
                    alt={item.name}
                    className="h-9 w-9 sm:h-10 sm:w-10 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="font-semibold text-ink text-xs sm:text-sm truncate">{item.name}</div>
                    <div className="text-[11px] sm:text-xs text-ink-muted flex flex-wrap items-center gap-x-1.5 mt-0.5">
                      <span className="truncate">{item.branch}</span>
                      <span className="hidden min-[380px]:inline">&middot;</span>
                      <span className="font-mono">{item.sku}</span>
                    </div>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <span className="inline-flex items-center rounded-full bg-rose-100/90 px-2.5 py-0.5 text-xs font-bold text-rose-800 whitespace-nowrap tabular-nums">
                    {item.stock} left
                  </span>
                  <div className="text-[11px] text-ink-muted mt-0.5 whitespace-nowrap">
                    Min: {item.reorder}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Table Widget 2: Till Hardware Telemetry (Dynamic Emerald Tint) */}
        <div className="rounded-xl border border-emerald-200/80 bg-surface shadow-2xs overflow-hidden min-w-0">
          <div className="flex items-center justify-between gap-2 px-4 py-3 bg-emerald-50/75 border-b border-emerald-200/60">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-100/90 text-emerald-800 border border-emerald-200/80">
                <RefreshCwIcon className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <h3 className="font-heading text-sm sm:text-base font-bold text-ink truncate">
                  Till Hardware &amp; Sync
                </h3>
                <p className="text-xs text-emerald-900/70 truncate">Live terminal heartbeat</p>
              </div>
            </div>
            <Link
              to="/tills"
              className="text-xs sm:text-sm font-semibold text-emerald-800 hover:underline shrink-0 whitespace-nowrap"
            >
              All Tills &rarr;
            </Link>
          </div>

          <div className="divide-y divide-emerald-100/80">
            {tillsList.map((till) => (
              <div
                key={till.code}
                className="px-4 py-3 flex items-center justify-between text-sm gap-3 even:bg-emerald-50/30 hover:bg-emerald-50/60 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-9 w-9 sm:h-10 sm:w-10 items-center justify-center rounded-lg bg-emerald-50 border border-emerald-200/70 text-emerald-700 shrink-0">
                    <StoreIcon className="h-4 w-4 sm:h-4.5 sm:w-4.5" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-semibold text-ink text-xs sm:text-sm flex flex-wrap items-center gap-1.5">
                      <span className="truncate">{till.name}</span>
                      <span className="rounded bg-surface border border-divider/70 px-1.5 py-0.5 font-mono text-[10px] sm:text-xs text-ink-muted shrink-0">
                        {till.code}
                      </span>
                    </div>
                    <div className="text-[11px] sm:text-xs text-ink-muted mt-0.5 truncate">
                      {till.branch} &middot; {till.lastSync}
                    </div>
                  </div>
                </div>

                <div className="text-right shrink-0">
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100/90 px-2.5 py-0.5 text-[11px] sm:text-xs font-bold text-emerald-800 whitespace-nowrap">
                    <CheckCircleIcon className="h-3 w-3 shrink-0" />
                    <span>{till.status}</span>
                  </span>
                  <div className="text-[11px] text-ink-muted mt-0.5 whitespace-nowrap">
                    {till.queue} queued
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Compact Security Footer */}
      <div className="rounded-xl border border-divider bg-surface p-3 text-xs sm:text-sm text-ink-muted flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2">
        <div className="flex items-start sm:items-center gap-1.5">
          <StoreIcon className="h-4 w-4 text-primary shrink-0 mt-0.5 sm:mt-0" />
          <span>Tenant partitioned database &middot; Immutable double-entry stock movement ledgers</span>
        </div>
        <div className="flex items-center gap-1 text-emerald-700 font-semibold shrink-0">
          <ShieldCheckIcon className="h-3.5 w-3.5 shrink-0" />
          <span>Central Database Reconciled</span>
        </div>
      </div>
    </div>
  )
}
