import { useState } from 'react'
import type { BranchAssignment } from '../../auth/types'
import {
  CalendarIcon,
  DownloadIcon,
  FilterIcon,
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
  const [startDate, setStartDate] = useState(customStartDate || '2026-11-24')
  const [endDate, setEndDate] = useState(customEndDate || '2026-11-30')

  const datePresetLabels: Record<DatePreset, string> = {
    today: 'Today (30 Nov)',
    yesterday: 'Yesterday (29 Nov)',
    '7days': 'Last 7 Days',
    mtd: 'This Month (Nov)',
    '30days': 'Last 30 Days',
    custom: 'Custom Range...',
  }

  const handleDatePresetChange = (preset: DatePreset) => {
    onSelectDatePreset(preset)
    if (preset === 'custom') {
      setShowCustomRange(true)
    } else {
      setShowCustomRange(false)
    }
  }

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (onCustomDateChange) {
      onCustomDateChange(startDate, endDate)
    }
  }

  const selectedBranchName =
    selectedBranchId === 'all'
      ? 'All Branches (Consolidated)'
      : branches.find((b) => b.id === selectedBranchId)?.name || 'Selected Branch'

  const isFiltered = selectedBranchId !== 'all' || datePreset !== 'today'

  const handleResetFilters = () => {
    onSelectBranch('all')
    onSelectDatePreset('today')
    setShowCustomRange(false)
  }

  return (
    <div className="rounded-xl border border-divider bg-surface p-2.5 sm:p-3 shadow-2xs space-y-2.5">
      {/* Primary Filter Controls Row */}
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
        {/* Left: Branch Filter & Date Range Filter */}
        <div className="flex flex-wrap items-center gap-2 flex-1">
          {/* Branch Filter Dropdown */}
          <div className="relative flex items-center min-w-[210px]">
            <StoreIcon className="pointer-events-none absolute left-3 h-4 w-4 text-primary" />
            <select
              aria-label="Filter reports by branch"
              value={selectedBranchId}
              onChange={(e) => onSelectBranch(e.target.value)}
              className="h-9 w-full appearance-none rounded-lg border border-divider/90 bg-app/40 pl-9 pr-8 text-sm font-semibold text-ink transition hover:border-primary/50 focus:border-primary focus:bg-surface focus:outline-none focus:ring-2 focus:ring-primary/20 cursor-pointer"
            >
              <option value="all">
                All Branches (Consolidated &middot; {branches.length} shops)
              </option>
              {branches.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.name} ({b.code}) {b.isHeadquarters ? '— HQ' : ''}
                </option>
              ))}
            </select>
            <div className="pointer-events-none absolute right-3 flex items-center text-ink-muted">
              <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </div>
          </div>

          {/* Date Preset Selector */}
          <div className="relative flex items-center min-w-[170px]">
            <CalendarIcon className="pointer-events-none absolute left-3 h-4 w-4 text-primary" />
            <select
              aria-label="Filter reports by date range"
              value={datePreset}
              onChange={(e) => handleDatePresetChange(e.target.value as DatePreset)}
              className="h-9 w-full appearance-none rounded-lg border border-divider/90 bg-app/40 pl-9 pr-8 text-sm font-semibold text-ink transition hover:border-primary/50 focus:border-primary focus:bg-surface focus:outline-none focus:ring-2 focus:ring-primary/20 cursor-pointer"
            >
              {Object.entries(datePresetLabels).map(([key, label]) => (
                <option key={key} value={key}>
                  {label}
                </option>
              ))}
            </select>
            <div className="pointer-events-none absolute right-3 flex items-center text-ink-muted">
              <svg className="h-3.5 w-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
              </svg>
            </div>
          </div>

          {/* Reset Filters Pill */}
          {isFiltered && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="inline-flex items-center gap-1.5 rounded-lg border border-divider px-2.5 py-1.5 text-xs font-semibold text-ink-muted hover:border-danger-ink/40 hover:bg-danger-surface hover:text-danger-ink transition cursor-pointer"
            >
              <FilterIcon className="h-3 w-3" />
              <span>Reset</span>
            </button>
          )}
        </div>

        {/* Right: Export CSV Button (R09 requirement from spec) */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onExportCsv}
            disabled={isExporting}
            className="inline-flex items-center gap-1.5 rounded-lg border border-divider bg-surface px-3.5 py-2 text-sm font-semibold text-ink hover:bg-app hover:border-primary/40 focus:outline-none focus:ring-2 focus:ring-primary/20 transition shadow-2xs disabled:opacity-50 cursor-pointer"
          >
            {isExporting ? (
              <svg className="h-4 w-4 animate-spin text-primary" fill="none" viewBox="0 0 24 24">
                <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
              </svg>
            ) : (
              <DownloadIcon className="h-4 w-4 text-primary" />
            )}
            <span>Export CSV</span>
          </button>
        </div>
      </div>

      {/* Expandable Custom Date Range Picker */}
      {showCustomRange && (
        <form
          onSubmit={handleCustomSubmit}
          className="flex flex-wrap items-center gap-2.5 border-t border-divider/60 pt-2.5 animate-in fade-in-50 duration-150 text-sm"
        >
          <span className="text-xs font-bold text-ink">Custom Range:</span>

          <div className="flex items-center gap-1.5">
            <label htmlFor="start-date-input" className="text-ink-muted text-xs font-medium">From:</label>
            <input
              id="start-date-input"
              type="date"
              value={startDate}
              onChange={(e) => setStartDate(e.target.value)}
              className="h-8 rounded-md border border-divider bg-surface px-2.5 text-xs font-medium text-ink focus:border-primary focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-1.5">
            <label htmlFor="end-date-input" className="text-ink-muted text-xs font-medium">To:</label>
            <input
              id="end-date-input"
              type="date"
              value={endDate}
              onChange={(e) => setEndDate(e.target.value)}
              className="h-8 rounded-md border border-divider bg-surface px-2.5 text-xs font-medium text-ink focus:border-primary focus:outline-none"
            />
          </div>

          <button
            type="submit"
            className="rounded-md bg-primary px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary-hover transition cursor-pointer"
          >
            Apply
          </button>
        </form>
      )}

      {/* Applied Scope Status Pill */}
      <div className="flex items-center justify-between text-xs text-ink-muted border-t border-divider/40 pt-2.5">
        <div className="flex items-center gap-1.5 truncate">
          <span>Scope:</span>
          <strong className="text-ink truncate max-w-[240px]">{selectedBranchName}</strong>
          <span>&middot;</span>
          <span>Period: <strong className="text-ink">{datePresetLabels[datePreset]}</strong></span>
        </div>
        <span className="hidden sm:inline shrink-0 font-medium">Africa/Accra (GMT+0)</span>
      </div>
    </div>
  )
}

export default DashboardFilterBar
