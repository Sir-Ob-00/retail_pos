import { createContext } from 'react'
import type { AuthSession, LoginResult, User } from '../types'

export interface ProfileUpdateInput {
  fullName?: string
  phone?: string
  jobTitle?: string
  bio?: string
  avatarUrl?: string
  mfaEnabled?: boolean
}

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
  pendingMfaUser: User | null
  login: (email: string, password: string, rememberMe?: boolean) => Promise<LoginResult>
  logout: () => void
  verifyMfa: (code: string) => Promise<{ success: boolean; error?: string }>
  setActiveTenant: (businessId: string, branchId?: string) => void
  previewDemoAccount: (email: string) => void
  activateStaffSession: (user: User) => void
  updateProfile: (updates: ProfileUpdateInput) => { ok: boolean; message: string }
  changePassword: (input: PasswordChangeInput) => { ok: boolean; message: string }
  registerBusiness: (details: {
    ownerName: string
    email: string
    password?: string
    businessName: string
    firstShopName: string
    currency: string
    timezone: string
  }) => Promise<void>
}

export const AuthContext = createContext<AuthContextValue | undefined>(undefined)
