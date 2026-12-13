import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { extractErrorMessage } from '../../../shared/api/httpClient'
import { Alert } from '../../../shared/ui/Alert'
import { Button } from '../../../shared/ui/Button'
import { ArrowRightIcon, BuildingIcon, StoreIcon } from '../../../shared/ui/icons'
import { isMembershipUsable } from '../api/authApi'
import { AuthCard } from '../components/AuthCard'
import { useAuth } from '../context/useAuth'
import { landingPath, ROLE_LABELS } from '../lib/permissions'
import type { BusinessMembership } from '../types'

export function TenantSelectPage() {
  const { session } = useAuth()
  if (!session) return <Navigate to="/" replace />
  if (session.user.passwordChangeRequired) {
    return <Navigate to="/auth/change-password" replace />
  }
  return <TenantWorkspace />
}

function TenantWorkspace() {
  const navigate = useNavigate()
  const { user, session, setActiveTenant, logout } = useAuth()

  const availableMemberships: BusinessMembership[] = user?.memberships ?? []

  const [selectedBranches, setSelectedBranches] = useState<Record<string, string>>(() => {
    const initial: Record<string, string> = {}
    for (const m of availableMemberships) {
      initial[m.businessId] = m.branches[0]?.id || ''
    }
    return initial
  })
  const [switchingBusinessId, setSwitchingBusinessId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const handleSelectBranch = (businessId: string, branchId: string) => {
    setSelectedBranches((prev) => ({ ...prev, [businessId]: branchId }))
  }

  const handleLaunch = async (membership: BusinessMembership) => {
    setError(null)
    setSwitchingBusinessId(membership.businessId)
    try {
      const branchId = selectedBranches[membership.businessId]
      await setActiveTenant(membership.businessId, branchId)
      navigate(landingPath(membership.role), { replace: true })
    } catch (cause) {
      setError(extractErrorMessage(cause, 'Unable to switch workspace context. Please try again.'))
    } finally {
      setSwitchingBusinessId(null)
    }
  }

  const handleLogout = async () => {
    await logout()
    navigate('/', { replace: true })
  }

  return (
    <AuthCard
      badge="Workspace Selector"
      title="Select your business"
      subtitle="Your account has access to multiple retail organizations. Choose the context you wish to manage."
      topAction={
        <button
          type="button"
          onClick={() => void handleLogout()}
          className="text-xs font-semibold text-primary hover:text-primary-hover hover:underline cursor-pointer"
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
        {error && (
          <Alert variant="danger" onDismiss={() => setError(null)}>
            {error}
          </Alert>
        )}

        {availableMemberships.map((membership) => {
          const isCurrentActive = session?.activeBusiness.businessId === membership.businessId
          const activeBranchId = selectedBranches[membership.businessId] || membership.branches[0]?.id
          const isBusy = switchingBusinessId === membership.businessId
          const isUsable = isMembershipUsable(membership)
          const statusLabel =
            membership.businessStatus === 'closed'
              ? 'Closed'
              : membership.businessStatus === 'suspended'
                ? 'Suspended'
                : null

          return (
            <div
              key={membership.businessId}
              className={`rounded-2xl border p-5 transition-all ${
                !isUsable
                  ? 'border-divider bg-app/50 opacity-75'
                  : isCurrentActive
                    ? 'border-primary/50 bg-selected/20 shadow-xs ring-1 ring-primary/20'
                    : 'border-divider bg-surface hover:border-divider/80 hover:shadow-xs'
              }`}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-on-primary shadow-xs">
                    <BuildingIcon className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="font-heading text-base font-bold text-ink">
                      {membership.businessName}
                    </h3>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-ink-muted">
                      <span className="font-medium text-primary">
                        {ROLE_LABELS[membership.role]}
                      </span>
                      <span>&middot;</span>
                      <span>{membership.currency}</span>
                      <span>&middot;</span>
                      <span>
                        {membership.branches.length}{' '}
                        {membership.branches.length === 1 ? 'shop' : 'shops'}
                      </span>
                    </div>
                  </div>
                </div>

                {statusLabel ? (
                  <span className="shrink-0 rounded-full bg-rose-100 px-2.5 py-0.5 text-[10px] font-semibold text-rose-800">
                    {statusLabel}
                  </span>
                ) : isCurrentActive ? (
                  <span className="shrink-0 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                    Active Session
                  </span>
                ) : null}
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
                  variant={isCurrentActive && isUsable ? 'primary' : 'secondary'}
                  size="md"
                  fullWidth
                  isLoading={isBusy}
                  disabled={!isUsable || (switchingBusinessId !== null && !isBusy)}
                  rightIcon={isUsable ? <ArrowRightIcon className="h-4 w-4" /> : undefined}
                  onClick={() => void handleLaunch(membership)}
                >
                  {isUsable ? `Enter ${membership.businessName}` : `Unavailable (${statusLabel})`}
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
