import {
  type ExpenseCategory as ApiExpenseCategory,
  type ExpensePaymentMethod as ApiExpensePaymentMethod,
  type ExpenseStatus as ApiExpenseStatus,
  type LiveExpense,
} from '../api/expensesApi'
import { fromMinor } from '../../../shared/lib/money'

/** Display labels used across the expense screens. */
export type ExpenseCategory =
  | 'Rent'
  | 'Utilities & Internet'
  | 'Staff Salaries'
  | 'Delivery & Logistics'
  | 'Marketing'
  | 'Shop Maintenance'
  | 'Other'

export type ExpenseStatus = 'Paid' | 'Unpaid' | 'Recurring'
export type ExpensePaymentMethodLabel = 'Cash' | 'Mobile Money' | 'Card' | 'Bank Transfer' | 'Cheque'

/** An API expense shaped for display (major-unit amounts, label enums). */
export interface ExpenseRecord {
  id: string
  title: string
  category: ExpenseCategory
  branchId: string
  branchName: string
  vendor: string
  amount: number
  date: string
  paymentMethod: ExpensePaymentMethodLabel | ''
  status: ExpenseStatus
  reference?: string
  notes?: string
  createdBy: string
  paidBy?: string
  paidAt?: string | null
  version: number
}

const CATEGORY_LABEL: Record<ApiExpenseCategory, ExpenseCategory> = {
  rent: 'Rent',
  utilities_internet: 'Utilities & Internet',
  staff_salaries: 'Staff Salaries',
  delivery_logistics: 'Delivery & Logistics',
  marketing: 'Marketing',
  shop_maintenance: 'Shop Maintenance',
  other: 'Other',
}

const STATUS_LABEL: Record<ApiExpenseStatus, ExpenseStatus> = {
  paid: 'Paid',
  unpaid: 'Unpaid',
  recurring: 'Recurring',
}

const METHOD_LABEL: Record<ApiExpensePaymentMethod, ExpensePaymentMethodLabel> = {
  cash: 'Cash',
  mobile_money: 'Mobile Money',
  card: 'Card',
  bank_transfer: 'Bank Transfer',
  cheque: 'Cheque',
}

function invert<K extends string, V extends string>(map: Record<K, V>): Record<V, K> {
  return Object.fromEntries(Object.entries(map).map(([k, v]) => [v, k])) as Record<V, K>
}

export const CATEGORY_KEY = invert(CATEGORY_LABEL)
export const STATUS_KEY = invert(STATUS_LABEL)
export const METHOD_KEY = invert(METHOD_LABEL)

export const EXPENSE_CATEGORIES: ExpenseCategory[] = Object.values(CATEGORY_LABEL)
export const EXPENSE_PAYMENT_METHODS: ExpensePaymentMethodLabel[] = Object.values(METHOD_LABEL)

export function toExpenseRecord(e: LiveExpense): ExpenseRecord {
  return {
    id: e.id,
    title: e.title,
    category: CATEGORY_LABEL[e.category] ?? 'Other',
    branchId: e.branch?.id || '',
    branchName: e.branch?.name || '—',
    vendor: e.vendor || '',
    amount: fromMinor(e.amountMinor),
    date: e.date,
    paymentMethod: e.paymentMethod ? METHOD_LABEL[e.paymentMethod] : '',
    status: STATUS_LABEL[e.status] ?? 'Unpaid',
    reference: e.reference || undefined,
    notes: e.notes || undefined,
    createdBy: e.createdBy?.name || '—',
    paidBy: e.paidBy?.name,
    paidAt: e.paidAt,
    version: e.version,
  }
}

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
