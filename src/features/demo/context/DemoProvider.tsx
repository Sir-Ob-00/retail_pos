import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useAuth } from '../../auth/context/useAuth'
import { createDemoState } from '../data/createDemoState'
import type { DemoState } from '../types'
import { DemoContext, type DemoContextValue } from './demoContextDef'
import { useSettings } from '../../settings/context/useSettings'
import { scopeDemoState } from '../lib/access'
import { advanceSync, nextSyncAt } from '../sync/engine'
import { DEMO_STORAGE_KEY, loadDemo, saveDemo } from '../sync/persistence'

const EMPTY: DemoState = { products: [], balances: [], movements: [], documents: [], sales: [], shifts: [], transfers: [], approvals: [], baskets: {}, tills: [], outbox: [], serverOutcomes: {}, syncReviews: [] }
function storage() { return typeof window === 'undefined' ? undefined : window.localStorage }
function restore(currencies: Record<string, string>) {
  try { return { states: Object.fromEntries(Object.entries(loadDemo(storage())).map(([id, state]) => [id, { ...state, sales: state.sales.map((sale) => ({ ...sale, currency: sale.currency || state.shifts.find((shift) => shift.id === sale.shiftId)?.currency || currencies[id] || 'GHS' })) }])), raw: storage()?.getItem(DEMO_STORAGE_KEY) ?? null, error: undefined as string | undefined } }
  catch (error) { return { states: {}, raw: null, error: error instanceof Error ? error.message : 'Saved demo data cannot be read. It has been preserved.' } }
}
export function DemoProvider({ children }: { children: ReactNode }) {
  const { session, user } = useAuth()
  const { settings } = useSettings()
  const [restored] = useState(() => restore(Object.fromEntries((user?.memberships || []).map((m) => [m.businessId, m.currency]))))
  const [states, setStates] = useState<Record<string, DemoState>>(restored.states)
  const [persistenceError, setPersistenceError] = useState(restored.error)
  const statesRef = useRef(states)
  const snapshotRef = useRef(restored.raw)
  const business = session?.activeBusiness
  const [initial] = useState(() => business ? { ...createDemoState(business.businessId, business.branches, new Date(), business.timezone) } : EMPTY)
  useEffect(() => {
    if (restored.error) return
    const due = Object.values(states).map(nextSyncAt).filter((v): v is number => v !== undefined)
    if (!due.length) return
    const timer = window.setTimeout(() => {
      try {
        const at = new Date().toISOString()
        const next = Object.fromEntries(Object.entries(statesRef.current).map(([id, state]) => [id, state.tills.reduce((value, till) => advanceSync(value, till.code, at), state)]))
        snapshotRef.current = saveDemo(next, storage(), snapshotRef.current)
        statesRef.current = next
        setStates(next)
        setPersistenceError(undefined)
      } catch (error) { setPersistenceError(error instanceof Error ? error.message : 'Sync paused: browser storage is unavailable.') }
    }, Math.max(100, Math.min(...due) - Date.now()))
    return () => window.clearTimeout(timer)
  }, [states, restored.error])
  const value = useMemo<DemoContextValue>(() => {
    const branchIds = business?.branches.map((b) => b.id) ?? []
    const current = business ? states[business.businessId] ?? initial : EMPTY
    const actor = business && user ? { id: user.id, name: user.fullName, role: business.role, businessId: business.businessId, currency: business.currency, timezone: business.timezone, branchIds, checkoutPolicy: settings.posCheckout } : undefined
    return {
      state: actor ? scopeDemoState(current, actor) : EMPTY,
      persistenceError,
      mutate: (change) => {
        if (!business || !actor) throw new Error('Sign in and select a business first.')
        if (restored.error) throw new Error(restored.error)
        const source = statesRef.current[business.businessId] ?? initial
        const next = { ...statesRef.current, [business.businessId]: change(source, actor) }
        try { snapshotRef.current = saveDemo(next, storage(), snapshotRef.current) }
        catch (error) {
          setPersistenceError(error instanceof Error ? error.message : 'Browser storage is unavailable.')
          throw error
        }
        statesRef.current = next
        setStates(next)
        setPersistenceError(undefined)
      },
    }
  }, [states, initial, business, user, settings.posCheckout, persistenceError, restored.error])
  return <DemoContext.Provider value={value}>{children}</DemoContext.Provider>
}
