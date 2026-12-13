import { useEffect, type ReactNode } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { useWorkspaceData } from '../../app/context/useWorkspaceData'
import { useAuth } from '../../features/auth/context/useAuth'
import { canVisit, landingPath, ROLE_LABELS } from '../../features/auth/lib/permissions'
import { getVisibleUnreadCount } from '../../features/notifications/data/initialNotifications'
import { useLiveUnreadCount } from '../../features/notifications/lib/useLiveUnreadCount'
import {
  ArrowRightLeftIcon,
  BarChart3Icon,
  BellIcon,
  BoxesIcon,
  BuildingIcon,
  LayoutDashboardIcon,
  LogOutIcon,
  PackageIcon,
  PaletteIcon,
  ReceiptIcon,
  RefreshCwIcon,
  SettingsIcon,
  ShieldCheckIcon,
  ShoppingCartIcon,
  StoreIcon,
  TagIcon,
  UserIcon,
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
  icon: ReactNode
  badge?: string
  badgeTone?: 'alert' | 'muted'
  roles?: string[]
}

interface NavGroup {
  title: string
  items: NavItem[]
}

function ClipboardCheckSvg({ className = 'h-4.5 w-4.5 shrink-0' }: { className?: string }) {
  return (
    <svg fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" aria-hidden="true" className={className}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M9 5H7a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-2M9 5a2 2 0 0 0 2 2h2a2 2 0 0 0 2-2M9 5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2m-6 9 2 2 4-4" />
    </svg>
  )
}

function TruckSvg({ className = 'h-4.5 w-4.5 shrink-0' }: { className?: string }) {
  return (
    <svg fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" aria-hidden="true" className={className}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M8.25 18.75a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m3 0h6m-9 0H3.375a1.125 1.125 0 0 1-1.125-1.125V14.25m17.25 4.5a1.5 1.5 0 0 1-3 0m3 0a1.5 1.5 0 0 0-3 0m3 0h1.125c.621 0 1.129-.504 1.09-1.124a17.902 17.902 0 0 0-3.213-9.193 2.056 2.056 0 0 0-1.58-.86H14.25M16.5 18.75h-2.25m0-11.177v-.958c0-.568-.422-1.048-.987-1.106a48.554 48.554 0 0 0-10.026 0 1.106 1.106 0 0 0-.987 1.106v7.635m12-6.677v6.677m0 4.5v-4.5m0 0h-12" />
    </svg>
  )
}

function WalletSvg({ className = 'h-4.5 w-4.5 shrink-0' }: { className?: string }) {
  return (
    <svg fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" aria-hidden="true" className={className}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M21 12a2.25 2.25 0 0 0-2.25-2.25H15a3 3 0 1 1-6 0H5.25A2.25 2.25 0 0 0 3 12m18 0v6a2.25 2.25 0 0 1-2.25 2.25H5.25A2.25 2.25 0 0 1 3 18v-6m18 0V9M3 12V9m18 0a2.25 2.25 0 0 0-2.25-2.25H5.25A2.25 2.25 0 0 0 3 9m18 0V6a2.25 2.25 0 0 0-2.25-2.25H5.25A2.25 2.25 0 0 0 3 6v3" />
    </svg>
  )
}

function CreditCardSvg({ className = 'h-4.5 w-4.5 shrink-0' }: { className?: string }) {
  return (
    <svg fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" aria-hidden="true" className={className}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M2.25 8.25h19.5M2.25 9h19.5m-16.5 5.25h6m-6 2.25h3m-3.75 3h15a2.25 2.25 0 0 0 2.25-2.25V6.75A2.25 2.25 0 0 0 19.5 4.5h-15a2.25 2.25 0 0 0-2.25 2.25v10.5A2.25 2.25 0 0 0 4.5 19.5Z" />
    </svg>
  )
}

