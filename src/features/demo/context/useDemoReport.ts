import { useAuth } from '../../auth/context/useAuth'
import { dateRange, reportData, type Period } from '../lib/reporting'
import { useDemo } from './useDemo'

export function useDemoReport(branchId = 'all', period: Period = 'today', customStartDate?: string, customEndDate?: string) {
  const { session } = useAuth()
  const { state } = useDemo()
  const timezone = session?.activeBusiness.timezone || 'Africa/Accra'
  const range = dateRange(period, timezone, customStartDate && customEndDate ? { start: customStartDate, end: customEndDate } : undefined)
  return { ...reportData(state, range, branchId, timezone), state, range, timezone }
}
