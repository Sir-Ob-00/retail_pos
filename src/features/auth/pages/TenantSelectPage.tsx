import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Button } from '../../../shared/ui/Button'
import { ArrowRightIcon, BuildingIcon, StoreIcon } from '../../../shared/ui/icons'
import { AuthCard } from '../components/AuthCard'
import { useAuth } from '../context/useAuth'
import type { BusinessMembership } from '../types'

export function TenantSelectPage() {
  const navigate = useNavigate()
  const { user, session, setActiveTenant, logout } = useAuth()

  // Fallback demo memberships for direct previewing if no user is logged in
  const availableMemberships: BusinessMembership[] =
    user?.memberships && user.memberships.length > 0
      ? user.memberships
      : [
          {
            businessId: 'biz_apex_01',
            businessName: 'Apex Retailers Ghana',
            currency: 'GHS',
            timezone: 'Africa/Accra',
            role: 'business_owner',
            branches: [
              { id: 'br_osu', name: 'Osu Flagship Shop', code: 'OSU-01', isHeadquarters: true },
              { id: 'br_east_legon', name: 'East Legon Branch', code: 'EL-02' },
            ],
          },
          {
            businessId: 'biz_coast_02',
            businessName: 'Coastal Supermarkets',
            currency: 'GHS',
            timezone: 'Africa/Accra',
            role: 'branch_manager',
            branches: [
              { id: 'br_takoradi', name: 'Takoradi Harbour Branch', code: 'TKD-01' },
            ],
          },
        ]

  const [selectedBranches, setSelectedBranches] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {}
    for (const m of availableMemberships) {
      initial[m.businessId] = m.branches[0]?.id || ''
    }
    return initial
  })

  const handleSelectBranch = (businessId: string, branchId: string) => {
    setSelectedBranches((prev) => ({ ...prev, [businessId]: branchId }))
  }

  const handleLaunch = (businessId: string) => {
    const branchId = selectedBranches[businessId]
    setActiveTenant(businessId, branchId)
    navigate('/dashboard')
  }

  const handleLogout = () => {
    logout()
    navigate('/')
  }

  return (
    <AuthCard
      badge="Workspace Selector"
      title="Select your business"
      subtitle="Your account has access to multiple retail organizations. Choose the context you wish to manage."
      topAction={
        <button
          type="button"
          onClick={handleLogout}
          className="text-xs font-semibold text-primary hover:text-primary-hover hover:underline"
        >
          Sign out
        </button>
      }
      footer={
        <p>
          You can switch between authorized businesses or branches anytime from the application header.
        </p>
      }
    >
      <div className="space-y-4">
        {availableMemberships.map((membership) => {
          const isCurrentActive = session?.activeBusiness.businessId === membership.businessId
          const activeBranchId = selectedBranches[membership.businessId] || membership.branches[0]?.id

          return (
            <div
              key={membership.businessId}
              className={`rounded-2xl border p-5 transition-all ${
                isCurrentActive
                  ? 'border-primary/50 bg-selected/20 shadow-xs ring-1 ring-primary/20'
                  : 'border-divider bg-surface hover:border-divider/80 hover:shadow-xs'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-white shadow-xs">
                    <BuildingIcon className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-heading text-base font-bold text-ink">
                      {membership.businessName}
                    </h3>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                      <span className="capitalize font-medium text-primary">
                        {membership.role.replace('_', ' ')}
                      </span>
                      <span>&middot;</span>
                      <span>{membership.currency}</span>
                      <span>&middot;</span>
                      <span>{membership.branches.length} branch(es)</span>
                    </div>
                  </div>
                </div>

                {isCurrentActive && (
                  <span className="shrink-0 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                    Active Session
                  </span>
                )}
              </div>

              {/* Branch selector if multiple branches exist */}
              {membership.branches.length > 1 && (
                <div className="mt-4 border-t border-divider/60 pt-3">
                  <label
                    htmlFor={`branch-select-${membership.businessId}`}
                    className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-ink"
                  >
                    <StoreIcon className="h-3.5 w-3.5 text-ink-muted" />
                    <span>Active Shop Context:</span>
                  </label>
                  <select
                    id={`branch-select-${membership.businessId}`}
                    value={activeBranchId}
                    onChange={(e) =>
                      handleSelectBranch(membership.businessId, e.target.value)
                    }
                    className="h-9 w-full rounded-lg border border-divider bg-surface px-3 text-xs font-medium text-ink transition focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
                  >
                    {membership.branches.map((branch) => (
                      <option key={branch.id} value={branch.id}>
                        {branch.name} ({branch.code}) {branch.isHeadquarters ? '— HQ' : ''}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="mt-4 pt-2">
                <Button
                  type="button"
                  variant={isCurrentActive ? 'primary' : 'secondary'}
                  size="md"
                  fullWidth
                  rightIcon={<ArrowRightIcon className="h-4 w-4" />}
                  onClick={() => handleLaunch(membership.businessId)}
                >
                  Enter {membership.businessName}
                </Button>
              </div>
            </div>
          )
        })}
      </div>
    </AuthCard>
  )
}

export default TenantSelectPage