function IdBadgeSvg({ className = 'h-4.5 w-4.5 shrink-0' }: { className?: string }) {
  return (
    <svg fill="none" viewBox="0 0 24 24" strokeWidth={1.75} stroke="currentColor" aria-hidden="true" className={className}>
      <path strokeLinecap="round" strokeLinejoin="round" d="M15 9h3.75M15 12h3.75M15 15h3.75M4.5 19.5h15a2.25 2.25 0 0 0 2.25-2.25V6.75A2.25 2.25 0 0 0 19.5 4.5h-15a2.25 2.25 0 0 0-2.25 2.25v10.5A2.25 2.25 0 0 0 4.5 19.5Zm6-10.125a1.875 1.875 0 1 1-3.75 0 1.875 1.875 0 0 1 3.75 0Zm1.294 6.336a6.721 6.721 0 0 1-3.17.789 6.721 6.721 0 0 1-3.168-.789 3.376 3.376 0 0 1 6.338 0Z" />
    </svg>
  )
}

function SidebarToggleSvg({
  collapsed,
  className = 'h-4 w-4',
}: {
  collapsed: boolean
  className?: string
}) {
  return (
    <svg fill="none" viewBox="0 0 24 24" strokeWidth={1.8} stroke="currentColor" aria-hidden="true" className={className}>
      {collapsed ? (
        <path strokeLinecap="round" strokeLinejoin="round" d="m8.25 4.5 7.5 7.5-7.5 7.5" />
      ) : (
        <path strokeLinecap="round" strokeLinejoin="round" d="M15.75 19.5 8.25 12l7.5-7.5" />
      )}
    </svg>
  )
}

