import { Link } from 'react-router'
import { ArrowRightIcon, StoreIcon } from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'
import { ROLE_LABELS } from '../../auth/lib/permissions'
import { expectedCash } from '../../sales/context/shiftLedger'
import { formatMoney } from '../../sales/data/mockSales'
import { useDemo } from '../context/useDemo'

export function RoleWorkspace() {
  const { session, user } = useAuth()
  const { state } = useDemo()
  if (!session) return null

  const role = session.activeBusiness.role
  const isCashier = role === 'cashier'
  const isSalesPerson = role === 'sales_person'
  const isPointOfSaleRole = isCashier || isSalesPerson
  const branch = session.activeBranch || session.activeBusiness.branches[0]
  const activeShift = state.shifts.find(
    (s) => !s.closedAt && s.cashierId === user?.id && s.branchId === branch?.id,
  )

  const links: [string, string, string][] = isCashier
    ? [
        ['/pos', 'Open Point of Sale', 'Start your shift, ring up customers, and close your cash drawer.'],
        ['/sales', 'Sales & Receipts', 'View and reprint receipts or process authorized returns.'],
      ]
    : isSalesPerson
      ? [
          ['/pos', 'Open Point of Sale', 'Create orders, apply customer lookups, and issue receipts.'],
          ['/sales', 'Sales & Receipts', 'Review recent transactions, reprint slips, and track payments.'],
          ['/customers', 'Customers', 'Manage client records, corporate contacts, and order history.'],
          ['/inventory', 'Stock Levels', 'Check live product availability across your assigned shops.'],
        ]
      : [
          ['/inventory', 'Stock Levels & Deliveries', 'Check live balances and receive incoming supplier deliveries.'],
          ['/inventory/counts', 'Stock Counts', 'Record physical counts and submit variances for review.'],
          ['/inventory/transfers', 'Stock Transfers', 'Dispatch and receive stock between your assigned shops.'],
          ['/suppliers', 'Suppliers', 'View vendor contacts and track incoming purchase deliveries.'],
        ]

  return (
    <div className="space-y-5 pb-10">
      <div>
        <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
          {ROLE_LABELS[role]} Workspace
        </h1>
        <p className="mt-0.5 text-xs sm:text-sm text-ink-muted">
          Welcome, {user?.fullName}.{' '}
          {isPointOfSaleRole
            ? `Trading at ${branch?.name || 'your assigned shop'}.`
            : 'Manage stock movements across your assigned shops.'}
        </p>
      </div>

      {isPointOfSaleRole && (
        <section className="rounded-xl border border-divider bg-surface p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-xs font-bold text-black">
              {activeShift ? `Active Shift · ${activeShift.id}` : 'No Active Cash Shift'}
            </p>
            <p className="mt-1 text-xs sm:text-sm text-ink-muted">
              {activeShift
                ? `Expected drawer cash: ${session.activeBusiness.currency} ${formatMoney(expectedCash(activeShift))}`
                : 'Open a shift in Point of Sale before recording cash sales.'}
            </p>
          </div>
          <Link
            to="/pos"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs font-semibold text-on-primary hover:bg-primary-hover transition"
          >
            <span>Go to POS</span>
            <ArrowRightIcon className="h-3.5 w-3.5" />
          </Link>
        </section>
      )}

      {!isCashier && session.activeBusiness.branches.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {session.activeBusiness.branches.map((shop) => {
            const alertCount = state.balances.filter(
              (b) => b.branchId === shop.id && b.initialized && b.onHand <= b.reorder,
            ).length
            return (
              <div
                key={shop.id}
                className="rounded-xl border border-divider bg-surface px-4 py-3.5 space-y-1"
              >
                <div className="flex items-center gap-2 text-sm font-bold text-ink">
                  <StoreIcon className="h-4 w-4 text-primary shrink-0" />
                  <span className="truncate">{shop.name}</span>
                </div>
                <p
                  className={`text-xs font-semibold ${
                    alertCount > 0 ? 'text-amber-700' : 'text-emerald-700'
                  }`}
                >
                  {alertCount > 0 ? `${alertCount} low-stock alerts` : 'All stock healthy'}
                </p>
              </div>
            )
          })}
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {links.map(([to, title, body]) => (
          <Link
            key={to}
            to={to}
            className="group rounded-xl border border-divider bg-surface p-5 hover:border-primary/40 hover:shadow-2xs transition flex flex-col justify-between gap-2"
          >
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-heading text-sm sm:text-base font-bold text-ink group-hover:text-primary transition">
                {title}
              </h2>
              <ArrowRightIcon className="h-4 w-4 text-ink-muted group-hover:text-primary shrink-0 transition" />
            </div>
            <p className="text-xs sm:text-sm text-ink-muted leading-relaxed">{body}</p>
          </Link>
        ))}
      </div>
    </div>
  )
}
