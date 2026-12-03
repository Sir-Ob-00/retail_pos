import type { AuditEntry, ExceptionItem, ExceptionStatus } from '../../../app/context/workspaceDataDef'
import type { BusinessMembership } from '../../auth/types'
import type { DemoState } from '../../demo/types'
import { requireCapability } from '../../auth/lib/permissions'

const legacyBranches: Record<string, string> = { 'Osu Flagship Store': 'br_osu', 'Airport City Mall': 'br_east_legon' }
export function reviewBranchId(item: { branchId?: string; branchName: string }, business?: BusinessMembership) {
  return item.branchId || business?.branches.find((b) => b.name === item.branchName)?.id || legacyBranches[item.branchName]
}
export function canReadAudit(item: { branchId?: string; branchName: string; category?: string }, business?: BusinessMembership) {
  if (!business) return false
  if (business.role === 'platform_operator') return true
  if (item.category === 'Platform') return false
  if (business.role === 'business_owner') return true
  return business.role === 'branch_manager' && business.branches.some((b) => b.id === reviewBranchId(item, business))
}

export function liveExceptions(state: DemoState): ExceptionItem[] {
  const cases: ExceptionItem[] = []
  for (const balance of state.balances) {
    const incident = state.movements.find((m) => m.branchId === balance.branchId && m.sku === balance.sku && m.balanceAfter < 0)
    if (balance.onHand >= 0 && !incident) continue
    cases.push({ id: `NEG-${balance.id}-${incident?.ref || 'initial'}`, type: 'Negative Stock', severity: 'High', status: 'Open', branchId: balance.branchId, branchName: balance.branchName, referenceId: balance.sku, relatedId: balance.id, summary: `Investigate negative stock: ${balance.productName}`, details: `Current balance: ${balance.onHand}. Recount and post a reviewed correction before resolving.`, createdAt: incident?.time && Number.isFinite(Date.parse(incident.time)) ? incident.time : '', reportedBy: 'Inventory monitor', actionPath: `/inventory/counts?branchId=${encodeURIComponent(balance.branchId)}` })
  }
  for (const event of state.outbox) {
    if (!['review', 'retry'].includes(event.status) && event.attempts < 2 && !state.syncReviews.some((r) => r.eventId === event.id)) continue
    const till = state.tills.find((t) => t.code === event.tillCode)
    cases.push({ id: `SYNC-${event.id}`, type: 'Sync Failure', severity: 'High', status: 'Open', branchId: event.branchId, branchName: till?.branchName || event.branchId, referenceId: event.payload.sale?.id || event.id, relatedId: event.id, summary: `Sync investigation: ${event.payload.sale?.id || event.tillCode}`, details: event.reviewNote || till?.lastError || 'Review the upload result and retry or accept the recorded transaction.', createdAt: event.createdAt, reportedBy: 'Sync monitor', actionPath: `/sync?till=${encodeURIComponent(event.tillCode)}&review=${encodeURIComponent(event.payload.sale?.id || '')}` })
  }
  for (const request of state.approvals) {
    if (request.payload.kind !== 'stock_adjustment') continue
    const payload = request.payload
    const balance = state.balances.find((b) => b.id === payload.balanceId)
    cases.push({ id: `ADJ-${request.id}`, type: 'Manual Adjustment', severity: 'Medium', status: 'Open', branchId: request.branchId, branchName: balance?.branchName || request.branchId, referenceId: request.id, relatedId: request.id, summary: request.summary, details: `${request.reason} · Approval status: ${request.status}`, createdAt: request.requestedAt, reportedBy: request.requestedBy, actionPath: '/approvals' })
  }
  return cases
}

