import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useAuth } from '../../features/auth/context/useAuth'
import { can, ROLE_LABELS } from '../../features/auth/lib/permissions'
import {
  BuildingIcon,
  ChevronDownIcon,
  LogOutIcon,
  SettingsIcon,
  ShieldCheckIcon,
  UserIcon,
} from '../../shared/ui/icons'

export function UserMenu() {
  const navigate = useNavigate()
  const { user, session, logout } = useAuth()
  const [isOpen, setIsOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) {
        setIsOpen(false)
      }
    }
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside)
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside)
    }
  }, [isOpen])

  const handleSignOut = () => {
    logout()
    navigate('/')
  }

  const displayName = user?.fullName || 'Retail Staff'
  const initials = displayName
    .split(' ')
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

  const roleLabel = session ? ROLE_LABELS[session.activeBusiness.role] : 'Staff'

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="flex items-center gap-2.5 rounded-full p-1 transition hover:bg-selected/30 focus:outline-none focus:ring-2 focus:ring-primary/20"
        aria-expanded={isOpen}
      >
        <div className="relative flex h-9 w-9 items-center justify-center rounded-full bg-primary font-heading text-xs font-bold text-white shadow-xs">
          {initials}
          <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full border-2 border-surface bg-emerald-500" />
        </div>

        <div className="hidden lg:flex flex-col text-left">
          <span className="text-xs font-bold text-ink leading-tight max-w-[130px] truncate">
            {displayName}
          </span>
          <span className="text-[10px] font-medium text-ink-muted capitalize">
            {roleLabel}
          </span>
        </div>

        <ChevronDownIcon
          className={`hidden lg:block h-3.5 w-3.5 text-ink-muted transition-transform duration-150 ${
            isOpen ? 'rotate-180' : ''
          }`}
        />
      </button>

      {/* User Popover Menu */}
      {isOpen && (
        <div className="absolute right-0 mt-2 w-64 max-w-[calc(100vw-2rem)] rounded-2xl border border-divider bg-surface p-2 shadow-xl ring-1 ring-black/5 z-50 animate-in fade-in-50 zoom-in-95 duration-100">
          {/* User Details Header */}
          <div className="border-b border-divider/70 px-3 py-2.5">
            <p className="text-xs font-bold text-ink truncate">{displayName}</p>
            <p className="text-[11px] text-ink-muted truncate">{user?.email}</p>
            <div className="mt-2 flex items-center gap-1.5">
              <span className="inline-flex items-center rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-primary">
                {roleLabel}
              </span>
              {session?.activeBusiness.currency && (
                <span className="text-[10px] text-ink-muted">
                  Currency: <strong>{session.activeBusiness.currency}</strong>
                </span>
              )}
            </div>
          </div>

          {/* Menu Options */}
          <div className="py-1 space-y-0.5 text-xs">
            <Link
              to="/auth/select-tenant"
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-ink hover:bg-app transition font-medium"
            >
              <BuildingIcon className="h-4 w-4 text-primary" />
              <span>Switch Organization</span>
            </Link>

            <Link
              to="/dashboard"
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-ink hover:bg-app transition font-medium"
            >
              <UserIcon className="h-4 w-4 text-primary" />
              <span>Profile &amp; Account</span>
            </Link>

            <Link to="/demo/roles" onClick={() => setIsOpen(false)} className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-ink hover:bg-app font-medium"><UserIcon className="h-4 w-4 text-primary" />Explore Demo Roles</Link>
            {can(session?.activeBusiness.role, 'business.admin') && <Link
              to="/settings"
              onClick={() => setIsOpen(false)}
              className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-ink hover:bg-app transition font-medium"
            >
              <SettingsIcon className="h-4 w-4 text-primary" />
              <span>Business Settings</span>
            </Link>}

            <div className="border-t border-divider/60 my-1" />

            <div className="px-3 py-1 flex items-center gap-1.5 text-[10px] text-ink-muted">
              <ShieldCheckIcon className="h-3 w-3 text-emerald-600" />
              <span>Demo session &middot; Role preview</span>
            </div>

            <button
              type="button"
              onClick={handleSignOut}
              className="flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-danger-ink hover:bg-danger-surface transition font-semibold"
            >
              <LogOutIcon className="h-4 w-4" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export default UserMenu
