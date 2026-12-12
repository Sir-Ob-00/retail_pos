import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { isMembershipUsable } from '../../features/auth/api/authApi'
import { useAuth } from '../../features/auth/context/useAuth'
import { BuildingIcon, CheckIcon, ChevronDownIcon } from '../../shared/ui/icons'

export function BusinessSwitcher() {
  const { session, user, setActiveTenant } = useAuth()
  const [isOpen, setIsOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  const activeBusiness = session?.activeBusiness
  const memberships = user?.memberships || []
  const hasMultipleOrganizations = memberships.length > 1

  // Close when clicking outside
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

  if (!activeBusiness) return null

  const handleSelectBusiness = async (businessId: string) => {
    setIsOpen(false)
    try {
      await setActiveTenant(businessId)
    } catch {
      // Context switch error handled by caller/API boundary.
    }
  }

  return (
    <div className="relative hidden md:block" ref={menuRef}>
      <button
        type="button"
        disabled={!hasMultipleOrganizations}
        onClick={() => hasMultipleOrganizations && setIsOpen((prev) => !prev)}
        className={`flex items-center gap-2 rounded-xl border border-divider/90 bg-surface px-3 py-1.5 text-left transition-all ${
          hasMultipleOrganizations
            ? 'cursor-pointer hover:border-primary/50 hover:bg-selected/20 focus:outline-none focus:ring-2 focus:ring-primary/20'
            : 'cursor-default'
        }`}
        aria-expanded={isOpen}
      >
        <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10 text-primary">
          <BuildingIcon className="h-4 w-4" />
        </div>

        <div className="flex flex-col">
          <span className="text-xs font-bold text-ink max-w-[120px] lg:max-w-[160px] truncate">
            {activeBusiness.businessName}
          </span>
          <span className="text-[10px] text-ink-muted capitalize">
            {activeBusiness.role.replace('_', ' ')} &middot; {activeBusiness.currency}
          </span>
        </div>

        {hasMultipleOrganizations && (
          <ChevronDownIcon
            className={`h-3.5 w-3.5 text-ink-muted transition-transform duration-150 ${
              isOpen ? 'rotate-180' : ''
            }`}
          />
        )}
      </button>

      {/* Multiple Organizations Dropdown */}
      {isOpen && (
        <div className="absolute left-0 mt-2 w-64 max-w-[calc(100vw-2rem)] rounded-2xl border border-divider bg-surface p-2 shadow-lg ring-1 ring-black/5 z-50">
          <div className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
            Retail Organizations
          </div>

          <div className="space-y-1">
            {memberships.map((membership) => {
              const isSelected = membership.businessId === activeBusiness.businessId
              const isUsable = isMembershipUsable(membership)
              return (
                <button
                  key={membership.businessId}
                  type="button"
                  disabled={!isUsable}
                  onClick={() => isUsable && void handleSelectBusiness(membership.businessId)}
                  className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs transition ${
                    !isUsable
                      ? 'cursor-not-allowed opacity-55 text-ink-muted'
                      : isSelected
                        ? 'bg-selected text-primary font-bold'
                        : 'text-ink hover:bg-app hover:text-ink'
                  }`}
                >
                  <div className="flex flex-col">
                    <span>{membership.businessName}</span>
                    <span className="text-[10px] text-ink-muted capitalize">
                      {membership.role.replace('_', ' ')}
                      {!isUsable && membership.businessStatus ? ` · ${membership.businessStatus}` : ''}
                    </span>
                  </div>

                  {isSelected && <CheckIcon className="h-4 w-4 text-primary shrink-0" />}
                </button>
              )
            })}
          </div>

          <div className="mt-2 border-t border-divider/60 pt-2 px-1">
            <Link
              to="/auth/select-tenant"
              onClick={() => setIsOpen(false)}
              className="block rounded-lg py-1 text-center text-xs font-semibold text-primary hover:underline"
            >
              Manage Businesses &rarr;
            </Link>
          </div>
        </div>
      )}
    </div>
  )
}

export default BusinessSwitcher
