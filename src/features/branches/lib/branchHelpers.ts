import type { BranchRow, StaffMember } from '../../../app/context/workspaceDataDef'
import { canonicalBranchId } from './archive'

export function branchStatusPill(status: BranchRow['status']): string {
  return status === 'Active'
    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
    : 'bg-slate-100 text-slate-700 border border-slate-200'
}

export function getBranchAssignedStaff(branch: BranchRow, staff: StaffMember[]): StaffMember[] {
  const nameKey = branch.name.trim().toLowerCase()
  const canonId = canonicalBranchId(branch.id)
  return staff.filter((member) => {
    if (member.status === 'Revoked') return false
    return member.branches.some((entry) => {
      const clean = entry.trim().toLowerCase()
      return clean === nameKey || canonicalBranchId(entry) === canonId
    })
  })
}

export function getEffectiveStaffCount(branch: BranchRow, staff: StaffMember[]): number {
  if (staff.length === 0) return branch.status === 'Active' ? branch.staffCount : 0
  return getBranchAssignedStaff(branch, staff).length
}

export function generateBranchCode(name: string, existingCodes: string[]): string {
  const letters = name
    .replace(/[^a-zA-Z0-9\s]/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
  let prefix = 'SHP'
  if (letters.length === 1) {
    prefix = letters[0].slice(0, 3).toUpperCase()
  } else if (letters.length >= 2) {
    prefix = `${letters[0].slice(0, 2)}${letters[1][0]}`.toUpperCase()
  }
  prefix = prefix.padEnd(3, 'X').slice(0, 3)

  const used = new Set(existingCodes.map((c) => c.trim().toUpperCase()))
  let num = existingCodes.length + 1
  let candidate = `${prefix}-${String(num).padStart(2, '0')}`
  while (used.has(candidate)) {
    num += 1
    candidate = `${prefix}-${String(num).padStart(2, '0')}`
  }
  return candidate
}
