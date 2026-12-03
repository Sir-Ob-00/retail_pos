import type { BranchArchiveBlocker, BranchRow, StockTransfer, TillDevice } from '../../../app/context/workspaceDataDef'
import type { DemoState } from '../../demo/types'

export function canonicalBranchId(id: string) {
  return id === 'br_osu_01' ? 'br_osu' : id === 'br_airport_02' ? 'br_east_legon' : id
}
const namedIds: Record<string, string> = {
  'Osu Flagship Store': 'br_osu', 'Osu Flagship Shop': 'br_osu',
  'Airport City Mall': 'br_east_legon', 'East Legon Branch': 'br_east_legon',
}
function tillKey(branchId: string, code: string) {
  return canonicalBranchId(branchId) === 'br_east_legon' ? code.replace(/^AIR-/, 'EL-') : code
}

export function branchArchiveBlockers(branch: BranchRow, state: DemoState, transfers: StockTransfer[], tills: TillDevice[]): BranchArchiveBlocker[] {
  const id = canonicalBranchId(branch.id)
  const matches = (branchId: string) => canonicalBranchId(branchId) === id
  const namedMatch = (name: string) => name === branch.name || namedIds[name] === id
  const blockers: BranchArchiveBlocker[] = []
  const shifts = state.shifts.filter((s) => !s.closedAt && matches(s.branchId))
  if (shifts.length) blockers.push({ kind: 'open_shift', label: `${shifts.length} open cashier shift${shifts.length === 1 ? '' : 's'}`, detail: `Close ${shifts.map((s) => s.id).join(', ')} before archiving.`, resolveHref: '/pos' })

  // A live record supersedes a legacy summary with the same transfer ID.
  const allTransfers = new Map<string, StockTransfer | DemoState['transfers'][number]>(transfers.map((t) => [t.id, t]))
  state.transfers.forEach((t) => allTransfers.set(t.id, t))
  const unresolved = [...allTransfers.values()].filter((t) => {
    const belongs = 'fromBranchId' in t ? matches(t.fromBranchId) || matches(t.toBranchId) : namedMatch(t.fromBranch) || namedMatch(t.toBranch)
    return belongs && ['Draft', 'Dispatched', 'Shortfall'].includes(t.status)
  })
  if (unresolved.length) blockers.push({ kind: 'unresolved_transfer', label: `${unresolved.length} unresolved stock transfer${unresolved.length === 1 ? '' : 's'}`, detail: `Complete or reconcile ${unresolved.map((t) => t.id).join(', ')}.`, resolveHref: '/inventory/transfers' })

  const events = state.outbox.filter((e) => matches(e.branchId))
  const pending = events.filter((e) => e.status !== 'accepted')
  const liveCodes = new Set(events.map((e) => tillKey(e.branchId, e.tillCode)))
  // Summaries are a fallback for legacy tills with no live queue. Revocation
  // does not erase previously recorded transactions that still need syncing.
  const legacyQueued = tills.filter((t) => matches(t.branchId) && t.queuedEvents > 0 && !liveCodes.has(tillKey(t.branchId, t.code)))
  const queued = pending.length + legacyQueued.reduce((sum, t) => sum + t.queuedEvents, 0)
  if (queued) blockers.push({ kind: 'pending_till_sync', label: `${queued} pending till transaction${queued === 1 ? '' : 's'}`, detail: `Sync or review ${[...new Set([...pending.map((e) => e.tillCode), ...legacyQueued.map((t) => t.code)])].join(', ')} before archiving.`, resolveHref: pending.length ? `/sync?till=${encodeURIComponent(pending[0].tillCode)}` : '/tills' })
  return blockers
}
