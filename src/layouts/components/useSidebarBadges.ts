import { useEffect, useState } from 'react'
import { listSecurityAlerts } from '../../features/platform/api/platformSecurityApi'
import { listSyncExceptions } from '../../features/pos/api/tillsAndShiftsApi'
import { getBusinessEntitlements } from '../../features/settings/api/businessBillingApi'

export interface SidebarBadges {
  /** "used/limit" branches for owners, from the entitlements endpoint. */
  shopQuota?: string
  /** Open + investigating offline-selling exceptions for the active business. */
  openExceptions: number
  /** Open + investigating platform security alerts (super admin). */
  openSecurityAlerts: number
}

const countLabel = (items: number, hasMore: boolean) => (hasMore ? Math.max(items, 100) : items)

/** Badge counts for the sidebar. Failures leave the badge empty instead of blocking navigation. */
export function useSidebarBadges(
  token: string | undefined,
  role: string | undefined,
  businessId: string | undefined,
): SidebarBadges {
  const [badges, setBadges] = useState<SidebarBadges>({ openExceptions: 0, openSecurityAlerts: 0 })

  useEffect(() => {
    if (!token || !role) return
    const controller = new AbortController()
    const signal = controller.signal
    const ignore = () => undefined

    if (role === 'platform_operator') {
      Promise.all([
        listSecurityAlerts(token, { status: 'open', limit: 100, signal }),
        listSecurityAlerts(token, { status: 'investigating', limit: 100, signal }),
      ])
        .then(([open, investigating]) =>
          setBadges((prev) => ({
            ...prev,
            openSecurityAlerts:
              countLabel(open.items.length, open.hasMore) +
              countLabel(investigating.items.length, investigating.hasMore),
          })),
        )
        .catch(ignore)
      return () => controller.abort()
    }

    if (!businessId) return
    if (role === 'business_owner') {
      getBusinessEntitlements(token, businessId, signal)
        .then((ent) =>
          setBadges((prev) => ({
            ...prev,
            shopQuota: ent.limits.branches > 0 ? `${ent.usage.branches}/${ent.limits.branches}` : undefined,
          })),
        )
        .catch(ignore)
    }
    if (role === 'business_owner' || role === 'branch_manager') {
      Promise.all([
        listSyncExceptions(token, businessId, { status: 'open', limit: 100, signal }),
        listSyncExceptions(token, businessId, { status: 'investigating', limit: 100, signal }),
      ])
        .then(([open, investigating]) =>
          setBadges((prev) => ({
            ...prev,
            openExceptions:
              countLabel(open.exceptions.length, open.hasMore) +
              countLabel(investigating.exceptions.length, investigating.hasMore),
          })),
        )
        .catch(ignore)
    }
    return () => controller.abort()
  }, [token, role, businessId])

  return badges
}
