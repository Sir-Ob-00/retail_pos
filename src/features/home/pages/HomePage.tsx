import { useState } from 'react'
import { Link } from 'react-router'
import { Alert } from '../../../shared/ui/Alert'
import { ThumbnailImage } from '../../../shared/ui/ThumbnailImage'
import {
  BoxesIcon,
  CheckCircleIcon,
  RefreshCwIcon,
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
      name: 'Dell OptiPlex 7010 PC',
      sku: 'SKU-PC-OPT7010',
      branch: 'Osu Flagship',
      stock: 3,
      reorder: 8,
      image: 'https://images.unsplash.com/photo-1587831990711-23ca6441447b?w=160&auto=format&fit=crop&q=80',
    },
    {
      name: 'MacBook Pro 14" M3',
      sku: 'SKU-LPT-MBP14',
      branch: 'East Legon',
      stock: 2,
      reorder: 6,
      image: 'https://images.unsplash.com/photo-1517336714731-489689fd1ca8?w=160&auto=format&fit=crop&q=80',
    },
    {
      name: 'RTX 4070 Gaming PC',
      sku: 'SKU-PC-RTX4070',
      branch: 'Osu Flagship',
      stock: 2,
      reorder: 5,
      image: 'https://images.unsplash.com/photo-1593640408182-31c70c8268f5?w=160&auto=format&fit=crop&q=80',
    },
    {
      name: 'Dell 27" 4K Monitor',
      sku: 'SKU-MON-U2723',
      branch: 'East Legon',
      stock: 4,
      reorder: 10,
      image: 'https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?w=160&auto=format&fit=crop&q=80',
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

      {/* Compact Operational Tables: Low Stock & Tills */}
      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-2">
        {/* Table Widget 1: Low Stock Alerts */}
        <div className="rounded-xl border border-amber-200/80 bg-surface shadow-2xs overflow-hidden min-w-0">
          <div className="flex items-center justify-between gap-2 px-4 py-3 bg-amber-50/75 border-b border-amber-200/60">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-7.5 w-7.5 shrink-0 items-center justify-center rounded-lg bg-amber-100/90 text-amber-800">
                <BoxesIcon className="h-4 w-4" />
              </div>
              <h3 className="font-heading text-sm sm:text-base font-bold text-ink truncate">
                Low Stock
              </h3>
            </div>
            <Link
              to="/inventory"
              className="text-xs font-semibold text-amber-800 hover:underline shrink-0 whitespace-nowrap"
            >
              Manage &rarr;
            </Link>
          </div>

          <div className="divide-y divide-amber-100/80">
            {lowStockItems.map((item) => (
              <div
                key={item.sku}
                className="px-4 py-2.5 flex items-center justify-between text-sm gap-3 even:bg-amber-50/30 hover:bg-amber-50/60 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <ThumbnailImage
                    src={item.image}
                    alt={item.name}
                    className="h-9 w-9 shrink-0"
                  />
                  <div className="min-w-0">
                    <div className="font-semibold text-ink text-sm truncate">{item.name}</div>
                    <div className="text-xs text-ink-muted truncate">{item.branch}</div>
                  </div>
                </div>

                <span className="inline-flex items-center rounded-full bg-rose-100/90 px-2.5 py-0.5 text-xs font-bold text-rose-800 whitespace-nowrap tabular-nums shrink-0">
                  {item.stock} left
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Table Widget 2: Till Sync */}
        <div className="rounded-xl border border-emerald-200/80 bg-surface shadow-2xs overflow-hidden min-w-0">
          <div className="flex items-center justify-between gap-2 px-4 py-3 bg-emerald-50/75 border-b border-emerald-200/60">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="flex h-7.5 w-7.5 shrink-0 items-center justify-center rounded-lg bg-emerald-100/90 text-emerald-800">
                <RefreshCwIcon className="h-4 w-4" />
              </div>
              <h3 className="font-heading text-sm sm:text-base font-bold text-ink truncate">
                Tills &amp; Sync
              </h3>
            </div>
            <Link
              to="/tills"
              className="text-xs font-semibold text-emerald-800 hover:underline shrink-0 whitespace-nowrap"
            >
              All Tills &rarr;
            </Link>
          </div>

          <div className="divide-y divide-emerald-100/80">
            {tillsList.map((till) => (
              <div
                key={till.code}
                className="px-4 py-2.5 flex items-center justify-between text-sm gap-3 even:bg-emerald-50/30 hover:bg-emerald-50/60 transition-colors"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-emerald-50 border border-emerald-200/70 text-emerald-700 shrink-0">
                    <StoreIcon className="h-4 w-4" />
                  </div>
                  <div className="min-w-0">
                    <div className="font-semibold text-ink text-sm truncate">{till.name}</div>
                    <div className="text-xs text-ink-muted truncate">
                      {till.branch} &middot; {till.lastSync}
                    </div>
                  </div>
                </div>

                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100/90 px-2.5 py-0.5 text-xs font-bold text-emerald-800 whitespace-nowrap shrink-0">
                  <CheckCircleIcon className="h-3 w-3 shrink-0" />
                  <span>{till.status}</span>
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
