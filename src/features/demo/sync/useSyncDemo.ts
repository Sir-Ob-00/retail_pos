import { useEffect, useState } from 'react'
import { useAuth } from '../../auth/context/useAuth'
import { useDemo } from '../context/useDemo'
import { canReachDemoServer, validPermit } from './engine'

export function useSyncDemo(code?: string) {
  const { session, user } = useAuth()
  const { state, mutate, persistenceError } = useDemo()
  const [now, setNow] = useState(() => new Date().toISOString())
  useEffect(() => { const timer = setInterval(() => setNow(new Date().toISOString()), 1000); return () => clearInterval(timer) }, [])
  const branch = session?.activeBranch ?? session?.activeBusiness.branches[0]
  const activeShift = state.shifts.find((s) => !s.closedAt && s.cashierId === user?.id && s.branchId === branch?.id)
  const till = state.tills.find((t) => t.code === (code ?? activeShift?.tillCode ?? `${branch?.code.split('-')[0]}-TILL-01`))
  const offline = Boolean(till && !canReachDemoServer(till))
  const authorised = Boolean(till && user && validPermit(till, user.id, now))
  return { state, mutate, persistenceError, till, offline, authorised, now, user, role: session?.activeBusiness.role,
    canCheckout: Boolean(till && !till.revoked && !persistenceError && (!offline || authorised)) }
}
