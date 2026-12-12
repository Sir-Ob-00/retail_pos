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
  membershipId?: string
  businessId: string
  businessName: string
  businessStatus?: 'active' | 'suspended' | 'closed'
  currency: string
  timezone: string
  role: UserRole
  branches: BranchAssignment[]
  capabilities?: string[]
}

export interface User {
  id: string
  email: string
  fullName: string
  phone?: string
  jobTitle?: string
  bio?: string
  avatarUrl?: string
  emailVerified?: boolean
  passwordChangeRequired?: boolean
  platformRole?: 'platform_operator' | null
  passwordUpdatedAt?: string
  memberships: BusinessMembership[]
  mfaEnabled?: boolean
}

export interface AuthSession {
  sessionId?: string
  user: User
  activeBusiness: BusinessMembership
  activeBranch?: BranchAssignment
  token: string
  expiresAt?: string
}

export interface EmailOtpChallenge {
  challengeId: string
  method: 'email_otp'
  expiresAt: string
  maskedEmail: string
  resendAvailableAt: string
}

export interface PendingAuthChallenge extends EmailOtpChallenge {
  flow: 'login' | 'register'
  email: string
}

export interface LoginResult {
  success: boolean
  otpRequired?: boolean
  passwordChangeRequired?: boolean
  multipleTenants?: boolean
  role?: UserRole
  error?: string
  code?: string
}

export interface VerifyCodeResult {
  success: boolean
  passwordChangeRequired?: boolean
  multipleTenants?: boolean
  role?: UserRole
  error?: string
  code?: string
  attemptsRemaining?: number
}

export interface ResendCodeResult {
  success: boolean
  challenge?: EmailOtpChallenge
  retryAfterSeconds?: number
  error?: string
  code?: string
}

export interface AuthActionResult {
  ok: boolean
  message: string
}
