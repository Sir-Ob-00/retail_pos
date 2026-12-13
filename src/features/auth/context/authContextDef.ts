import { createContext } from 'react'
import type {
  ChangeEmailPayload,
  ProfileUpdatePayload,
  RegisterBusinessRequest,
} from '../api/authApi'
import type {
  AuthActionResult,
  AuthSession,
  EmailChangeActionResult,
  LoginResult,
  PendingAuthChallenge,
  ResendCodeResult,
  User,
  VerifyCodeResult,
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
  isHydrating: boolean
  pendingChallenge: PendingAuthChallenge | null
  login: (email: string, password: string, rememberMe?: boolean) => Promise<LoginResult>
  registerBusiness: (details: RegisterBusinessRequest) => Promise<LoginResult>
  verifyAuthCode: (code: string) => Promise<VerifyCodeResult>
  resendAuthCode: () => Promise<ResendCodeResult>
  cancelAuthChallenge: () => void
  logout: () => Promise<void>
  setActiveTenant: (businessId: string, branchId?: string) => Promise<void>
  loadProfile: () => Promise<void>
  updateProfile: (updates: ProfileUpdateInput) => Promise<AuthActionResult>
  uploadAvatar: (file: File) => Promise<AuthActionResult>
  removeAvatar: () => Promise<AuthActionResult>
  changePassword: (input: PasswordChangeInput) => Promise<AuthActionResult>
  requestEmailChange: (input: ChangeEmailPayload) => Promise<EmailChangeActionResult>
  resendEmailChange: () => Promise<EmailChangeActionResult>
  refreshSession: () => Promise<boolean>
}

export const AuthContext = createContext<AuthContextValue | undefined>(undefined)
