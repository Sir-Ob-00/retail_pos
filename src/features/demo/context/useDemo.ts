import { useContext } from 'react'
import { DemoContext } from './demoContextDef'

export function useDemo() {
  const value = useContext(DemoContext)
  if (!value) throw new Error('useDemo requires a DemoProvider.')
  return value
}
