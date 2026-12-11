import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../../features/auth/context/useAuth'
import { CheckIcon, ChevronDownIcon, StoreIcon } from '../../shared/ui/icons'

export function BranchSwitcher() {
  const { session, setActiveTenant } = useAuth()
  const [isOpen, setIsOpen] = useState(false)
  const menuRef = useRef<HTMLDivElement>(null)

  const activeBusiness = session?.activeBusiness
  const activeBranch = session?.activeBranch
  const branches = activeBusiness?.branches || []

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

  // Close on Escape key
  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setIsOpen(false)
      }
    }
    if (isOpen) {
      document.addEventListener('keydown', handleKeyDown)
    }
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [isOpen])

  if (!activeBranch) {
    return null
  }

  const handleSelectBranch = async (branchId: string) => {
    if (!activeBusiness) return
    setIsOpen(false)
    try {
      await setActiveTenant(activeBusiness.businessId, branchId)
    } catch {
      // Context switch error handled by caller/API boundary.
    }
  }

  const hasMultipleBranches = branches.length > 1

  return (
    <div className="relative min-w-0" ref={menuRef}>
      <button
        type="button"
        disabled={!hasMultipleBranches}
        onClick={() => hasMultipleBranches && setIsOpen((prev) => !prev)}
        className={`flex items-center gap-1.5 sm:gap-2 rounded-xl border border-divider/90 bg-surface px-2 py-1 sm:px-3 sm:py-1.5 text-left transition-all max-w-full ${
          hasMultipleBranches
            ? 'cursor-pointer hover:border-primary/50 hover:bg-selected/20 focus:outline-none focus:ring-2 focus:ring-primary/20'
            : 'cursor-default'
        }`}
        aria-expanded={isOpen}
        aria-haspopup="listbox"
      >
        <div className="flex h-6 w-6 sm:h-7 sm:w-7 shrink-0 items-center justify-center rounded-lg bg-selected text-primary">
          <StoreIcon className="h-3.5 w-3.5 sm:h-4 sm:w-4" />
        </div>

        <div className="flex flex-col min-w-0">
          <div className="flex items-center gap-1 sm:gap-1.5">
            <span className="text-xs font-bold text-ink max-w-[100px] min-[380px]:max-w-[130px] sm:max-w-[180px] truncate">
              {activeBranch.name}
            </span>
            {activeBranch.isHeadquarters && (
              <span className="hidden min-[380px]:inline rounded bg-primary/10 px-1 py-0.2 text-[9px] font-bold uppercase tracking-wider text-primary shrink-0">
                HQ
              </span>
            )}
          </div>
          <span className="text-[10px] text-ink-muted truncate">
            Branch: {activeBranch.code}
          </span>
        </div>

        {hasMultipleBranches && (
          <ChevronDownIcon
            className={`h-3.5 w-3.5 shrink-0 text-ink-muted transition-transform duration-150 ${
              isOpen ? 'rotate-180' : ''
            }`}
          />
        )}
      </button>

      {/* Dropdown Menu */}
      {isOpen && (
        <div
          role="listbox"
          className="absolute left-0 mt-2 w-64 max-w-[calc(100vw-2rem)] rounded-2xl border border-divider bg-surface p-2 shadow-lg ring-1 ring-black/5 z-50 animate-in fade-in-50 zoom-in-95 duration-100"
        >
          <div className="px-2.5 py-1.5 text-[10px] font-semibold uppercase tracking-wider text-ink-muted">
            Switch Active Branch
          </div>

          <div className="space-y-1">
            {branches.map((branch) => {
              const isSelected = branch.id === activeBranch.id
              return (
                <button
                  key={branch.id}
                  type="button"
                  onClick={() => handleSelectBranch(branch.id)}
                  className={`flex w-full items-center justify-between rounded-xl px-2.5 py-2 text-left text-xs transition ${
                    isSelected
                      ? 'bg-selected text-primary font-bold'
                      : 'text-ink hover:bg-app hover:text-ink'
                  }`}
                >
                  <div className="flex flex-col">
                    <div className="flex items-center gap-1.5">
                      <span>{branch.name}</span>
                      {branch.isHeadquarters && (
                        <span className="rounded bg-primary/15 px-1 text-[9px] font-semibold uppercase text-primary">
                          HQ
                        </span>
                      )}
                    </div>
                    <span className="text-[10px] text-ink-muted">{branch.code}</span>
                  </div>

                  {isSelected && <CheckIcon className="h-4 w-4 text-primary shrink-0" />}
                </button>
              )
            })}
          </div>

          <div className="mt-2 border-t border-divider/60 pt-2 px-1">
            <span className="text-[11px] text-ink-muted block text-center">
              Stock &amp; sales are scoped to this branch.
            </span>
          </div>
        </div>
      )}
    </div>
  )
}

export default BranchSwitcher
