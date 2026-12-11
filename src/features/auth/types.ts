export type UserRole =
  | 'platform_operator'
  | 'business_owner'
  | 'sales_person'
  | 'branch_manager'
  | 'stockkeeper'
  | 'cashier'

export interface BranchAssignment {
  id: string
  name: string
  code: string
  isHeadquarters?: boolean
}

export interface BusinessMembership {
  businessId: string
  businessName: string
  currency: string
  timezone: string
  role: UserRole
  branches: BranchAssignment[]
}

export interface User {
  id: string
  email: string
  fullName: string
  phone?: string
  jobTitle?: string
  bio?: string
  avatarUrl?: string
  passwordUpdatedAt?: string
  memberships: BusinessMembership[]
  mfaEnabled?: boolean
}

export interface AuthSession {
  user: User
  activeBusiness: BusinessMembership
  activeBranch?: BranchAssignment
  token: string
  refreshToken?: string
  expiresAt?: string
}

export interface PendingMfaChallenge {
  challengeId: string
  email: string
  role?: UserRole
}

export interface LoginResult {
  success: boolean
  mfaRequired?: boolean
  multipleTenants?: boolean
  role?: UserRole
  error?: string
}

export interface VerifyMfaResult {
  success: boolean
  multipleTenants?: boolean
  role?: UserRole
  error?: string
}

export interface AuthActionResult {
  ok: boolean
  message: string
}

export interface InvitationDetails {
  token: string
  email: string
  fullName?: string
  role: UserRole | string
  businessName: string
  branches: string[]
  expiresAt: string
  status?: 'Invited' | 'Active' | 'Expired' | 'Revoked'
}
