import type {
  ExpenseCategory,
  ExpenseRecord,
  ExpenseStatus,
} from '../../../app/context/workspaceDataDef'

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Rent',
  'Utilities & Internet',
  'Staff Salaries',
  'Delivery & Logistics',
  'Marketing',
  'Shop Maintenance',
  'Other',
]

export const EXPENSE_PAYMENT_METHODS: ExpenseRecord['paymentMethod'][] = [
  'Bank Transfer',
  'Mobile Money',
  'Cash',
  'Card',
]

export function expenseStatusPill(status: ExpenseStatus): string {
  if (status === 'Paid') return 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
  if (status === 'Unpaid') return 'bg-amber-50 text-amber-800 border border-amber-200/80'
  return 'bg-indigo-50 text-indigo-800 border border-indigo-200/80'
}

export function formatExpenseDate(raw: string): string {
  if (!raw) return '—'
  const parsed = Date.parse(`${raw}T00:00:00`)
  if (!Number.isFinite(parsed)) return raw
  return new Date(parsed).toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  })
}