export function demoAuditEntries(state: DemoState): AuditEntry[] {
  const events: AuditEntry[] = []
  for (const request of state.approvals) {
    const branchName = state.balances.find((b) => b.branchId === request.branchId)?.branchName || request.branchId
    events.push({ id: `REQUEST-${request.id}`, timestamp: request.requestedAt, category: 'Exceptions', action: 'Approval Requested', summary: request.summary, actor: request.requestedBy, role: 'Requesting staff', branchId: request.branchId, branchName, entityRef: request.id, details: request.reason })
    if (request.reviewedAt) events.push({ id: `REVIEW-${request.id}`, timestamp: request.reviewedAt, category: 'Exceptions', action: request.status === 'Rejected' ? 'Approval Rejected' : 'Approval Granted', summary: request.summary, actor: request.reviewedBy || 'Reviewer', role: 'Reviewer', branchId: request.branchId, branchName, entityRef: request.id, details: request.reviewNote })
  }
  state.syncReviews.forEach((review, index) => {
    const event = state.outbox.find((e) => e.id === review.eventId)
    if (!event) return
    events.push({ id: `SYNC-REVIEW-${review.eventId}-${index}`, timestamp: review.at, category: 'Exceptions', action: review.decision === 'accept' ? 'Sync Sale Accepted' : 'Sync Investigation Recorded', summary: review.saleId || event.id, actor: review.actor, role: 'Sync reviewer', branchId: event.branchId, branchName: state.tills.find((t) => t.code === event.tillCode)?.branchName || event.branchId, entityRef: review.saleId || event.id, details: review.reason })
  })
  for (const document of state.documents) document.history.forEach((entry, index) => events.push({ id: `STOCK-${document.id}-${index}`, timestamp: entry.at, category: 'Stock', action: entry.action, summary: `${document.kind === 'count' ? 'Stock count' : 'Opening stock'} ${document.id}`, actor: entry.actor, role: 'Stock staff', branchId: document.branchId, branchName: document.branchName, entityRef: document.id, details: document.note }))
  return events
}

export function decideException(target: ExceptionItem | undefined, decision: ExceptionStatus, note: string, outcome: string | undefined, state: DemoState, business: BusinessMembership | undefined, actor: string, at: string): ExceptionItem {
  requireCapability(business?.role, 'approvals.review')
  if (!target || !canReadAudit(target, business)) throw new Error('This exception is outside your assigned shop access.')
  if (!['Open', 'Under Review'].includes(target.status) || !['Under Review', 'Resolved', 'Dismissed'].includes(decision) || (target.status === 'Under Review' && decision === 'Under Review')) throw new Error('This exception cannot make that transition.')
  if (!note.trim()) throw new Error('Record an investigation or decision reason.')
  const closing = decision === 'Resolved' || decision === 'Dismissed'
  if (closing) {
    if (target.type === 'Negative Stock') {
      const balance = state.balances.find((b) => b.id === target.relatedId || (b.sku === target.referenceId && b.branchId === reviewBranchId(target, business)))
      if (!balance || balance.onHand < 0) throw new Error('Recount and post a stock correction before closing this exception.')
    }
    if (target.type === 'Sync Failure') {
      const event = state.outbox.find((e) => e.id === target.relatedId || e.id === target.referenceId || e.payload.sale?.id === target.referenceId)
      if (!event || event.status !== 'accepted') throw new Error('Retry or review the linked sync event until it is acknowledged before closing.')
    }
    if (target.type === 'Manual Adjustment') {
      const request = state.approvals.find((r) => r.id === (target.relatedId || target.referenceId))
      const posted = state.movements.some((m) => m.ref === target.referenceId && m.branchId === reviewBranchId(target, business))
      if ((!request || !['Used', 'Rejected'].includes(request.status)) && !posted) throw new Error('Approve and post, or reject, the linked adjustment request before closing.')
    }
    if (target.type === 'Disputed Sale') {
      const sale = state.sales.find((s) => s.id === target.referenceId)
      if (!sale || sale.branchId !== reviewBranchId(target, business)) throw new Error('Open a dispute linked to an available sale before recording its outcome.')
      if (!['refund-posted', 'no-refund'].includes(outcome || '')) throw new Error('Choose the refund decision for this dispute.')
      if (outcome === 'refund-posted' && !(sale.refundedAmount > 0)) throw new Error('Post the refund on the linked sale before resolving with that outcome.')
    }
  }
  const history = target.history || (target.decisionNote ? [{ status: target.status, note: target.decisionNote, actor: target.resolvedBy || 'Reviewer', at: target.resolvedAt || target.createdAt }] : [])
  return { ...target, status: decision, decisionNote: note.trim(), resolvedBy: closing ? actor : undefined, resolvedAt: closing ? at : undefined, history: [...history, { status: decision, note: note.trim(), actor, at, outcome }] }
}
