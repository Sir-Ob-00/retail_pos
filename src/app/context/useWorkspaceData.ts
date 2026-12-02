import { useContext } from 'react'
import { WorkspaceDataContext } from './workspaceDataDef'

export function useWorkspaceData() {
  const ctx = useContext(WorkspaceDataContext)
  if (!ctx) {
    throw new Error('useWorkspaceData must be used within WorkspaceDataProvider')
  }
  return ctx
}
