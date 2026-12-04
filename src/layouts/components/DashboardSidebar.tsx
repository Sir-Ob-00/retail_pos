import { useEffect } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { useWorkspaceData } from '../../app/context/useWorkspaceData'
import { useAuth } from '../../features/auth/context/useAuth'
import { canVisit, landingPath, ROLE_LABELS } from '../../features/auth/lib/permissions'
import {
  ArrowRightLeftIcon,
  BarChart3Icon,
  BoxesIcon,
  BuildingIcon,
  LayoutDashboardIcon,
  LogOutIcon,
  PackageIcon,
  ReceiptIcon,
  RefreshCwIcon,
  SettingsIcon,
  ShieldCheckIcon,
  ShoppingCartIcon,
  StoreIcon,
  UsersIcon,
  XIcon,
} from '../../shared/ui/icons'

export interface DashboardSidebarProps {
  isMobileOpen: boolean
  onCloseMobile: () => void
  isCollapsed?: boolean
  onToggleCollapse?: () => void
}

interface NavItem {
  name: string
  href: string
  icon: React.ReactNode
  badge?: string
  roles?: string[]
}

interface NavGroup {
  title: string
  items: NavItem[]
}

export function DashboardSidebar({
  isMobileOpen,
  onCloseMobile,
  isCollapsed = false,
}: DashboardSidebarProps) {
  const location = useLocation()
  const navigate = useNavigate()
  const { session, logout } = useAuth()
  const {
    branches: wsBranches,
    planMaxShops,
    exceptions,
    securityAlerts,
    resetDemoData,
  } = useWorkspaceData()

  const currentRole = session?.activeBusiness.role
  const activeBranchCount = wsBranches.filter((b) => b.status === 'Active').length || 1
  const maxShopsLimit = planMaxShops
  const openExceptionsCount = exceptions.filter(
    (e) => e.status === 'Open' || e.status === 'Under Review',
  ).length
  const openSecurityCount = securityAlerts.filter(
    (a) => a.status === 'Open' || a.status === 'Investigating',
  ).length

  // Close mobile/tablet drawer on Escape key
  useEffect(() => {
    if (!isMobileOpen) return
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onCloseMobile()
      }
    }
    document.addEventListener('keydown', handleKeyDown)
    return () => document.removeEventListener('keydown', handleKeyDown)
  }, [isMobileOpen, onCloseMobile])

  const displayName = session?.user.fullName || 'Retail Staff'
  const userInitials = displayName
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

  const handleLogout = () => {
    logout()
    onCloseMobile()
    navigate('/')
  }

  const navigationGroups: NavGroup[] =
    currentRole === 'platform_operator'
      ? [
          {
            title: 'Overview',
            items: [
              {
                name: 'Dashboard',
                href: '/platform',
                icon: <LayoutDashboardIcon className="h-4.5 w-4.5 shrink-0" />,
              },
              {
                name: 'Analytics & Reports',
                href: '/platform/reports',
                icon: <BarChart3Icon className="h-4.5 w-4.5 shrink-0" />,
              },
            ],
          },
          {
            title: 'Business Management',
            items: [
              {
                name: 'Companies',
                href: '/platform/companies',
                icon: <BuildingIcon className="h-4.5 w-4.5 shrink-0" />,
              },
              {
                name: 'Onboard Company',
                href: '/platform/businesses/new',
                icon: <StoreIcon className="h-4.5 w-4.5 shrink-0" />,
              },
              {
                name: 'Branches & Terminals',
                href: '/platform/terminals',
                icon: <ShoppingCartIcon className="h-4.5 w-4.5 shrink-0" />,
              },
              {
                name: 'Users & Staff',
                href: '/platform/users',
                icon: <UsersIcon className="h-4.5 w-4.5 shrink-0" />,
              },
            ],
          },
          {
            title: 'Financial Management',
            items: [
              {
                name: 'Transactions',
                href: '/platform/transactions',
                icon: <ArrowRightLeftIcon className="h-4.5 w-4.5 shrink-0" />,
              },
              {
                name: 'Payment Gateways',
                href: '/platform/gateways',
                icon: <PackageIcon className="h-4.5 w-4.5 shrink-0" />,
              },
              {
                name: 'Subscriptions & Billing',
                href: '/platform/subscriptions',
                icon: <ReceiptIcon className="h-4.5 w-4.5 shrink-0" />,
              },
              {
                name: 'Plans & Pricing',
                href: '/platform/plans',
                icon: <BoxesIcon className="h-4.5 w-4.5 shrink-0" />,
              },
            ],
          },
          {
            title: 'Platform Operations',
            items: [
              {
                name: 'Announcements',
                href: '/platform/announcements',
                icon: <RefreshCwIcon className="h-4.5 w-4.5 shrink-0" />,
              },
              {
                name: 'Support & Fleet',
                href: '/platform/support',
                icon: <UsersIcon className="h-4.5 w-4.5 shrink-0" />,
              },
              {
                name: 'API & Integrations',
                href: '/platform/integrations',
                icon: <ArrowRightLeftIcon className="h-4.5 w-4.5 shrink-0" />,
              },
            ],
          },
          {
            title: 'Security & System',
            items: [
              {
                name: 'Security & Fraud',
                href: '/platform/security',
                icon: <ShieldCheckIcon className="h-4.5 w-4.5 shrink-0" />,
                badge: openSecurityCount > 0 ? String(openSecurityCount) : undefined,
              },
              {
                name: 'Audit Logs',
                href: '/audit',
                icon: <ReceiptIcon className="h-4.5 w-4.5 shrink-0" />,
                badge: openExceptionsCount > 0 ? String(openExceptionsCount) : undefined,
              },
              {
                name: 'System & Backups',
                href: '/platform/system',
                icon: <SettingsIcon className="h-4.5 w-4.5 shrink-0" />,
              },
              {
                name: 'Switch Role',
                href: '/demo/roles',
                icon: <UsersIcon className="h-4.5 w-4.5 shrink-0" />,
              },
            ],
          },
        ]
      : [
          {
            title: 'Operations',
            items: [
              {
                name: 'Dashboard',
                href: '/dashboard',
                icon: <LayoutDashboardIcon className="h-4.5 w-4.5 shrink-0" />,
                roles: ['business_owner', 'branch_manager'],
              },
              {
                name: 'Make a Sale (POS)',
                href: '/pos',
                icon: <ShoppingCartIcon className="h-4.5 w-4.5 shrink-0" />,
                badge: 'POS',
              },
              {
                name: 'Sales & Receipts',
                href: '/sales',
                icon: <ReceiptIcon className="h-4.5 w-4.5 shrink-0" />,
              },
              {
                name: 'Customers',
                href: '/customers',
                icon: <UsersIcon className="h-4.5 w-4.5 shrink-0" />,
                roles: ['business_owner', 'sales_person', 'branch_manager'],
              },
              {
                name: 'Offline & Sync',
                href: '/sync',
                icon: <RefreshCwIcon className="h-4.5 w-4.5 shrink-0" />,
              },
              {
                name: 'Till Devices',
                href: '/tills',
                icon: <RefreshCwIcon className="h-4.5 w-4.5 shrink-0" />,
                roles: ['business_owner', 'branch_manager'],
              },
            ],
          },
          {
            title: 'Catalogue & Stock',
            items: [
              {
                name: 'Product Catalogue',
                href: '/catalogue',
                icon: <PackageIcon className="h-4.5 w-4.5 shrink-0" />,
                roles: ['business_owner', 'sales_person', 'branch_manager', 'stockkeeper'],
              },
              {
                name: 'Stock Balances',
                href: '/inventory',
                icon: <BoxesIcon className="h-4.5 w-4.5 shrink-0" />,
                roles: ['business_owner', 'sales_person', 'branch_manager', 'stockkeeper'],
              },
              {
                name: 'Stock Transfers',
                href: '/inventory/transfers',
                icon: <ArrowRightLeftIcon className="h-4.5 w-4.5 shrink-0" />,
                roles: ['business_owner', 'sales_person', 'branch_manager', 'stockkeeper'],
              },
              {
                name: 'Opening Stock',
                href: '/inventory/opening-stock',
                icon: <BoxesIcon className="h-4.5 w-4.5 shrink-0" />,
                roles: ['business_owner', 'branch_manager', 'stockkeeper'],
              },
              {
                name: 'Stock Counts',
                href: '/inventory/counts',
                icon: <PackageIcon className="h-4.5 w-4.5 shrink-0" />,
                roles: ['business_owner', 'branch_manager', 'stockkeeper'],
              },
              {
                name: 'Suppliers',
                href: '/suppliers',
                icon: <BuildingIcon className="h-4.5 w-4.5 shrink-0" />,
                roles: ['business_owner', 'sales_person', 'branch_manager', 'stockkeeper'],
              },
            ],
          },
          {
            title: 'Administration',
            items: [
              {
                name: 'Approvals & Requests',
                href: '/approvals',
                icon: <UsersIcon className="h-4.5 w-4.5 shrink-0" />,
              },
              {
                name: 'Expenses & Bills',
                href: '/expenses',
                icon: <ReceiptIcon className="h-4.5 w-4.5 shrink-0" />,
                roles: ['business_owner', 'branch_manager'],
              },
              {
                name: 'Reports & Reconcile',
                href: '/reports',
                icon: <BarChart3Icon className="h-4.5 w-4.5 shrink-0" />,
                roles: ['business_owner', 'branch_manager'],
              },
              {
                name: 'Audit & Exceptions',
                href: '/audit',
                icon: <ShieldCheckIcon className="h-4.5 w-4.5 shrink-0" />,
                roles: ['business_owner', 'branch_manager'],
                badge: openExceptionsCount > 0 ? String(openExceptionsCount) : undefined,
              },
              {
                name: 'Shops & Branches',
                href: '/branches',
                icon: <StoreIcon className="h-4.5 w-4.5 shrink-0" />,
                roles: ['business_owner'],
                badge: `${activeBranchCount}/${maxShopsLimit}`,
              },
              {
                name: 'Staff & Roles',
                href: '/staff',
                icon: <UsersIcon className="h-4.5 w-4.5 shrink-0" />,
                roles: ['business_owner'],
              },
              {
                name: 'Subscriptions',
                href: '/subscriptions',
                icon: <BuildingIcon className="h-4.5 w-4.5 shrink-0" />,
                roles: ['business_owner'],
              },
              {
                name: 'Settings',
                href: '/settings',
                icon: <SettingsIcon className="h-4.5 w-4.5 shrink-0" />,
                roles: ['business_owner'],
              },
              {
                name: 'Switch Role',
                href: '/demo/roles',
                icon: <UsersIcon className="h-4.5 w-4.5 shrink-0" />,
              },
            ],
          },
        ]

  const isItemVisible = (item: NavItem) =>
    canVisit(currentRole, item.href) &&
    (!item.roles || (currentRole ? item.roles.includes(currentRole) : false))

  const pathname = location.pathname.replace(/\/$/, '')
  const activeHref = navigationGroups.flatMap((group) => group.items)
    .filter((item) => isItemVisible(item) &&
      (pathname === item.href || pathname.startsWith(`${item.href}/`)))
    .reduce<string | undefined>((selected, item) =>
      !selected || item.href.length > selected.length ? item.href : selected, undefined)

  const renderNavContent = () => (
    <div className="flex h-full flex-col justify-between p-4 sm:p-5">
      {/* Brand Header */}
      <div className="shrink-0 pb-4 border-b border-white/10">
        <div className="flex items-center justify-between px-1">
          <Link
            to={landingPath(currentRole)}
            onClick={onCloseMobile}
            className="flex items-center gap-3 group"
          >
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-white shadow-md transition group-hover:scale-105">
              <StoreIcon className="h-5 w-5" />
            </div>
            {!isCollapsed && (
              <div className="flex flex-col">
                <span className="font-heading text-lg font-bold tracking-tight text-white leading-tight">
                  Retail POS
                </span>
                <span className="text-[11px] uppercase font-bold tracking-widest text-selected/75">
                  {currentRole === 'platform_operator' ? 'Super Admin' : 'Inventory System'}
                </span>
              </div>
            )}
          </Link>

          {/* Close button for mobile/tablet drawer */}
          <button
            type="button"
            onClick={onCloseMobile}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-divider/70 hover:bg-white/10 hover:text-white lg:hidden cursor-pointer"
            aria-label="Close navigation drawer"
          >
            <XIcon className="h-5 w-5" />
          </button>
        </div>

        {/* Active Organization Summary for Mobile & Small Tablet (where header BusinessSwitcher is hidden) */}
        {session?.activeBusiness && (
          <div className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-white/5 px-3 py-2 md:hidden">
            <div className="flex items-center gap-2 min-w-0">
              <BuildingIcon className="h-4 w-4 text-selected/80 shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-white truncate">
                  {session.activeBusiness.businessName}
                </p>
                <p className="text-[10px] text-divider/70 truncate">
                  {ROLE_LABELS[session.activeBusiness.role]} &middot; {session.activeBusiness.currency}
                </p>
              </div>
            </div>
            <Link
              to="/auth/select-tenant"
              onClick={onCloseMobile}
              className="text-[10px] font-semibold text-selected hover:underline shrink-0"
            >
              Switch
            </Link>
          </div>
        )}
      </div>

      {/* Scrollable Navigation Groups */}
      <nav className="flex-1 overflow-y-auto py-4 space-y-6 pr-1">
        {navigationGroups.map((group) => {
          const visibleItems = group.items.filter(isItemVisible)

          if (visibleItems.length === 0) return null

          return (
            <div key={group.title} className="space-y-1.5">
              {!isCollapsed && (
                <p className="px-3 text-xs font-bold uppercase tracking-wider text-divider/65">
                  {group.title}
                </p>
              )}

              <div className="space-y-1">
                {visibleItems.map((item) => {
                  const isActive = item.href === activeHref

                  return (
                    <Link
                      key={item.name}
                      to={item.href}
                      aria-current={isActive ? 'page' : undefined}
                      onClick={onCloseMobile}
                      title={isCollapsed ? item.name : undefined}
                      className={`flex items-center gap-3 rounded-xl px-3 py-3 lg:py-2.5 text-[15px] lg:text-sm font-semibold transition-all ${
                        isActive
                          ? 'bg-primary text-white shadow-xs'
                          : 'text-divider/85 hover:bg-white/5 hover:text-white'
                      }`}
                    >
                      {item.icon}
                      {!isCollapsed && (
                        <div className="flex flex-1 items-center justify-between gap-2 min-w-0">
                          <span className="truncate">{item.name}</span>
                          {item.badge && (
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-bold shrink-0 ${
                                isActive
                                  ? 'bg-white/20 text-white'
                                  : 'bg-white/10 text-divider/85'
                              }`}
                            >
                              {item.badge}
                            </span>
                          )}
                        </div>
                      )}
                    </Link>
                  )
                })}
              </div>
            </div>
          )
        })}
      </nav>

      {/* Bottom Footer Section: User Profile & Direct Logout Action */}
      <div className="shrink-0 pt-3 border-t border-white/10 space-y-2">
        {!isCollapsed && (
          <div className="flex items-center gap-3 px-3 py-2.5 rounded-xl bg-white/5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary font-heading text-sm font-bold text-white shadow-xs">
              {userInitials}
            </div>
            <div className="flex flex-col min-w-0 flex-1">
              <span className="text-sm font-bold text-white truncate">
                {displayName}
              </span>
              <span className="text-xs text-divider/75 truncate">
                {currentRole ? ROLE_LABELS[currentRole] : 'Staff'}
              </span>
            </div>
          </div>
        )}

        <button
          type="button"
          onClick={resetDemoData}
          title="Reset all demo data to initial state"
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-amber-200/90 hover:bg-amber-500/15 hover:text-amber-100 transition cursor-pointer"
        >
          <RefreshCwIcon className="h-4.5 w-4.5 shrink-0" />
          {!isCollapsed && <span>Reset Demo Data</span>}
        </button>

        <button
          type="button"
          onClick={handleLogout}
          title="Sign out of workspace"
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold text-rose-300 hover:bg-rose-500/15 hover:text-rose-100 transition group cursor-pointer"
        >
          <LogOutIcon className="h-4.5 w-4.5 shrink-0 transition-transform group-hover:-translate-x-0.5" />
          {!isCollapsed && <span>Sign Out</span>}
        </button>
      </div>
    </div>
  )

  return (
    <>
      {/* Desktop Persistent Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 bg-sidebar border-r border-white/5 transition-all duration-200 z-40 ${
          isCollapsed ? 'w-20' : 'w-64 xl:w-70'
        }`}
      >
        {renderNavContent()}
      </aside>

      {/* Mobile/Tablet Off-Canvas Drawer */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          {/* Backdrop */}
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity"
            onClick={onCloseMobile}
            aria-hidden="true"
          />

          {/* Drawer Container */}
          <aside className="fixed inset-y-0 left-0 w-72 max-w-[85vw] bg-sidebar text-white shadow-2xl transition-transform duration-200 ease-in-out">
            {renderNavContent()}
          </aside>
        </div>
      )}
    </>
  )
}

export default DashboardSidebar
