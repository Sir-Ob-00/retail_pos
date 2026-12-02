import type { Dispatch, SetStateAction } from 'react'
import { useAuth } from '../../auth/context/useAuth'
import { requireCapability } from '../../auth/lib/permissions'
import type { CheckoutBasket } from '../types'
import { voidCheckoutBasket } from '../lib/approvals'
import { useDemo } from './useDemo'

export function useCheckoutBasket() {
  const { session, user } = useAuth()
  const { state, mutate } = useDemo()
  const branchId = session?.activeBranch?.id || session?.activeBusiness.branches[0]?.id || ''
  const key = `${user?.id}:${branchId}`
  const basket = state.baskets[key] ?? { cashierId: user?.id || '', branchId, items: [], discountInput: '' }
  const setCart: Dispatch<SetStateAction<CheckoutBasket['items']>> = (update) => mutate((current, actor) => {
    requireCapability(actor.role, 'checkout')
    if (!actor.branchIds.includes(branchId)) throw new Error('This shop is outside your assignments.')
    const previous = current.baskets[key] ?? basket
    const nextItems = typeof update === 'function' ? update(previous.items) : update
    if (previous.items.length > 0 && nextItems.length === 0) return voidCheckoutBasket(current, actor, branchId, new Date().toISOString())
    return { ...current, baskets: { ...current.baskets, [key]: { ...previous, items: nextItems } } }
  })
  const setDiscountInput = (value: string) => mutate((current, actor) => {
    requireCapability(actor.role, 'checkout')
    const previous = current.baskets[key] ?? basket
    return { ...current, baskets: { ...current.baskets, [key]: { ...previous, discountInput: value } } }
  })
  const voidBasket = () => mutate((current, actor) => {
    return voidCheckoutBasket(current, actor, branchId, new Date().toISOString())
  })
  return { cart: basket.items, discountInput: basket.discountInput, setCart, setDiscountInput, voidBasket }
}
