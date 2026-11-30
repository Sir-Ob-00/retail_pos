import { Link } from 'react-router'
import {
  ArrowRightLeftIcon,
  BarChart3Icon,
  BoxesIcon,
  BuildingIcon,
  CheckCircleIcon,
  LockIcon,
  MailIcon,
  PackageIcon,
  ReceiptIcon,
  RefreshCwIcon,
  ShieldCheckIcon,
  StoreIcon,
  UserIcon,
} from '../../../shared/ui/icons'
import { useAuth } from '../../auth/context/useAuth'

export default function HomePage() {
  const { session } = useAuth()

  const activeBusiness = session?.activeBusiness
  const activeBranch = session?.activeBranch
  const currency = activeBusiness?.currency || 'GHS'

  const authScreens = [
    {
      title: 'Sign In Screen',
      path: '/',
      description: 'Primary login with email, password, remember-me, and 1-click demo personas.',
      icon: <LockIcon className="h-4 w-4 text-primary" />,
      tag: 'Index',
    },
    {
      title: 'Owner Onboarding',
      path: '/auth/register',
      description: '2-step wizard: owner credentials, business identity, GHS currency & timezone.',
      icon: <StoreIcon className="h-4 w-4 text-primary" />,
      tag: 'Onboarding',
    },
    {
      title: 'Two-Factor MFA',
      path: '/auth/mfa',
      description: '6-digit segmented TOTP code input for business owners and platform operators.',
      icon: <ShieldCheckIcon className="h-4 w-4 text-primary" />,
      tag: 'Security',
    },
    {
      title: 'Staff Invite Claim',
      path: '/auth/invite',
      description: 'Invitation acceptance screen for branch managers, cashiers, and stockkeepers.',
      icon: <UserIcon className="h-4 w-4 text-primary" />,
      tag: 'Access',
    },
    {
      title: 'Forgot Password (OTP)',
      path: '/auth/forgot-password',
      description: '3-step in-app recovery: email verification, 6-digit OTP passcode with resend timer.',
      icon: <MailIcon className="h-4 w-4 text-primary" />,
      tag: 'Recovery',
    },
    {
      title: 'Multi-Tenant Selector',
      path: '/auth/select-tenant',
      description: 'Organization and branch switcher for users with multiple retail memberships.',
      icon: <BuildingIcon className="h-4 w-4 text-primary" />,
      tag: 'Multi-Shop',
    },
  ]

  // Mock branch sales for overview
  const recentTransactions = [
    {
      id: 'REC-OSU-1049',
      time: '10:42 AM',
      till: 'Till 01',
      cashier: 'Kofi Mensah',
      items: '4 items',
      amount: '385.00',
      status: 'Confirmed',
    },
    {
      id: 'REC-OSU-1048',
      time: '10:35 AM',
      till: 'Till 02',
      cashier: 'Abena Osei',
      items: '12 items',
      amount: '1,240.50',
      status: 'Confirmed',
    },
    {
      id: 'REC-OSU-1047',
      time: '10:18 AM',
      till: 'Till 01',
      cashier: 'Kofi Mensah',
      items: '2 items',
      amount: '95.00',
      status: 'Confirmed',
    },
    {
      id: 'REC-OSU-1046',
      time: '09:55 AM',
      till: 'Till 02',
      cashier: 'Abena Osei',
      items: '6 items',
      amount: '430.00',
      status: 'Confirmed',
    },
  ]

  return (
    <div className="space-y-6">
      {/* Top Welcome & Context Banner */}
      <div className="rounded-3xl border border-divider bg-surface p-6 sm:p-8 shadow-xs">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <div className="flex items-center gap-2 mb-1.5">
              <span className="inline-flex items-center rounded-md bg-primary/10 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-primary">
                {activeBusiness?.role.replace('_', ' ') || 'Owner'} Context
              </span>
              <span className="text-xs text-ink-muted">&middot;</span>
              <span className="text-xs font-semibold text-ink-muted">
                {activeBranch?.name || 'All Branches'}
              </span>
            </div>

            <h1 className="font-heading text-2xl sm:text-3xl font-extrabold tracking-tight text-ink">
              Welcome back, {session?.user.fullName || 'Retail Manager'}
            </h1>
            <p className="mt-1.5 text-xs text-ink-muted leading-relaxed">
              Monitoring store sales, inventory movements, and till synchronisation for{' '}
              <strong className="text-ink font-semibold">{activeBusiness?.businessName}</strong>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link
              to="/inventory/transfers"
              className="inline-flex items-center gap-1.5 rounded-xl border border-divider bg-surface px-3 py-2 text-xs font-semibold text-ink hover:bg-app transition shadow-xs"
            >
              <ArrowRightLeftIcon className="h-4 w-4 text-primary" />
              <span>Stock Transfer</span>
            </Link>

            <Link
              to="/reports"
              className="inline-flex items-center gap-1.5 rounded-xl bg-primary px-3.5 py-2 text-xs font-semibold text-white hover:bg-primary-hover transition shadow-sm"
            >
              <BarChart3Icon className="h-4 w-4" />
              <span>Shift Reconciliation</span>
            </Link>
          </div>
        </div>
      </div>

      {/* KPI Metrics Row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {/* Metric 1: Today's Sales */}
        <div className="rounded-2xl border border-divider bg-surface p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs text-ink-muted">
            <span className="font-semibold uppercase tracking-wider text-[10px]">
              Today&apos;s Gross Sales
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-selected/40 text-primary">
              <ReceiptIcon className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-heading text-2xl font-bold text-ink">
            {currency} 14,850.00
          </p>
          <div className="mt-2 flex items-center gap-1.5 text-xs">
            <span className="font-semibold text-emerald-700">+12.4%</span>
            <span className="text-ink-muted">vs yesterday (148 receipts)</span>
          </div>
        </div>

        {/* Metric 2: Till Sync Health */}
        <div className="rounded-2xl border border-divider bg-surface p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs text-ink-muted">
            <span className="font-semibold uppercase tracking-wider text-[10px]">
              Active Tills &amp; Sync
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-50 text-emerald-700">
              <RefreshCwIcon className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-heading text-2xl font-bold text-ink">
            2 of 2 Online
          </p>
          <div className="mt-2 flex items-center gap-1.5 text-xs">
            <span className="inline-block h-2 w-2 rounded-full bg-emerald-500" />
            <span className="text-ink-muted">0 pending offline events in queue</span>
          </div>
        </div>

        {/* Metric 3: Low Stock Alerts */}
        <div className="rounded-2xl border border-divider bg-surface p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs text-ink-muted">
            <span className="font-semibold uppercase tracking-wider text-[10px]">
              Low Stock Warnings
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-warning-surface text-warning-ink">
              <BoxesIcon className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-heading text-2xl font-bold text-ink">
            3 Items
          </p>
          <div className="mt-2 flex items-center gap-1.5 text-xs text-warning-ink font-medium">
            <span>Below reorder point at {activeBranch?.name.split(' ')[0]}</span>
          </div>
        </div>

        {/* Metric 4: Subscription Cap */}
        <div className="rounded-2xl border border-divider bg-surface p-5 shadow-xs">
          <div className="flex items-center justify-between text-xs text-ink-muted">
            <span className="font-semibold uppercase tracking-wider text-[10px]">
              Active Shops Entitlement
            </span>
            <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-selected/40 text-primary">
              <StoreIcon className="h-4 w-4" />
            </span>
          </div>
          <p className="mt-3 font-heading text-2xl font-bold text-ink">
            {activeBusiness?.branches.length || 1} / 3 Shops
          </p>
          <div className="mt-2 flex items-center gap-1.5 text-xs text-ink-muted">
            <span>Standard Pilot Tier &middot; 1 cap remaining</span>
          </div>
        </div>
      </div>

      {/* Main Grid: Recent Transactions Table & Quick Actions */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Recent Transactions List (2 columns) */}
        <div className="rounded-2xl border border-divider bg-surface p-6 shadow-xs lg:col-span-2">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="font-heading text-base font-bold text-ink">
                Live Branch Checkout Feed
              </h2>
              <p className="text-xs text-ink-muted">
                Synchronized receipts recorded for {activeBranch?.name}.
              </p>
            </div>
            <Link
              to="/sales"
              className="text-xs font-semibold text-primary hover:underline"
            >
              View All Sales &rarr;
            </Link>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-divider text-ink-muted uppercase tracking-wider text-[10px]">
                  <th className="pb-3 font-semibold">Receipt ID</th>
                  <th className="pb-3 font-semibold">Time</th>
                  <th className="pb-3 font-semibold">Till &amp; Cashier</th>
                  <th className="pb-3 font-semibold">Items</th>
                  <th className="pb-3 font-semibold text-right">Amount ({currency})</th>
                  <th className="pb-3 font-semibold text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider/60">
                {recentTransactions.map((tx) => (
                  <tr key={tx.id} className="hover:bg-app/40 transition">
                    <td className="py-3 font-mono font-bold text-ink">{tx.id}</td>
                    <td className="py-3 text-ink-muted">{tx.time}</td>
                    <td className="py-3 text-ink">
                      <div>{tx.till}</div>
                      <div className="text-[10px] text-ink-muted">{tx.cashier}</div>
                    </td>
                    <td className="py-3 text-ink-muted">{tx.items}</td>
                    <td className="py-3 text-right font-bold text-ink">{tx.amount}</td>
                    <td className="py-3 text-right">
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-800">
                        <CheckCircleIcon className="h-3 w-3" />
                        <span>{tx.status}</span>
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Quick Actions & Navigation Shortcuts (1 column) */}
        <div className="space-y-4">
          <div className="rounded-2xl border border-divider bg-surface p-6 shadow-xs">
            <h2 className="font-heading text-base font-bold text-ink mb-3">
              Shop Operations
            </h2>

            <div className="space-y-2">
              <Link
                to="/catalogue"
                className="flex items-center justify-between rounded-xl border border-divider/80 p-3 hover:border-primary/50 hover:bg-selected/20 transition group"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-selected text-primary">
                    <PackageIcon className="h-4 w-4" />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-ink group-hover:text-primary transition-colors">
                      Product Catalogue
                    </span>
                    <p className="text-[10px] text-ink-muted">Manage SKUs, barcodes, and pricing</p>
                  </div>
                </div>
                <span className="text-xs text-ink-muted">&rarr;</span>
              </Link>

              <Link
                to="/inventory"
                className="flex items-center justify-between rounded-xl border border-divider/80 p-3 hover:border-primary/50 hover:bg-selected/20 transition group"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-selected text-primary">
                    <BoxesIcon className="h-4 w-4" />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-ink group-hover:text-primary transition-colors">
                      Stock Balances
                    </span>
                    <p className="text-[10px] text-ink-muted">View quantities &amp; adjustments</p>
                  </div>
                </div>
                <span className="text-xs text-ink-muted">&rarr;</span>
              </Link>

              <Link
                to="/tills"
                className="flex items-center justify-between rounded-xl border border-divider/80 p-3 hover:border-primary/50 hover:bg-selected/20 transition group"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-selected text-primary">
                    <RefreshCwIcon className="h-4 w-4" />
                  </div>
                  <div>
                    <span className="text-xs font-bold text-ink group-hover:text-primary transition-colors">
                      Tills &amp; Sync Health
                    </span>
                    <p className="text-[10px] text-ink-muted">Device enrolment &amp; replay queues</p>
                  </div>
                </div>
                <span className="text-xs text-ink-muted">&rarr;</span>
              </Link>
            </div>
          </div>

          {/* Quick reference to Auth Screens */}
          <div className="rounded-2xl border border-divider bg-surface p-5 shadow-xs">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-heading text-xs font-bold uppercase tracking-wider text-ink-muted">
                Auth Flows Testbed
              </h3>
              <span className="text-[10px] font-semibold text-primary">6 Views</span>
            </div>

            <div className="grid grid-cols-2 gap-1.5 text-xs">
              {authScreens.map((screen) => (
                <Link
                  key={screen.path}
                  to={screen.path}
                  className="rounded-lg border border-divider/70 px-2 py-1.5 hover:border-primary hover:bg-selected/30 transition text-[11px] font-medium text-ink flex items-center gap-1.5 truncate"
                >
                  {screen.icon}
                  <span className="truncate">{screen.title}</span>
                </Link>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
