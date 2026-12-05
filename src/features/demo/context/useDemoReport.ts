import { useMemo } from 'react'
import { useAuth } from '../../auth/context/useAuth'
import { dateRange, previousDateRange, reportData, type Period } from '../lib/reporting'
import { useDemo } from './useDemo'

export function useDemoReport(
  branchId = 'all',
  period: Period = 'today',
  customStartDate?: string,
  customEndDate?: string,
  selectedCurrency?: string,
) {
  const { session } = useAuth()
  const { state } = useDemo()
  const timezone = session?.activeBusiness.timezone || 'Africa/Accra'
  const currency = selectedCurrency || session?.activeBusiness.currency || 'GHS'

  return useMemo(() => {
    const range = dateRange(
      period,
      timezone,
      customStartDate && customEndDate ? { start: customStartDate, end: customEndDate } : undefined,
    )
    const prevRange = previousDateRange(range)
    const current = reportData(state, range, branchId, timezone, currency)
    const previous = reportData(state, prevRange, branchId, timezone, currency)
    return {
      ...current,
      previous,
      previousRange: prevRange,
      state,
      range,
      timezone,
      currency,
    }
  }, [state, branchId, period, customStartDate, customEndDate, timezone, currency])
}

export type DemoReportResult = ReturnType<typeof useDemoReport>
