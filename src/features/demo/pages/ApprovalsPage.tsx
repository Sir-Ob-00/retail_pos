import { useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../../auth/context/useAuth'
import { can } from '../../auth/lib/permissions'
import { Alert } from '../../../shared/ui/Alert'
import { useDemo } from '../context/useDemo'
import { reviewApproval } from '../lib/approvals'
import { postRefund } from '../lib/operations'
import type { ApprovalRequest } from '../types'

export function ApprovalsPage() {
  const { session, user } = useAuth()
  const { state, mutate } = useDemo()
  const reviewer = can(session?.activeBusiness.role, 'approvals.review')
  const [notes, setNotes] = useState<Record<string, string>>({})
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [status, setStatus] = useState('all')
  const decide = (request: ApprovalRequest, decision: 'approve' | 'reject') => {
    setError(''); setNotice('')
    try {
      mutate((current, actor) => reviewApproval(current, request.id, decision, notes[request.id] || '', actor, new Date().toISOString()))
      setNotice(decision === 'reject' ? 'Request rejected with your reason.' : request.payload.kind === 'stock_adjustment' ? 'Adjustment approved and posted to stock.' : 'Approval granted. The requesting staff member can complete the exact action once.')
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not review request.') }
  }
  const processRefund = (request: ApprovalRequest) => {
    if (request.payload.kind !== 'refund') return
    const payload = request.payload
    setError(''); setNotice('')
    try {
      mutate((current, actor) => postRefund(current, payload.saleId, payload.refund, actor, `REF-${crypto.randomUUID().slice(0, 8).toUpperCase()}`, new Date().toISOString()))
      setNotice('Approved refund processed. Cash and sellable stock have been updated where applicable.')
    } catch (err) { setError(err instanceof Error ? err.message : 'Could not process refund.') }
  }
  const pendingCounts = state.documents.filter((d) => d.status === 'In Review' || d.status === 'Approved')
  return <div className="space-y-4 pb-8">
    <div className="flex flex-wrap justify-between items-center gap-3"><div><h1 className="font-heading text-xl font-bold text-ink">{reviewer ? 'Approvals & requests' : 'My approval requests'}</h1><p className="mt-1 text-sm text-ink-muted">{reviewer ? 'Review staff requests in your assigned shops. Approval is recorded with your name and time.' : 'Submit requests from checkout, receipts or inventory. A manager assigned to that shop must approve them.'}</p></div><Link to="/demo/roles" className="text-sm font-semibold text-primary underline">Switch demo role</Link></div>
    {error && <Alert variant="danger" onDismiss={() => setError('')}>{error}</Alert>}
    {notice && <Alert variant="success" onDismiss={() => setNotice('')}>{notice}</Alert>}
    {pendingCounts.length > 0 && <section className="rounded-xl border border-divider bg-surface p-4 space-y-3"><h2 className="font-bold text-ink">Stock entries awaiting approval or posting</h2>{pendingCounts.map((entry) => <Link key={entry.id} to={`${entry.kind === 'count' ? '/inventory/counts' : '/inventory/opening-stock'}?entry=${entry.id}&branchId=${entry.branchId}`} className="block rounded-lg border border-divider p-3 text-sm text-primary">{entry.id} · {entry.branchName} · {entry.status} →</Link>)}</section>}
    <label className="block text-xs font-semibold text-ink">Request status <select className="ml-2 rounded-lg border border-divider bg-surface p-2 text-sm text-ink" value={status} onChange={(e) => setStatus(e.target.value)}>{['all', 'Pending', 'Approved', 'Rejected', 'Used'].map((value) => <option key={value} value={value}>{value === 'all' ? 'All requests' : value}</option>)}</select></label>
    {state.approvals.filter((r) => status === 'all' || r.status === status).map((request) => <section key={request.id} className="rounded-xl border border-divider bg-surface p-4 sm:p-5 space-y-3">
      <div className="flex flex-wrap justify-between gap-3"><h2 className="text-sm font-bold text-ink">{request.summary}</h2><span className="text-xs font-bold text-primary">{request.status}</span></div>
      <p className="text-xs text-ink-muted">{request.id} · {request.requestedBy} · {session?.activeBusiness.branches.find((b) => b.id === request.branchId)?.name} · {new Date(request.requestedAt).toLocaleString('en-GB', { timeZone: session?.activeBusiness.timezone })}</p>
      <p className="text-sm text-ink whitespace-pre-wrap break-words">{request.reason}</p>
      <RequestDetails request={request} />
      {request.reviewedBy && <p className="text-xs text-ink-muted">Reviewed by {request.reviewedBy}{request.reviewedAt ? ` · ${new Date(request.reviewedAt).toLocaleString('en-GB', { timeZone: session?.activeBusiness.timezone })}` : ''}. {request.reviewNote}</p>}
      {reviewer && request.status === 'Pending' && request.requestedById !== user?.id && <div className="space-y-2"><label className="block text-xs font-semibold text-ink" htmlFor={`${request.id}-review`}>Review note (required for every decision)</label><input id={`${request.id}-review`} value={notes[request.id] || ''} onChange={(e) => setNotes({ ...notes, [request.id]: e.target.value })} maxLength={500} className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink" /><div className="flex gap-2"><button type="button" onClick={() => decide(request, 'approve')} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-on-primary">{request.payload.kind === 'stock_adjustment' ? 'Approve & post adjustment' : 'Approve request'}</button><button type="button" onClick={() => decide(request, 'reject')} className="rounded-lg border border-divider px-4 py-2 text-sm text-ink">Reject request</button></div></div>}
      {request.status === 'Approved' && request.requestedById === user?.id && (request.payload.kind === 'refund' ? <button type="button" onClick={() => processRefund(request)} className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-on-primary">Process approved refund</button> : <Link to="/pos" className="inline-block text-sm font-semibold text-primary underline">Return to checkout to use this approval</Link>)}
    </section>)}
    {!state.approvals.some((r) => status === 'all' || r.status === status) && <p className="rounded-xl border border-divider bg-surface p-6 text-sm text-ink-muted">No requests match this status.</p>}
  </div>
}

function RequestDetails({ request }: { request: ApprovalRequest }) {
  const { session } = useAuth()
  const currency = session?.activeBusiness.currency || 'GHS'
  const payload = request.payload
  if (payload.kind === 'stock_adjustment') return <p className="text-sm text-ink">Signed adjustment: {payload.delta > 0 ? '+' : ''}{payload.delta} units · {payload.movementType}. Stock revision {payload.revision} must still match before posting.</p>
  if (payload.kind === 'refund') return <div className="text-sm text-ink"><p>Receipt {payload.saleId} · Refund {currency} {payload.refund.totalRefunded.toFixed(2)} · Return disposition: {payload.refund.disposition}</p><ul className="mt-1 list-disc pl-5">{payload.refund.items.map((item) => <li key={item.lineId}>{item.name} × {item.quantity} · {currency} {item.amount.toFixed(2)}</li>)}</ul></div>
  return <div className="text-sm text-ink"><p>{payload.kind === 'discount' ? `Requested discount: ${currency} ${payload.discountAmount.toFixed(2)}` : 'Clear the following unpaid basket. No posted sale will be removed.'}</p><ul className="mt-1 list-disc pl-5">{payload.lines.map((line) => <li key={line.productId}>{line.name} × {line.quantity} · unit price {currency} {line.unitPrice.toFixed(2)}</li>)}</ul><p className="mt-1 text-xs text-ink-muted">Approval applies only to this basket and discount amount. Changing them requires a new approval.</p></div>
}
