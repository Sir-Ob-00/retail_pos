import type { DemoProduct } from '../types'
import type { SaleRecord, CashierShift } from '../../sales/types'

export type DemoConnection = 'online' | 'offline' | 'reconnecting' | 'syncing' | 'error'
export type DemoSyncOutcome = 'success' | 'server_error' | 'review' | 'lost_ack'
export interface DemoTill {
  id: string
  code: string
  name: string
  branchId: string
  branchName: string
  receiptPrefix: string
  nextReceiptSequence: number
  nextEventSequence: number
  revoked: boolean
  networkOnline: boolean
  connection: DemoConnection
  nextOutcome: DemoSyncOutcome
  autoSync: boolean
  nextActionAt?: string
  retryAt?: string
  lastSyncAt?: string
  lastAttemptAt?: string
  lastError?: string
  catalogue: DemoProduct[]
  cachedStock: Record<string, number>
  permits: Record<string, { id: string; issuedAt: string; expiresAt: string }>
  businessConfig?: { currency: string; timezone: string }
  taxConfig?: { taxRatePercent: number; taxIncludedInPrice: boolean }
}
export interface DemoOutboxEvent {
  id: string
  tillCode: string
  branchId: string
  cashierId: string
  sequence: number
  createdAt: string
  type: 'shift.opened' | 'sale.completed' | 'shift.closed'
  payload: { sale?: SaleRecord; shift?: CashierShift }
  fingerprint: string
  status: 'queued' | 'sending' | 'retry' | 'accepted' | 'review'
  attempts: number
  lastAttemptAt?: string
  acknowledgedAt?: string
  reviewNote?: string
}
export interface DemoServerOutcome {
  fingerprint: string
  status: 'accepted' | 'review'
  committedAt: string
  reviewNote?: string
}
export interface DemoSyncState {
  tills: DemoTill[]
  outbox: DemoOutboxEvent[]
  serverOutcomes: Record<string, DemoServerOutcome>
  syncReviews: { eventId: string; saleId?: string; decision: 'accept' | 'investigate'; reason: string; actor: string; at: string }[]
}
