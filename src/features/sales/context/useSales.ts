import { useContext } from 'react'
import { SalesContext } from './salesContextDef'

export function useSales() {
  const ctx = useContext(SalesContext)
  if (!ctx) {
    throw new Error('useSales must be used within a SalesProvider')
  }
  return ctx
}
