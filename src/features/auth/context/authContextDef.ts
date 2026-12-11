import { createContext } from 'react'
import type {
  AcceptInvitationPayload,
  ProfileUpdatePayload,
  RegisterBusinessRequest,
} from '../api/authApi'
import type {
  AuthActionResult,
  AuthSession,
  LoginResult,
  PendingMfaChallenge,
  User,
  VerifyMfaResult,
} from '../types'

export type ProfileUpdateInput = ProfileUpdatePayload

export interface PasswordChangeInput {
  currentPassword: string
  newPassword: string
  confirmPassword: string
}

export interface AuthContextValue {
  session: AuthSession | null
  user: User | null
  isAuthenticated: boolean
  isLoading: boolean
  pendingMfa: PendingMfaChallenge | null
  login: (email: string, password: string, rememberMe?: boolean) => Promise<LoginResult>
  logout: () => Promise<void>
  verifyMfa: (code: string, isBackupCode?: boolean) => Promise<VerifyMfaResult>
  setActiveTenant: (businessId: string, branchId?: string) => Promise<void>
  updateProfile: (updates: ProfileUpdateInput) => Promise<AuthActionResult>
  changePassword: (input: PasswordChangeInput) => Promise<AuthActionResult>
  registerBusiness: (details: RegisterBusinessRequest) => Promise<LoginResult>
  acceptInvitation: (token: string, payload: AcceptInvitationPayload) => Promise<LoginResult>
  unlockSession: (payload: { password: string; code?: string }) => Promise<AuthActionResult>
  refreshSession: () => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | undefined>(undefined)
