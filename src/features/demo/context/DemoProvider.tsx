import { useMemo, useRef, useState, type ReactNode } from 'react'
import { useAuth } from '../../auth/context/useAuth'
import { createDemoState } from '../data/createDemoState'
import type { DemoState } from '../types'
import { DemoContext, type DemoContextValue } from './demoContextDef'
import { useSettings } from '../../settings/context/useSettings'
import { scopeDemoState } from '../lib/access'

const EMPTY: DemoState = { products: [], balances: [], movements: [], documents: [], sales: [], shifts: [], transfers: [], approvals: [], baskets: {} }

export function DemoProvider({ children }: { children: ReactNode }) {
  const { session, user } = useAuth()
  const { settings } = useSettings()
  const [states, setStates] = useState<Record<string, DemoState>>({})
  const statesRef = useRef(states)
  const business = session?.activeBusiness
  const initial = useMemo(() => business ? createDemoState(business.businessId, business.branches, new Date(), business.timezone) : EMPTY, [business])
  const value = useMemo<DemoContextValue>(() => {
    const branchIds = business?.branches.map((b) => b.id) ?? []
    const current = business ? states[business.businessId] ?? initial : EMPTY
    const actor = business && user ? { id: user.id, name: user.fullName, role: business.role, businessId: business.businessId, branchIds, checkoutPolicy: settings.posCheckout } : undefined
    return {
      state: actor ? scopeDemoState(current, actor) : EMPTY,
      mutate: (change) => {
        if (!business || !actor) throw new Error('Sign in and select a business first.')
        const source = statesRef.current[business.businessId] ?? initial
        const next = change(source, actor)
        statesRef.current = { ...statesRef.current, [business.businessId]: next }
        setStates(statesRef.current)
      },
    }
  }, [states, initial, business, user, settings.posCheckout])
  return <DemoContext.Provider value={value}>{children}</DemoContext.Provider>
}
