import {
  BellIcon,
  MenuIcon,
} from '../../shared/ui/icons'
import { Link } from 'react-router'
import { useAuth } from '../../features/auth/context/useAuth'
import { useSyncDemo } from '../../features/demo/sync/useSyncDemo'
import { pendingEvent } from '../../features/demo/sync/engine'
import BranchSwitcher from './BranchSwitcher'
import BusinessSwitcher from './BusinessSwitcher'
import UserMenu from './UserMenu'

export interface DashboardHeaderProps {
  onToggleMobileSidebar: () => void
}

export function DashboardHeader({ onToggleMobileSidebar }: DashboardHeaderProps) {
  const { session } = useAuth()
  const isSuperAdmin = session?.activeBusiness.role === 'platform_operator'
  const { till, state, persistenceError } = useSyncDemo()
  const pending = state.outbox.filter((e) => e.tillCode === till?.code && pendingEvent(e)).length
  const review = state.outbox.filter((e) => e.tillCode === till?.code && e.status === 'review').length
  const status = persistenceError ? 'Storage blocked' : till?.revoked ? 'Till revoked' : till?.connection === 'error' ? 'Server unavailable' : till?.connection !== 'online' ? till?.connection : pending ? `${pending} queued` : review ? `${review} to review` : 'Till synced'
  return (
    <header className="sticky top-0 z-30 flex h-14 sm:h-16 w-full items-center justify-between gap-2 border-b border-divider bg-surface px-3 sm:px-6 shadow-2xs">
      {/* Left: Mobile/Tablet Navigation Trigger & Active Store Context */}
      <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
        {/* Mobile/Tablet Hamburger Button */}
        <button
          type="button"
          onClick={onToggleMobileSidebar}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-divider text-ink hover:bg-app focus:outline-none focus:ring-2 focus:ring-primary/20 lg:hidden cursor-pointer"
          aria-label="Toggle navigation drawer"
        >
          <MenuIcon className="h-5 w-5" />
        </button>

        {/* Active Organization & Branch Switchers (or Platform Control Center header for Super Admin) */}
        {isSuperAdmin ? (
          <div className="flex items-center gap-2 min-w-0">
            <span className="inline-flex items-center rounded-lg bg-selected/60 border border-primary/20 px-2.5 py-1 text-xs font-bold text-primary">
              POS Control Center
            </span>
            <span className="hidden sm:inline text-xs text-ink-muted truncate">
              Super Admin Console
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-2 sm:gap-2.5 min-w-0">
            <BusinessSwitcher />
            <span className="text-divider font-light select-none hidden md:inline shrink-0">/</span>
            <BranchSwitcher />
          </div>
        )}
      </div>

      {/* Right: Sync Status, Notifications & User Menu */}
      <div className="flex items-center gap-1.5 sm:gap-3 shrink-0">
        {/* Till Sync Health Indicator (company roles only) */}
        {!isSuperAdmin && till && <Link to="/sync" title="View saved queue and sync status" className="rounded-xl border border-divider bg-app px-2 py-1.5 text-xs font-semibold capitalize">{status}</Link>}

        {/* Notifications Bell */}
        <Link
          to={isSuperAdmin ? '/platform/announcements' : '/approvals'}
          className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-divider/80 text-ink-muted hover:bg-app hover:text-ink transition focus:outline-none focus:ring-2 focus:ring-primary/20"
          aria-label="Notifications"
        >
          <BellIcon className="h-4 w-4" />
          <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-primary" />
        </Link>

        {/* Divider */}
        <div className="h-6 w-px bg-divider/80 mx-0.5 hidden sm:block" />

        {/* User Menu */}
        <UserMenu />
      </div>
    </header>
  )
}

export default DashboardHeader
