import type { SubscriptionPlan, SubscriptionState, SubscriptionStatus } from '../../../app/context/workspaceDataDef'

const DAY = 24 * 60 * 60 * 1000

export function advanceSubscription(subscription: SubscriptionState, now = Date.now()): SubscriptionState {
  let next = subscription
  const trialEnd = Date.parse(subscription.trialEndsAt)
  if (subscription.status === 'Trial' && trialEnd <= now) {
    next = { ...subscription, status: 'Past Due', graceEndsAt: new Date(trialEnd + 7 * DAY).toISOString(), statusReason: 'Trial ended; payment is due.' }
  }
  if ((next.status === 'Past Due' || next.status === 'Grace Period') && Date.parse(next.graceEndsAt) <= now) {
    next = { ...next, status: 'Suspended', statusReason: 'Grace period ended; restore billing to resume checkout.' }
  }
  return next
}

export function selectSubscriptionStatus(subscription: SubscriptionState, status: SubscriptionStatus, reason?: string, now = Date.now()): SubscriptionState {
  return {
    ...subscription, status, statusReason: reason,
    ...(status === 'Trial' && subscription.status !== status ? { trialEndsAt: new Date(now + 14 * DAY).toISOString() } : {}),
    ...((status === 'Past Due' || status === 'Grace Period') && subscription.status !== status ? { graceEndsAt: new Date(now + 7 * DAY).toISOString() } : {}),
  }
}

export const checkoutBlocked = (status: SubscriptionStatus) => status === 'Suspended' || status === 'Cancelled'
export const expansionBlocked = (status: SubscriptionStatus) => status !== 'Trial' && status !== 'Active'

export function requireExpansion(subscription: SubscriptionState, used: number, limit: number, resource: string, additional = 1) {
  const effective = advanceSubscription(subscription)
  if (expansionBlocked(effective.status)) throw new Error(`Subscription is ${effective.status}. Restore Active or Trial status before adding or restoring ${resource}.`)
  if (used + additional > limit) throw new Error(`Plan limit reached (${used}/${limit} ${resource}). Upgrade your plan or free capacity first.`)
}

export function planLimitError(plan: SubscriptionPlan, usage: { shops: number; tills: number; staff: number }): string | undefined {
  for (const [resource, used, limit] of [['shops', usage.shops, plan.maxShops], ['tills', usage.tills, plan.maxTills], ['staff', usage.staff, plan.maxStaff]] as const) {
    if (used > limit) return `Cannot switch to ${plan.name}: ${used} active ${resource} exceed the plan limit of ${limit}. Free capacity first.`
  }
}
