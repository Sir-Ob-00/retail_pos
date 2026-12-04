import type { StaffMember, BranchRow } from '../../../app/context/workspaceDataDef'
import type { BusinessMembership, User, UserRole } from '../../auth/types'
import { DEMO_BRANCHES } from '../../auth/data/demoAccounts'

export const WORKSPACE_KEY = 'retail_pos.workspace.v1'
export const STAFF_CHANGED = 'retail-pos-staff-changed'
const aliases: Record<string, string> = {
  'owner@retailpos.gh': 'stf_01', 'manager@retailpos.gh': 'stf_02',
  'cashier@retailpos.gh': 'stf_03', 'stockkeeper@retailpos.gh': 'stf_04',
}
const roles: Record<StaffMember['role'], UserRole> = {
  Owner: 'business_owner',
  'Sales Person': 'sales_person',
  'Branch Manager': 'branch_manager',
  Stockkeeper: 'stockkeeper',
  Cashier: 'cashier',
}

export function expireStaffInvites(staff: StaffMember[], now = Date.now()) {
  let changed = false
  const next = staff.map((member) => {
    if (member.status !== 'Invited' || (member.expiresAt && Date.parse(member.expiresAt) > now)) return member
    changed = true
    return { ...member, status: 'Expired' as const }
  })
  return changed ? next : staff
}

export function acceptStaffInvitation(member: StaffMember | undefined, name?: string, now = Date.now()): StaffMember {
  if (!member || member.status !== 'Invited' || !member.expiresAt || !(Date.parse(member.expiresAt) > now)) {
    throw new Error('This invitation is expired or unavailable. Ask the owner to resend it.')
  }
  return { ...member, name: name?.trim() || member.name, status: 'Active', acceptedAt: new Date(now).toISOString() }
}

export function staffUser(member: StaffMember, branches: BranchRow[], business?: BusinessMembership): User {
  const assigned = branches.filter((b) => b.status === 'Active' && (member.branches.includes(b.name) || member.branches.includes('All Branches')))
  const membership: BusinessMembership = {
    ...(business || member.business || { businessId: 'biz_apex_01', businessName: 'Apex Retailers Ghana', currency: 'GHS', timezone: 'Africa/Accra' }),
    role: roles[member.role],
    branches: assigned.map((b) => {
      // Seeded administration rows predate the shared demo's canonical branch IDs.
      const canonical = b.id === 'br_osu_01' ? DEMO_BRANCHES[0] : b.id === 'br_airport_02' ? DEMO_BRANCHES[1] : b
      return { id: canonical.id, name: canonical.name, code: canonical.code, isHeadquarters: b.isHeadquarters }
    }),
  }
  return { id: member.id, email: member.email, fullName: member.name, mfaEnabled: member.mfaEnabled, memberships: [membership] }
}

export function storedStaffUser(email: string): User | null | undefined {
  try {
    const raw = localStorage.getItem(WORKSPACE_KEY)
    if (!raw) return undefined
    const data = JSON.parse(raw) as { staff?: StaffMember[]; branches?: BranchRow[] }
    const member = data.staff?.find((s) => s.email.toLowerCase() === email.toLowerCase() || s.id === aliases[email.toLowerCase()])
    if (!member) return undefined
    if (member.status !== 'Active') return null
    return staffUser(member, data.branches || [])
  } catch { return undefined }
}
