import { useState } from 'react'
import type { BranchAssignment } from '../../auth/types'
import {
  CalendarIcon,
  DownloadIcon,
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

  const datePresetLabels: Record<DatePreset, string> = {
    today: 'Today',
    yesterday: 'Yesterday',
    '7days': 'Last 7 Days',
    mtd: 'This Month',
    '30days': 'Last 30 Days',
    custom: 'Custom Range',
  }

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
    <div className="space-y-2">
      {/* Simple Single-Row Filter Toolbar */}
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        {/* Left: Branch & Period Selects */}
        <div className="grid grid-cols-2 sm:flex items-center gap-2 min-w-0">
          {/* Branch Select */}
          <div className="relative flex items-center min-w-0 sm:w-48">
            <StoreIcon className="pointer-events-none absolute left-3 h-4 w-4 text-ink-muted shrink-0" />
            <select
              aria-label="Filter reports by branch"
              value={selectedBranchId}
              onChange={(e) => onSelectBranch(e.target.value)}
              className="h-9.5 sm:h-9 w-full appearance-none rounded-lg border border-divider/90 bg-surface pl-9 pr-7 text-xs sm:text-sm font-medium text-ink shadow-2xs transition hover:border-primary/40 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15 cursor-pointer truncate"
            >
              <option value="all">All Branches</option>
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

          {/* Date Preset Select */}
          <div className="relative flex items-center min-w-0 sm:w-40">
            <CalendarIcon className="pointer-events-none absolute left-3 h-4 w-4 text-ink-muted shrink-0" />
            <select
              aria-label="Filter reports by date range"
              value={datePreset}
              onChange={(e) => handleDatePresetChange(e.target.value as DatePreset)}
              className="h-9.5 sm:h-9 w-full appearance-none rounded-lg border border-divider/90 bg-surface pl-9 pr-7 text-xs sm:text-sm font-medium text-ink shadow-2xs transition hover:border-primary/40 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15 cursor-pointer truncate"
            >
              {Object.entries(datePresetLabels).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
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

          {/* Subtle Reset Link */}
          {isFiltered && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="hidden sm:inline-flex items-center px-2 py-1 text-xs font-medium text-ink-muted hover:text-primary transition cursor-pointer shrink-0"
            >
              Reset
            </button>
          )}
        </div>

        {/* Right: Export CSV (and mobile reset) */}
        <div className="flex items-center justify-end gap-2 shrink-0">
          {isFiltered && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="sm:hidden px-2.5 py-1.5 text-xs font-medium text-ink-muted hover:text-primary transition cursor-pointer"
            >
              Reset
            </button>
          )}

          <button
            type="button"
            onClick={onExportCsv}
            disabled={isExporting}
            className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 h-9.5 sm:h-9 rounded-lg border border-divider/90 bg-surface px-3.5 text-xs sm:text-sm font-medium text-ink shadow-2xs hover:border-primary/40 hover:bg-surface/80 focus:outline-none focus:ring-2 focus:ring-primary/15 transition disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            {isExporting ? (
              <svg className="h-4 w-4 animate-spin text-primary shrink-0" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
            ) : (
              <DownloadIcon className="h-4 w-4 text-ink-muted shrink-0" />
            )}
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Minimal Expandable Custom Date Range */}
      {showCustomRange && (
        <form
          onSubmit={handleCustomSubmit}
          className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 rounded-lg border border-divider/80 bg-surface p-2.5 shadow-2xs"
        >
          <input
            aria-label="Start date"
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="h-8.5 rounded-md border border-divider bg-app/30 px-2.5 text-xs font-medium text-ink focus:border-primary focus:bg-surface focus:outline-none"
          />

          <input
            aria-label="End date"
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="h-8.5 rounded-md border border-divider bg-app/30 px-2.5 text-xs font-medium text-ink focus:border-primary focus:bg-surface focus:outline-none"
          />

          <button
            type="submit"
            className="col-span-2 sm:col-span-1 h-8.5 rounded-md bg-primary px-3.5 text-xs font-semibold text-white hover:bg-primary-hover transition cursor-pointer"
          >
            Apply
          </button>
        </form>
      )}
    </div>
  )
}

export default DashboardFilterBar
