import { apiRequest } from '../../../shared/api/httpClient'
import type {
  AuthSession,
  BusinessMembership,
  BranchAssignment,
  InvitationDetails,
  PendingMfaChallenge,
  User,
} from '../types'

export const AUTH_ENDPOINTS = {
  login: '/auth/login',
  verifyMfa: '/auth/mfa/verify',
  logout: '/auth/logout',
  register: '/auth/register',
  unlock: '/auth/unlock',
  passwordResetRequest: '/auth/password-reset/request',
  passwordResetVerify: '/auth/password-reset/verify',
  passwordResetConfirm: '/auth/password-reset/confirm',
  invitation: (token: string) => `/auth/invitations/${encodeURIComponent(token)}`,
  acceptInvitation: (token: string) => `/auth/invitations/${encodeURIComponent(token)}/accept`,
  me: '/me',
  changePassword: '/me/password/change',
  activeContext: '/me/active-context',
} as const

export interface LoginRequest {
  email: string
  password: string
  rememberMe: boolean
}

export interface LoginApiResponse {
  mfaRequired?: boolean
  challengeId?: string
  email?: string
  role?: User['memberships'][number]['role']
  multipleTenants?: boolean
  session?: AuthSession
  user?: User
  activeBusiness?: BusinessMembership
  activeBranch?: BranchAssignment
  token?: string
  refreshToken?: string
  expiresAt?: string
}

export interface VerifyMfaRequest {
  challengeId: string
  code: string
  isBackupCode?: boolean
}

export interface VerifyMfaApiResponse {
  session?: AuthSession
  user?: User
  activeBusiness?: BusinessMembership
  activeBranch?: BranchAssignment
  token?: string
  refreshToken?: string
  expiresAt?: string
  multipleTenants?: boolean
}

export interface RegisterBusinessRequest {
  ownerName: string
  email: string
  password: string
  businessName: string
  firstShopName: string
  currency: string
  timezone: string
}

export interface ProfileUpdatePayload {
  fullName?: string
  phone?: string
  jobTitle?: string
  bio?: string
  avatarUrl?: string
  mfaEnabled?: boolean
}

export interface ChangePasswordPayload {
  currentPassword: string
  newPassword: string
}

export interface ActiveContextPayload {
  businessId: string
  branchId?: string
}

export interface ActiveContextApiResponse {
  activeBusiness: BusinessMembership
  activeBranch?: BranchAssignment
  token?: string
}

export interface UnlockSessionPayload {
  password: string
  code?: string
}

export interface PasswordResetVerifyResponse {
  resetToken?: string
}

export interface PasswordResetConfirmPayload {
  email?: string
  code?: string
  token?: string
  newPassword: string
}

export interface AcceptInvitationPayload {
  fullName: string
  password: string
}

export interface AuthApi {
  login: (payload: LoginRequest) => Promise<LoginApiResponse>
  verifyMfa: (payload: VerifyMfaRequest) => Promise<VerifyMfaApiResponse>
  logout: (token?: string) => Promise<void>
  registerBusiness: (payload: RegisterBusinessRequest) => Promise<LoginApiResponse>
  requestPasswordReset: (email: string) => Promise<void>
  verifyPasswordResetOtp: (payload: { email: string; code: string }) => Promise<PasswordResetVerifyResponse>
  confirmPasswordReset: (payload: PasswordResetConfirmPayload) => Promise<void>
  getInvitation: (token: string) => Promise<InvitationDetails>
  acceptInvitation: (token: string, payload: AcceptInvitationPayload) => Promise<LoginApiResponse>
  getCurrentUser: (token: string) => Promise<{ user: User; activeBusiness?: BusinessMembership; activeBranch?: BranchAssignment }>
  updateProfile: (token: string, updates: ProfileUpdatePayload) => Promise<{ user: User; message?: string }>
  changePassword: (token: string, payload: ChangePasswordPayload) => Promise<{ passwordUpdatedAt?: string; message?: string }>
  setActiveContext: (token: string, payload: ActiveContextPayload) => Promise<ActiveContextApiResponse>
  unlockSession: (token: string, payload: UnlockSessionPayload) => Promise<void>
}

