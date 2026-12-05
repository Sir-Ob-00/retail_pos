import { useState } from 'react'
import { Link } from 'react-router'
import type { BranchAssignment } from '../../auth/types'
import {
  CalendarIcon,
  DownloadIcon,
  ShoppingCartIcon,
  StoreIcon,
} from '../../../shared/ui/icons'

export type DatePreset = 'today' | 'yesterday' | '7days' | 'mtd' | '30days' | 'custom'

export interface DashboardFilterBarProps {
  branches: BranchAssignment[]
  selectedBranchId: string
  onSelectBranch: (branchId: string) => void
  datePreset: DatePreset
  onSelectDatePreset: (preset: DatePreset) => void
  customStartDate?: string
  customEndDate?: string
  onCustomDateChange?: (start: string, end: string) => void
  onExportCsv: () => void
  isExporting?: boolean
}

const DATE_PRESETS: { value: DatePreset; label: string }[] = [
  { value: 'today', label: 'Today' },
  { value: 'yesterday', label: 'Yesterday' },
  { value: '7days', label: '7 Days' },
  { value: 'mtd', label: 'This Month' },
  { value: '30days', label: '30 Days' },
  { value: 'custom', label: 'Custom' },
]

export function DashboardFilterBar({
  branches,
  selectedBranchId,
  onSelectBranch,
  datePreset,
  onSelectDatePreset,
  customStartDate,
  customEndDate,
  onCustomDateChange,
  onExportCsv,
  isExporting = false,
}: DashboardFilterBarProps) {
  const [showCustomRange, setShowCustomRange] = useState(datePreset === 'custom')
  const [startDate, setStartDate] = useState(customStartDate || new Date().toISOString().slice(0, 10))
  const [endDate, setEndDate] = useState(customEndDate || new Date().toISOString().slice(0, 10))

  const handleDatePresetChange = (preset: DatePreset) => {
    onSelectDatePreset(preset)
    setShowCustomRange(preset === 'custom')
  }

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (onCustomDateChange) {
      onCustomDateChange(startDate, endDate)
    }
  }

  const isFiltered = selectedBranchId !== 'all' || datePreset !== 'today'

  const handleResetFilters = () => {
    onSelectBranch('all')
    onSelectDatePreset('today')
    setShowCustomRange(false)
  }

  return (
    <div className="space-y-2.5">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        {/* Left: Branch & Period Controls */}
        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <div className="relative flex items-center flex-1 sm:flex-none sm:w-48 min-w-[140px]">
            <StoreIcon className="pointer-events-none absolute left-3 h-4 w-4 text-ink-muted shrink-0" />
            <select
              aria-label="Filter dashboard by shop"
              value={selectedBranchId}
              onChange={(e) => onSelectBranch(e.target.value)}
              className="h-9 w-full appearance-none rounded-lg border border-divider bg-surface pl-9 pr-7 text-xs sm:text-sm font-medium text-ink transition hover:border-ink-muted/40 focus:border-primary focus:outline-none cursor-pointer truncate"
            >
              <option value="all">All Shops</option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name}
                </option>
              ))}
            </select>
            <svg
              className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-ink-muted"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          </div>

          <div className="relative flex items-center flex-1 sm:flex-none sm:w-38 min-w-[120px]">
            <CalendarIcon className="pointer-events-none absolute left-3 h-4 w-4 text-ink-muted shrink-0" />
            <select
              aria-label="Filter dashboard by date range"
              value={datePreset}
              onChange={(e) => handleDatePresetChange(e.target.value as DatePreset)}
              className="h-9 w-full appearance-none rounded-lg border border-divider bg-surface pl-9 pr-7 text-xs sm:text-sm font-medium text-ink transition hover:border-ink-muted/40 focus:border-primary focus:outline-none cursor-pointer truncate"
            >
              {DATE_PRESETS.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
            <svg
              className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-ink-muted"
              fill="none"
              stroke="currentColor"
              viewBox="0 0 24 24"
            >
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
            </svg>
          </div>

          {isFiltered && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="h-9 rounded-lg px-2.5 text-xs font-semibold text-primary hover:bg-selected/40 transition cursor-pointer"
            >
              Clear
            </button>
          )}
        </div>

        {/* Right: Export & POS Action */}
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onExportCsv}
            disabled={isExporting}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 h-9 rounded-lg border border-divider bg-surface px-3.5 text-xs sm:text-sm font-medium text-ink hover:bg-app transition disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            <DownloadIcon className="h-3.5 w-3.5 text-ink-muted shrink-0" />
            <span>Export CSV</span>
          </button>

          <Link
            to="/pos"
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 h-9 rounded-lg bg-primary px-3.5 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover transition whitespace-nowrap"
          >
            <ShoppingCartIcon className="h-3.5 w-3.5 shrink-0" />
            <span>New Sale</span>
          </Link>
        </div>
      </div>

      {showCustomRange && (
        <form
          onSubmit={handleCustomSubmit}
          className="flex flex-wrap items-center gap-2 rounded-lg border border-divider bg-surface p-2.5"
        >
          <input
            aria-label="Start date"
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="h-8.5 rounded-md border border-divider bg-surface px-2.5 text-xs font-medium text-ink focus:border-primary focus:outline-none"
          />
          <span className="text-xs text-ink-muted">to</span>
          <input
            aria-label="End date"
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="h-8.5 rounded-md border border-divider bg-surface px-2.5 text-xs font-medium text-ink focus:border-primary focus:outline-none"
          />
          <button
            type="submit"
            className="h-8.5 rounded-md bg-primary px-3.5 text-xs font-semibold text-on-primary hover:bg-primary-hover transition cursor-pointer"
          >
            Apply
          </button>
        </form>
      )}
    </div>
  )
}

export default DashboardFilterBar
