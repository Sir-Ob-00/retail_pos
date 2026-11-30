import {
  BellIcon,
  MenuIcon,
  RefreshCwIcon,
  StoreIcon,
} from '../../shared/ui/icons'
import BranchSwitcher from './BranchSwitcher'
import BusinessSwitcher from './BusinessSwitcher'
import UserMenu from './UserMenu'

export interface DashboardHeaderProps {
  onToggleMobileSidebar: () => void
}

export function DashboardHeader({ onToggleMobileSidebar }: DashboardHeaderProps) {
  return (
    <header className="sticky top-0 z-30 flex h-16 w-full items-center justify-between border-b border-divider bg-surface px-4 sm:px-6 shadow-2xs">
      {/* Left: Mobile Navigation Trigger & Active Store Context */}
      <div className="flex items-center gap-3 sm:gap-4">
        {/* Mobile Hamburger Button */}
        <button
          type="button"
          onClick={onToggleMobileSidebar}
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-divider text-ink hover:bg-app focus:outline-none focus:ring-2 focus:ring-primary/20 lg:hidden cursor-pointer"
          aria-label="Toggle navigation drawer"
        >
          <MenuIcon className="h-5 w-5" />
        </button>

        {/* Mobile Brand Mark (shown only on mobile) */}
        <div className="flex items-center gap-2 lg:hidden sm:hidden">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-white shadow-xs">
            <StoreIcon className="h-4.5 w-4.5" />
          </div>
        </div>

        {/* Active Organization & Branch Switchers */}
        <div className="flex items-center gap-2 sm:gap-2.5">
          <BusinessSwitcher />
          <span className="text-divider font-light select-none hidden md:inline">/</span>
          <BranchSwitcher />
        </div>
      </div>

      {/* Right: Sync Status, Notifications & User Menu */}
      <div className="flex items-center gap-2 sm:gap-3">
        {/* Till Sync Health Indicator */}
        <div
          title="Till Synchronisation Status: Online and healthy"
          className="hidden sm:flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800"
        >
          <span className="relative flex h-2 w-2">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-emerald-400 opacity-75" />
            <span className="relative inline-flex rounded-full h-2 w-2 bg-emerald-500" />
          </span>
          <RefreshCwIcon className="h-3 w-3 text-emerald-700" />
          <span className="hidden md:inline">Tills Synced</span>
        </div>

        {/* Notifications Bell */}
        <button
          type="button"
          className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-divider/80 text-ink-muted hover:bg-app hover:text-ink transition focus:outline-none focus:ring-2 focus:ring-primary/20 cursor-pointer"
          aria-label="Notifications"
        >
          <BellIcon className="h-4 w-4" />
          <span className="absolute top-1.5 right-1.5 h-2 w-2 rounded-full bg-primary" />
        </button>

        {/* Divider */}
        <div className="h-6 w-px bg-divider/80 mx-0.5 hidden sm:block" />

        {/* User Menu */}
        <UserMenu />
      </div>
    </header>
  )
}

export default DashboardHeader
