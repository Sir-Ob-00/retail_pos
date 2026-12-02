import { useId, useState } from 'react'
import { Link } from 'react-router'
import { useAuth } from '../../auth/context/useAuth'
import { useDemo } from '../context/useDemo'
import { approvalFingerprint, requestApproval } from '../lib/approvals'
import type { ApprovalPayload } from '../types'

export function ApprovalPrompt({ branchId, payload, summary }: { branchId: string; payload: ApprovalPayload; summary: string }) {
  const { state, mutate } = useDemo()
  const { user } = useAuth()
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const fieldId = useId()
  const request = state.approvals.find((r) => r.requestedById === user?.id && r.branchId === branchId && approvalFingerprint(r.payload) === approvalFingerprint(payload) && ['Pending', 'Approved'].includes(r.status))
  const send = () => {
    setError('')
    try { mutate((current, actor) => requestApproval(current, { id: `APR-${crypto.randomUUID().slice(0, 8).toUpperCase()}`, branchId, payload, summary, reason }, actor, new Date().toISOString())) }
    catch (err) { setError(err instanceof Error ? err.message : 'Could not submit approval request.') }
  }
  return <aside className="rounded-lg border border-amber-200 bg-amber-50/70 p-3 space-y-2">
    <p className="text-xs font-bold text-amber-950">{request?.status === 'Approved' ? 'Manager approval granted' : 'Manager approval required'}</p>
    <p className="text-xs text-amber-900">{summary}</p>
    {request ? <p className="text-xs text-amber-900">{request.id} · {request.status}{request.reviewedBy ? ` by ${request.reviewedBy}` : ''}. {request.status === 'Approved' ? 'Complete the matching action to use this approval once.' : 'A manager assigned to this shop can review it.'}</p> : <>
      <label htmlFor={fieldId} className="block text-xs font-semibold text-amber-950">Reason for approval</label>
      <input id={fieldId} value={reason} onChange={(e) => setReason(e.target.value)} maxLength={500} className="h-9 w-full rounded-lg border border-amber-200 bg-surface px-3 text-sm text-ink" />
      <button type="button" onClick={send} className="rounded-lg bg-primary px-3 py-2 text-xs font-semibold text-on-primary">Request manager approval</button>
    </>}
    {error && <p role="alert" className="text-xs text-rose-800">{error}</p>}
    <Link to="/approvals" className="inline-block text-xs font-semibold text-primary underline">View approvals &amp; requests</Link>
  </aside>
}
