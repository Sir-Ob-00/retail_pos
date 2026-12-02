import { Link } from 'react-router'
import { useAuth } from '../../auth/context/useAuth'
import { ROLE_LABELS } from '../../auth/lib/permissions'
import { useDemo } from '../context/useDemo'
import { expectedCash } from '../../sales/context/shiftLedger'
import { formatMoney } from '../../sales/data/mockSales'

export function RoleWorkspace() {
  const { session, user } = useAuth()
  const { state } = useDemo()
  if (!session) return null
  const cashier = session.activeBusiness.role === 'cashier'
  const branch = session.activeBranch || session.activeBusiness.branches[0]
  const active = state.shifts.find((s) => !s.closedAt && s.cashierId === user?.id && s.branchId === branch?.id)
  const links = cashier ? [['/pos', 'Open checkout', 'Open your shift, serve customers and close your cash drawer.'], ['/sales', 'My receipts', 'View and reprint your receipts, or request a refund approval.']] : [['/inventory', 'Receive & manage stock', 'View stock in your assigned shops and receive deliveries.'], ['/inventory/counts', 'Stock counts', 'Enter quantities and submit variances for manager approval.'], ['/inventory/transfers', 'Shop transfers', 'Dispatch and receive goods within your assigned shop access.']]
  return <div className="space-y-4">
    <div><h1 className="font-heading text-xl font-bold text-ink">{ROLE_LABELS[session.activeBusiness.role]} workspace</h1><p className="mt-1 text-sm text-ink-muted">Welcome, {user?.fullName}. {cashier ? `Trading at ${branch?.name || 'your assigned shop'}.` : 'Your stock tasks are limited to assigned shops.'}</p></div>
    {cashier && <section className="rounded-xl border border-divider bg-surface p-4 space-y-2"><h2 className="font-bold text-ink">{active ? `Your shift: ${active.id}` : 'No active shift'}</h2><p className="text-sm text-ink-muted">{active ? `Expected drawer: ${session.activeBusiness.currency} ${formatMoney(expectedCash(active))}` : 'Open a cashier shift before completing sales.'}</p></section>}
    {!cashier && <div className="grid grid-cols-2 gap-3">{session.activeBusiness.branches.map((shop) => <div key={shop.id} className="rounded-xl border border-divider bg-surface p-4"><p className="font-semibold text-ink">{shop.name}</p><p className="mt-1 text-sm text-ink-muted">{state.balances.filter((b) => b.branchId === shop.id && b.initialized && b.onHand <= b.reorder).length} stock alerts</p></div>)}</div>}
    <div className="grid sm:grid-cols-2 gap-3">{links.map(([to, title, body]) => <Link key={to} to={to} className="rounded-xl border border-divider bg-surface p-5 hover:border-primary"><h2 className="font-bold text-primary">{title}</h2><p className="mt-2 text-sm text-ink-muted">{body}</p></Link>)}</div>
    <Link to="/approvals" className="block rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm font-semibold text-amber-900">My approval requests · {state.approvals.filter((r) => r.status === 'Pending' || r.status === 'Approved').length} awaiting review or completion</Link>
  </div>
}