export function DashboardSidebar({
  isMobileOpen,
  onCloseMobile,
  isCollapsed = false,
  onToggleCollapse,
}: DashboardSidebarProps) {
  const location = useLocation()
  const navigate = useNavigate()
  const { session, logout } = useAuth()
  const {
    branches: wsBranches = [],
    planMaxShops,
    exceptions = [],
    securityAlerts = [],
    notifications = [],
    notificationSettings,
  } = useWorkspaceData()

  const currentRole = session?.activeBusiness.role
  const activeBranchCount = wsBranches.filter((b) => b.status === 'Active').length
  const shopQuotaBadge =
    typeof planMaxShops === 'number' && planMaxShops > 0
      ? `${activeBranchCount}/${planMaxShops}`
      : undefined
  const openExceptionsCount = exceptions.filter(
    (e) => e.status === 'Open' || e.status === 'Under Review',
  ).length
  const openSecurityCount = securityAlerts.filter(
    (a) => a.status === 'Open' || a.status === 'Investigating',
  ).length
  const prefList = notificationSettings?.preferences ?? []
  const livePlatformUnread = useLiveUnreadCount(
    session?.token,
    currentRole === 'platform_operator' ? { kind: 'superadmin' } : null,
  )
  const unreadPlatformNotifications = livePlatformUnread ?? 0
  const unreadMerchantNotifications = getVisibleUnreadCount(
    notifications,
    'merchant',
    currentRole,
    prefList,
  )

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
            title: 'Tenants',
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
                name: 'Admin & Staff',
                href: '/platform/users',
                icon: <IdBadgeSvg />,
              },
            ],
          },
          {
            title: 'Billing',
            items: [
              {
                name: 'Transactions',
                href: '/platform/transactions',
                icon: <WalletSvg />,
              },
              {
                name: 'Subscriptions',
                href: '/platform/subscriptions',
                icon: <CreditCardSvg />,
              },
              {
                name: 'Plans & Pricing',
                href: '/platform/plans',
                icon: <TagIcon className="h-4.5 w-4.5 shrink-0" />,
              },
            ],
          },
          {
            title: 'Operations',
            items: [
              {
                name: 'Notifications',
                href: '/platform/notifications',
                icon: <BellIcon className="h-4.5 w-4.5 shrink-0" />,
                badge:
                  unreadPlatformNotifications > 0 ? String(unreadPlatformNotifications) : undefined,
                badgeTone: 'alert',
              },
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
                badgeTone: 'alert',
              },
              {
                name: 'Audit Logs',
                href: '/audit',
                icon: <ClipboardCheckSvg />,
                badge: openExceptionsCount > 0 ? String(openExceptionsCount) : undefined,
                badgeTone: 'alert',
              },
              {
                name: 'System & Backups',
                href: '/platform/system',
                icon: <SettingsIcon className="h-4.5 w-4.5 shrink-0" />,
              },
              {
                name: 'Custom UI Design',
                href: '/platform/system?tab=theme',
                icon: <PaletteIcon className="h-4.5 w-4.5 shrink-0" />,
              },
              {
                name: 'My Profile',
                href: '/profile',
                icon: <UserIcon className="h-4.5 w-4.5 shrink-0" />,
              },
            ],
          },
        ]
      : [
          {
            title: 'Main',
            items: [
              {
                name: 'Dashboard',
                href: '/dashboard',
                icon: <LayoutDashboardIcon className="h-4.5 w-4.5 shrink-0" />,
                roles: ['business_owner', 'branch_manager'],
              },
              {
                name: 'Point of Sale',
                href: '/pos',
                icon: <ShoppingCartIcon className="h-4.5 w-4.5 shrink-0" />,
                badge: 'POS',
                badgeTone: 'muted',
              },
              {
                name: 'Sales & Receipts',
                href: '/sales',
                icon: <ReceiptIcon className="h-4.5 w-4.5 shrink-0" />,
              },
              {
                name: 'Shifts',
                href: '/shifts',
                icon: <WalletSvg />,
                roles: ['business_owner', 'branch_manager', 'sales_person', 'cashier'],
              },
              {
                name: 'Tills',
                href: '/tills',
                icon: <CreditCardSvg />,
                roles: ['business_owner', 'branch_manager'],
              },
              {
                name: 'Customers',
                href: '/customers',
                icon: <UsersIcon className="h-4.5 w-4.5 shrink-0" />,
                roles: ['business_owner', 'sales_person', 'branch_manager'],
              },
            ],
          },
          {
            title: 'Catalogue',
            items: [
              {
                name: 'Products',
                href: '/catalogue',
                icon: <PackageIcon className="h-4.5 w-4.5 shrink-0" />,
                roles: ['business_owner', 'sales_person', 'branch_manager', 'stockkeeper'],
              },
              {
                name: 'Categories',
                href: '/catalogue/categories',
                icon: <TagIcon className="h-4.5 w-4.5 shrink-0" />,
                roles: ['business_owner', 'sales_person', 'branch_manager', 'stockkeeper'],
              },
            ],
          },
          {
            title: 'Inventory',
            items: [
              {
                name: 'Stock Levels',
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
                name: 'Stock Counts',
                href: '/inventory/counts',
                icon: <ClipboardCheckSvg />,
                roles: ['business_owner', 'branch_manager', 'sales_person', 'stockkeeper'],
              },
              {
                name: 'Approvals',
                href: '/approvals',
                icon: <ShieldCheckIcon className="h-4.5 w-4.5 shrink-0" />,
              },
              {
                name: 'Suppliers',
                href: '/suppliers',
                icon: <TruckSvg />,
                roles: ['business_owner', 'sales_person', 'branch_manager', 'stockkeeper'],
              },
            ],
          },
          {
            title: 'Finance & Insights',
            items: [
              {
                name: 'Reports',
                href: '/reports',
                icon: <BarChart3Icon className="h-4.5 w-4.5 shrink-0" />,
                roles: ['business_owner', 'branch_manager'],
              },
              {
                name: 'Expenses',
                href: '/expenses',
                icon: <WalletSvg />,
                roles: ['business_owner', 'branch_manager'],
              },
              {
                name: 'Audit & Exceptions',
                href: '/audit',
                icon: <ShieldCheckIcon className="h-4.5 w-4.5 shrink-0" />,
                roles: ['business_owner', 'branch_manager'],
                badge: openExceptionsCount > 0 ? String(openExceptionsCount) : undefined,
                badgeTone: 'alert',
              },
            ],
          },
          {
            title: 'Workspace',
            items: [
              {
                name: 'Notifications',
                href: '/notifications',
                icon: <BellIcon className="h-4.5 w-4.5 shrink-0" />,
                badge:
                  unreadMerchantNotifications > 0 ? String(unreadMerchantNotifications) : undefined,
                badgeTone: 'alert',
              },
              {
                name: 'Shops & Branches',
                href: '/branches',
                icon: <StoreIcon className="h-4.5 w-4.5 shrink-0" />,
                roles: ['business_owner'],
                badge: shopQuotaBadge,
                badgeTone: 'muted',
              },
              {
                name: 'Staff & Roles',
                href: '/staff',
                icon: <IdBadgeSvg />,
                roles: ['business_owner'],
              },
              {
                name: 'Subscription',
                href: '/subscriptions',
                icon: <CreditCardSvg />,
                roles: ['business_owner'],
              },
              {
                name: 'Settings',
                href: '/settings',
                icon: <SettingsIcon className="h-4.5 w-4.5 shrink-0" />,
                roles: ['business_owner'],
              },
              {
                name: 'My Profile',
                href: '/profile',
                icon: <UserIcon className="h-4.5 w-4.5 shrink-0" />,
              },
            ],
          },
        ]

  const isItemVisible = (item: NavItem) => {
    const itemPath = item.href.split('?')[0]
    return (
      canVisit(currentRole, itemPath) &&
      (!item.roles || (currentRole ? item.roles.includes(currentRole) : false))
    )
  }

  const pathname = location.pathname.replace(/\/$/, '')
  const fullPath = `${pathname}${location.search}`
  const activeHref = navigationGroups
    .flatMap((group) => group.items)
    .filter((item) => {
      if (!isItemVisible(item)) return false
      if (item.href.includes('?')) return fullPath === item.href
      return pathname === item.href || pathname.startsWith(`${item.href}/`)
    })
    .reduce<string | undefined>(
      (selected, item) => (!selected || item.href.length > selected.length ? item.href : selected),
      undefined,
    )

  const renderNavContent = (compact: boolean) => (
    <div className={`flex h-full flex-col justify-between ${compact ? 'px-2.5 py-4' : 'px-4 py-4'}`}>
      {/* Brand Header */}
      <div className="shrink-0 pb-4 border-b border-white/10">
        <div
          className={`flex items-center ${
            compact ? 'flex-col gap-2.5' : 'justify-between gap-2 px-1'
          }`}
        >
          <Link
            to={landingPath(currentRole)}
            onClick={onCloseMobile}
            title={compact ? 'Retail POS' : undefined}
            className="flex items-center gap-3 group min-w-0"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-on-primary shadow-sm transition group-hover:scale-105">
              <StoreIcon className="h-5 w-5" />
            </div>
            {!compact && (
              <div className="flex flex-col min-w-0">
                <span className="font-heading text-lg font-bold tracking-tight text-white leading-tight truncate">
                  Retail POS
                </span>
                <span className="text-[11px] uppercase font-bold tracking-[0.12em] text-white/55 truncate">
                  {currentRole === 'platform_operator' ? 'Super Admin' : 'Retail & Stock'}
                </span>
              </div>
            )}
          </Link>

          {/* Desktop collapse/expand toggle */}
          {onToggleCollapse && (
            <button
              type="button"
              onClick={onToggleCollapse}
              title={compact ? 'Expand sidebar' : 'Collapse sidebar'}
              aria-label={compact ? 'Expand sidebar' : 'Collapse sidebar'}
              className="hidden lg:inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white/55 hover:bg-white/10 hover:text-white transition cursor-pointer"
            >
              <SidebarToggleSvg collapsed={compact} />
            </button>
          )}

          {/* Mobile/tablet drawer close */}
          <button
            type="button"
            onClick={onCloseMobile}
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-white/65 hover:bg-white/10 hover:text-white lg:hidden cursor-pointer"
            aria-label="Close navigation drawer"
          >
            <XIcon className="h-4.5 w-4.5" />
          </button>
        </div>

        {/* Active Organization Summary on Mobile */}
        {!compact && session?.activeBusiness && (
          <div className="mt-3 flex items-center justify-between gap-2 rounded-xl bg-white/6 px-3 py-2 md:hidden">
            <div className="flex items-center gap-2 min-w-0">
              <BuildingIcon className="h-4 w-4 text-white/70 shrink-0" />
              <div className="min-w-0">
                <p className="text-xs font-bold text-white truncate">
                  {session.activeBusiness.businessName}
                </p>
                <p className="text-[10px] text-white/60 truncate">
                  {ROLE_LABELS[session.activeBusiness.role]} &middot;{' '}
                  {session.activeBusiness.currency}
                </p>
              </div>
            </div>
            <Link
              to="/auth/select-tenant"
              onClick={onCloseMobile}
              className="text-[10px] font-semibold text-white hover:underline shrink-0"
            >
              Switch
            </Link>
          </div>
        )}
      </div>

      {/* Scrollable Navigation Groups */}
      <nav
        aria-label="Primary navigation"
        className="flex-1 overflow-y-auto py-4 space-y-4 pr-0.5"
      >
        {navigationGroups.map((group) => {
          const visibleItems = group.items.filter(isItemVisible)
          if (visibleItems.length === 0) return null

          return (
            <div
              key={group.title}
              className="pt-3.5 border-t border-white/8 first:pt-0 first:border-t-0"
            >
              {!compact && (
                <p className="px-3 mb-2 text-[11px] font-bold uppercase tracking-[0.12em] text-white/50">
                  {group.title}
                </p>
              )}

              <div className="space-y-1">
                {visibleItems.map((item) => {
                  const isActive = item.href === activeHref
                  const isAlertBadge = item.badgeTone === 'alert'

                  return (
                    <Link
                      key={item.href}
                      to={item.href}
                      aria-current={isActive ? 'page' : undefined}
                      onClick={onCloseMobile}
                      title={compact ? item.name : undefined}
                      className={`relative flex items-center rounded-xl transition-colors ${
                        compact
                          ? 'justify-center h-10 w-full px-0'
                          : 'gap-3 px-3 py-2.5 text-[15px] lg:text-sm font-medium'
                      } ${
                        isActive
                          ? 'bg-primary text-on-primary font-semibold shadow-2xs'
                          : 'text-white/80 hover:bg-white/8 hover:text-white'
                      }`}
                    >
                      {item.icon}

                      {compact && item.badge && isAlertBadge && (
                        <span
                          className="absolute top-1.5 right-2 h-2 w-2 rounded-full bg-rose-500 ring-2 ring-sidebar"
                          aria-hidden="true"
                        />
                      )}

                      {!compact && (
                        <div className="flex flex-1 items-center justify-between gap-2 min-w-0">
                          <span className="truncate">{item.name}</span>
                          {item.badge && (
                            <span
                              className={`rounded-full px-2 py-0.5 text-[11px] font-bold leading-none shrink-0 tabular-nums ${
                                isActive
                                  ? 'bg-white/20 text-on-primary'
                                  : isAlertBadge
                                    ? 'bg-rose-500/90 text-white'
                                    : 'bg-white/10 text-white/75'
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

      {/* Bottom Footer: Sign Out */}
      <div className="shrink-0 pt-3 border-t border-white/10">
        <button
          type="button"
          onClick={handleLogout}
          title="Sign out of workspace"
          aria-label="Sign out"
          className={`flex w-full items-center rounded-xl text-sm font-semibold text-rose-300 hover:bg-rose-500/15 hover:text-rose-100 transition group cursor-pointer ${
            compact ? 'justify-center h-10 px-0' : 'gap-3 px-3 py-2.5'
          }`}
        >
          <LogOutIcon className="h-4.5 w-4.5 shrink-0 transition-transform group-hover:-translate-x-0.5" />
          {!compact && <span>Sign Out</span>}
        </button>
      </div>
    </div>
  )

  return (
    <>
      {/* Desktop Persistent Sidebar */}
      <aside
        className={`hidden lg:flex flex-col shrink-0 bg-sidebar border-r border-white/5 transition-all duration-200 z-40 ${
          isCollapsed ? 'w-20' : 'w-68 xl:w-72'
        }`}
      >
        {renderNavContent(isCollapsed)}
      </aside>

      {/* Mobile/Tablet Off-Canvas Drawer */}
      {isMobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-xs transition-opacity"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <aside className="fixed inset-y-0 left-0 w-76 max-w-[85vw] bg-sidebar text-white shadow-2xl transition-transform duration-200 ease-in-out">
            {renderNavContent(false)}
          </aside>
        </div>
      )}
    </>
  )
}

export default DashboardSidebar