export function normalizeSessionResponse(response: LoginApiResponse | VerifyMfaApiResponse): AuthSession | null {
  if (response.session) return response.session
  if (!response.user || !response.token) return null
  const activeBusiness = response.activeBusiness ?? response.user.memberships[0]
  if (!activeBusiness) return null
  const activeBranch = response.activeBranch ?? activeBusiness.branches[0]
  return {
    user: response.user,
    activeBusiness,
    activeBranch,
    token: response.token,
    refreshToken: response.refreshToken,
    expiresAt: response.expiresAt,
  }
}

export function normalizeMfaChallenge(
  response: LoginApiResponse,
  fallbackEmail: string,
): PendingMfaChallenge | null {
  if (!response.mfaRequired || !response.challengeId) return null
  return {
    challengeId: response.challengeId,
    email: response.email || fallbackEmail,
    role: response.role,
  }
}

export const authApi: AuthApi = {
  login: (payload) =>
    apiRequest<LoginApiResponse>(AUTH_ENDPOINTS.login, {
      method: 'POST',
      body: payload,
    }),

  verifyMfa: (payload) =>
    apiRequest<VerifyMfaApiResponse>(AUTH_ENDPOINTS.verifyMfa, {
      method: 'POST',
      body: payload,
    }),

  logout: async (token) => {
    await apiRequest<void>(AUTH_ENDPOINTS.logout, {
      method: 'POST',
      token,
    })
  },

  registerBusiness: (payload) =>
    apiRequest<LoginApiResponse>(AUTH_ENDPOINTS.register, {
      method: 'POST',
      body: payload,
    }),

  requestPasswordReset: async (email) => {
    await apiRequest<void>(AUTH_ENDPOINTS.passwordResetRequest, {
      method: 'POST',
      body: { email },
    })
  },

  verifyPasswordResetOtp: (payload) =>
    apiRequest<PasswordResetVerifyResponse>(AUTH_ENDPOINTS.passwordResetVerify, {
      method: 'POST',
      body: payload,
    }),

  confirmPasswordReset: async (payload) => {
    await apiRequest<void>(AUTH_ENDPOINTS.passwordResetConfirm, {
      method: 'POST',
      body: payload,
    })
  },

  getInvitation: (token) =>
    apiRequest<InvitationDetails>(AUTH_ENDPOINTS.invitation(token), {
      method: 'GET',
    }),

  acceptInvitation: (token, payload) =>
    apiRequest<LoginApiResponse>(AUTH_ENDPOINTS.acceptInvitation(token), {
      method: 'POST',
      body: payload,
    }),

  getCurrentUser: (token) =>
    apiRequest<{ user: User; activeBusiness?: BusinessMembership; activeBranch?: BranchAssignment }>(
      AUTH_ENDPOINTS.me,
      { method: 'GET', token },
    ),

  updateProfile: (token, updates) =>
    apiRequest<{ user: User; message?: string }>(AUTH_ENDPOINTS.me, {
      method: 'PATCH',
      token,
      body: updates,
    }),

  changePassword: (token, payload) =>
    apiRequest<{ passwordUpdatedAt?: string; message?: string }>(AUTH_ENDPOINTS.changePassword, {
      method: 'POST',
      token,
      body: payload,
    }),

  setActiveContext: (token, payload) =>
    apiRequest<ActiveContextApiResponse>(AUTH_ENDPOINTS.activeContext, {
      method: 'POST',
      token,
      body: payload,
    }),

  unlockSession: async (token, payload) => {
    await apiRequest<void>(AUTH_ENDPOINTS.unlock, {
      method: 'POST',
      token,
      body: payload,
    })
  },
}
