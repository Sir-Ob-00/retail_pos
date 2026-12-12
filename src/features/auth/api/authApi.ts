import {
  ApiError,
  apiRequest,
  unwrapEnvelope,
  type ApiSuccessEnvelope,
} from '../../../shared/api/httpClient'
import type {
  AuthSession,
  BranchAssignment,
  BusinessMembership,
  EmailOtpChallenge,
  User,
  UserRole,
} from '../types'

export const AUTH_ENDPOINTS = {
  csrf: '/auth/csrf',
  register: '/auth/register',
  login: '/auth/login',
  verifyChallenge: '/auth/mfa/challenge/verify',
  resendChallenge: '/auth/mfa/challenge/resend',
  refresh: '/auth/refresh',
  logout: '/auth/logout',
  passwordResetRequest: '/auth/password-reset/request',
  passwordResetVerify: '/auth/password-reset/verify',
  passwordResetComplete: '/auth/password-reset/complete',
  emailVerificationRequest: '/auth/email-verification/request',
  emailVerificationConfirm: '/auth/email-verification/confirm',
  me: '/me',
  changePassword: '/me/password/change',
  activeContext: '/me/active-context',
} as const

export const ACCEPTED_TERMS_VERSION = '2026-12-01'

export interface BackendUser {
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
  mfaEnabled?: boolean
}

export interface BackendMembership {
  membershipId?: string
  businessId: string
  businessName: string
  businessStatus?: 'active' | 'suspended' | 'closed'
  role: UserRole
  branchIds?: string[]
  branches?: BranchAssignment[]
  capabilities?: string[]
  currency?: string
  timezone?: string
}

export interface BackendActiveContext {
  businessId: string
  branchId: string | null
}

export interface BackendSessionData {
  user: BackendUser
  memberships: BackendMembership[]
  activeContext: BackendActiveContext | null
  sessionId?: string
  accessToken: string
  accessTokenExpiresAt?: string
}

export interface BackendChallengeResponse {
  mfaRequired?: boolean
  challenge?: EmailOtpChallenge
  // Optional forward-compatibility if backend returns session directly
  user?: BackendUser
  memberships?: BackendMembership[]
  activeContext?: BackendActiveContext | null
  sessionId?: string
  accessToken?: string
  accessTokenExpiresAt?: string
}

export interface LoginRequest {
  email: string
  password: string
  rememberMe: boolean
}

export interface RegisterBusinessRequest {
  fullName: string
  email: string
  password: string
  phone?: string
  rememberMe?: boolean
  acceptedTermsVersion?: string
  planCode?: string
  business: {
    name: string
    legalName?: string
    phone?: string
    address?: string
  }
  branch: {
    name: string
    code?: string
    address?: string
    city?: string
    timezone?: string
  }
  idempotencyKey?: string
}

export interface VerifyChallengeRequest {
  challengeId: string
  method?: 'email_otp'
  code: string
}

export interface ResendChallengeRequest {
  challengeId: string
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
  activeBusiness?: BusinessMembership
  activeBranch?: BranchAssignment
  activeContext?: BackendActiveContext
  accessToken?: string
}

export interface PasswordResetVerifyResponse {
  resetToken: string
  expiresAt?: string
}

export interface EmailVerificationRequestResponse {
  pendingEmail: string
  expiresAt: string
  resendAvailableAt: string
}

export interface EmailVerificationConfirmResponse {
  email: string
  emailVerified: boolean
}

export interface AuthApi {
  getCsrfToken: (forceRefresh?: boolean) => Promise<string>
  registerBusiness: (payload: RegisterBusinessRequest) => Promise<BackendChallengeResponse>
  login: (payload: LoginRequest) => Promise<BackendChallengeResponse>
  verifyChallenge: (payload: VerifyChallengeRequest) => Promise<BackendSessionData>
  resendChallenge: (payload: ResendChallengeRequest) => Promise<{ challenge: EmailOtpChallenge }>
  refresh: () => Promise<BackendSessionData>
  logout: (token?: string) => Promise<void>
  requestPasswordReset: (email: string) => Promise<{ challenge: EmailOtpChallenge }>
  verifyPasswordResetOtp: (payload: { challengeId: string; code: string }) => Promise<PasswordResetVerifyResponse>
  completePasswordReset: (payload: { resetToken: string; newPassword: string }) => Promise<void>
  requestEmailVerification: (token: string) => Promise<EmailVerificationRequestResponse>
  confirmEmailVerification: (token: string) => Promise<EmailVerificationConfirmResponse>
  getCurrentUser: (token: string) => Promise<{ user: User; activeBusiness?: BusinessMembership; activeBranch?: BranchAssignment }>
  updateProfile: (token: string, updates: ProfileUpdatePayload) => Promise<{ user: User; message?: string }>
  changePassword: (token: string, payload: ChangePasswordPayload) => Promise<{ passwordUpdatedAt?: string; message?: string }>
  setActiveContext: (token: string, payload: ActiveContextPayload) => Promise<ActiveContextApiResponse>
}

export function isMembershipUsable(membership: BusinessMembership): boolean {
  if (membership.role === 'platform_operator') return true
  return !membership.businessStatus || membership.businessStatus === 'active'
}

export type SessionAccessIssue = 'no_business' | 'business_suspended' | 'business_closed'

export interface SessionAccessCheck {
  ok: boolean
  issue?: SessionAccessIssue
  message?: string
}

export const SESSION_ACCESS_MESSAGES: Record<SessionAccessIssue, string> = {
  no_business:
    'Your account is not linked to any business yet. Ask the business owner to add you as a staff member.',
  business_suspended:
    'This business account is suspended. Please contact the business owner or RetailPOS support.',
  business_closed: 'This business account has been closed and can no longer be accessed.',
}

/**
 * Validates the signed-in user's role and business memberships after authentication.
 * Platform operators always pass; retail users need at least one active business.
 */
export function evaluateSessionAccess(session: AuthSession): SessionAccessCheck {
  if (session.user.platformRole === 'platform_operator') return { ok: true }

  const retailMemberships = session.user.memberships.filter((m) => m.role !== 'platform_operator')
  if (retailMemberships.length === 0 || session.activeBusiness.businessId === 'unassigned') {
    return { ok: false, issue: 'no_business', message: SESSION_ACCESS_MESSAGES.no_business }
  }

  if (!retailMemberships.some(isMembershipUsable)) {
    const allClosed = retailMemberships.every((m) => m.businessStatus === 'closed')
    const issue: SessionAccessIssue = allClosed ? 'business_closed' : 'business_suspended'
    return { ok: false, issue, message: SESSION_ACCESS_MESSAGES[issue] }
  }

  return { ok: true }
}

export function generateIdempotencyKey(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID()
  }
  return `reg_${Date.now()}_${Math.random().toString(36).slice(2, 12)}`
}

function mapBranches(
  membership: BackendMembership,
  previousBranches?: BranchAssignment[],
): BranchAssignment[] {
  if (Array.isArray(membership.branches) && membership.branches.length > 0) {
    return membership.branches
  }
  const ids = membership.branchIds ?? []
  return ids.map((id, index) => {
    const existing = previousBranches?.find((b) => b.id === id)
    if (existing) return existing
    return {
      id,
      name: ids.length === 1 ? `${membership.businessName} Main` : `Branch ${index + 1}`,
      code: index === 0 ? 'MAIN' : `BR-${String(index + 1).padStart(2, '0')}`,
      ...(index === 0 ? { isHeadquarters: true } : {}),
    }
  })
}

export function mapBackendSessionToAuthSession(
  data: BackendSessionData,
  previousSession?: AuthSession | null,
): AuthSession {
  const prevMemberships = previousSession?.user.memberships ?? []

  const mappedMemberships: BusinessMembership[] = (data.memberships ?? []).map((m) => {
    const prev = prevMemberships.find((pm) => pm.businessId === m.businessId)
    return {
      membershipId: m.membershipId,
      businessId: m.businessId,
      businessName: m.businessName,
      businessStatus: m.businessStatus,
      currency: m.currency || prev?.currency || 'GHS',
      timezone: m.timezone || prev?.timezone || 'Africa/Accra',
      role: m.role,
      branches: mapBranches(m, prev?.branches),
      capabilities: m.capabilities,
    }
  })

  const isPlatformOperator = data.user.platformRole === 'platform_operator'
  if (isPlatformOperator && !mappedMemberships.some((m) => m.role === 'platform_operator')) {
    mappedMemberships.unshift({
      businessId: 'platform',
      businessName: 'POS Control Center',
      currency: 'GHS',
      timezone: 'Africa/Accra',
      role: 'platform_operator',
      branches: [],
    })
  }

  const user: User = {
    id: data.user.id,
    email: data.user.email,
    fullName: data.user.fullName,
    phone: data.user.phone,
    jobTitle: data.user.jobTitle,
    bio: data.user.bio,
    avatarUrl: data.user.avatarUrl,
    emailVerified: data.user.emailVerified,
    passwordChangeRequired: data.user.passwordChangeRequired,
    platformRole: data.user.platformRole,
    passwordUpdatedAt: data.user.passwordUpdatedAt,
    mfaEnabled: data.user.mfaEnabled,
    memberships: mappedMemberships,
  }

  const firstUsable = mappedMemberships.find(isMembershipUsable)
  const contextMatch = data.activeContext?.businessId
    ? mappedMemberships.find((m) => m.businessId === data.activeContext?.businessId)
    : undefined

  let activeBusiness: BusinessMembership | undefined
  if (isPlatformOperator && !data.activeContext) {
    activeBusiness =
      mappedMemberships.find((m) => m.role === 'platform_operator') ?? firstUsable ?? mappedMemberships[0]
  } else if (contextMatch && isMembershipUsable(contextMatch)) {
    activeBusiness = contextMatch
  } else {
    // Prefer an active business over a suspended/closed default context.
    activeBusiness = firstUsable ?? contextMatch ?? mappedMemberships[0]
  }

  if (!activeBusiness) {
    activeBusiness = {
      businessId: 'unassigned',
      businessName: 'Retail Workspace',
      currency: 'GHS',
      timezone: 'Africa/Accra',
      role: isPlatformOperator ? 'platform_operator' : 'cashier',
      branches: [],
    }
  }

  const resolvedBusiness = activeBusiness
  const activeBranch =
    (data.activeContext?.branchId && data.activeContext.businessId === resolvedBusiness.businessId
      ? resolvedBusiness.branches.find((b) => b.id === data.activeContext?.branchId)
      : undefined) ?? resolvedBusiness.branches[0]

  return {
    sessionId: data.sessionId,
    user,
    activeBusiness,
    activeBranch,
    token: data.accessToken,
    expiresAt: data.accessTokenExpiresAt,
  }
}

export function extractDirectSession(
  response: BackendChallengeResponse,
  previousSession?: AuthSession | null,
): AuthSession | null {
  if (!response.accessToken || !response.user) return null
  return mapBackendSessionToAuthSession(
    {
      user: response.user,
      memberships: response.memberships ?? [],
      activeContext: response.activeContext ?? null,
      sessionId: response.sessionId,
      accessToken: response.accessToken,
      accessTokenExpiresAt: response.accessTokenExpiresAt,
    },
    previousSession,
  )
}

// Module-level CSRF cache and single-flight refresh lock.
// Backend refresh tokens are single-use: concurrent refreshes trigger 401 REFRESH_TOKEN_REUSED
// and revoke every session of the user, so all callers share one in-flight promise.
let cachedCsrfToken: string | null = null
let inFlightCsrf: Promise<string> | null = null
let inFlightRefresh: Promise<BackendSessionData> | null = null

export function resetAuthTransportState(): void {
  cachedCsrfToken = null
  inFlightCsrf = null
  inFlightRefresh = null
}

async function fetchCsrfToken(forceRefresh = false): Promise<string> {
  if (!forceRefresh && cachedCsrfToken) return cachedCsrfToken
  if (inFlightCsrf) return inFlightCsrf

  inFlightCsrf = (async () => {
    const raw = await apiRequest<ApiSuccessEnvelope<{ csrfToken: string }>>(AUTH_ENDPOINTS.csrf, {
      method: 'GET',
    })
    const data = unwrapEnvelope(raw)
    cachedCsrfToken = data.csrfToken
    return data.csrfToken
  })()

  try {
    return await inFlightCsrf
  } finally {
    inFlightCsrf = null
  }
}

async function executeRefreshSingleFlight(): Promise<BackendSessionData> {
  if (inFlightRefresh) return inFlightRefresh

  inFlightRefresh = (async () => {
    const csrfToken = await fetchCsrfToken()
    try {
      const raw = await apiRequest<ApiSuccessEnvelope<BackendSessionData>>(AUTH_ENDPOINTS.refresh, {
        method: 'POST',
        csrfToken,
      })
      return unwrapEnvelope(raw)
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 403 && cause.code === 'CSRF_FAILED') {
        const freshCsrf = await fetchCsrfToken(true)
        const retryRaw = await apiRequest<ApiSuccessEnvelope<BackendSessionData>>(
          AUTH_ENDPOINTS.refresh,
          {
            method: 'POST',
            csrfToken: freshCsrf,
          },
        )
        return unwrapEnvelope(retryRaw)
      }
      throw cause
    }
  })()

  try {
    return await inFlightRefresh
  } finally {
    inFlightRefresh = null
  }
}

export const authApi: AuthApi = {
  getCsrfToken: fetchCsrfToken,

  registerBusiness: async (payload) => {
    const { idempotencyKey, ...rest } = payload
    const body = {
      fullName: rest.fullName.trim(),
      email: rest.email.trim().toLowerCase(),
      password: rest.password,
      ...(rest.phone?.trim() ? { phone: rest.phone.trim() } : {}),
      rememberMe: rest.rememberMe ?? true,
      acceptedTermsVersion: rest.acceptedTermsVersion || ACCEPTED_TERMS_VERSION,
      ...(rest.planCode ? { planCode: rest.planCode } : { planCode: 'trial' }),
      business: {
        name: rest.business.name.trim(),
        ...(rest.business.legalName?.trim() ? { legalName: rest.business.legalName.trim() } : {}),
        ...(rest.business.phone?.trim() ? { phone: rest.business.phone.trim() } : {}),
        ...(rest.business.address?.trim() ? { address: rest.business.address.trim() } : {}),
      },
      branch: {
        name: rest.branch.name.trim(),
        ...(rest.branch.code?.trim() ? { code: rest.branch.code.trim().toUpperCase() } : {}),
        ...(rest.branch.address?.trim() ? { address: rest.branch.address.trim() } : {}),
        ...(rest.branch.city?.trim() ? { city: rest.branch.city.trim() } : {}),
        timezone: rest.branch.timezone || 'Africa/Accra',
      },
    }
    const raw = await apiRequest<ApiSuccessEnvelope<BackendChallengeResponse>>(
      AUTH_ENDPOINTS.register,
      {
        method: 'POST',
        body,
        idempotencyKey: idempotencyKey || generateIdempotencyKey(),
      },
    )
    return unwrapEnvelope(raw)
  },

  login: async (payload) => {
    const raw = await apiRequest<ApiSuccessEnvelope<BackendChallengeResponse>>(
      AUTH_ENDPOINTS.login,
      {
        method: 'POST',
        body: {
          email: payload.email.trim().toLowerCase(),
          password: payload.password,
          rememberMe: payload.rememberMe,
        },
      },
    )
    return unwrapEnvelope(raw)
  },

  verifyChallenge: async (payload) => {
    const raw = await apiRequest<ApiSuccessEnvelope<BackendSessionData>>(
      AUTH_ENDPOINTS.verifyChallenge,
      {
        method: 'POST',
        body: {
          challengeId: payload.challengeId,
          method: payload.method || 'email_otp',
          code: payload.code.trim(),
        },
      },
    )
    return unwrapEnvelope(raw)
  },

  resendChallenge: async (payload) => {
    const raw = await apiRequest<ApiSuccessEnvelope<{ challenge: EmailOtpChallenge }>>(
      AUTH_ENDPOINTS.resendChallenge,
      {
        method: 'POST',
        body: { challengeId: payload.challengeId },
      },
    )
    return unwrapEnvelope(raw)
  },

  refresh: executeRefreshSingleFlight,

  logout: async (token) => {
    if (token) {
      await apiRequest<void>(AUTH_ENDPOINTS.logout, {
        method: 'POST',
        token,
      })
      return
    }
    const csrfToken = await fetchCsrfToken()
    await apiRequest<void>(AUTH_ENDPOINTS.logout, {
      method: 'POST',
      csrfToken,
    })
  },

  requestPasswordReset: async (email) => {
    const raw = await apiRequest<ApiSuccessEnvelope<{ challenge: EmailOtpChallenge }>>(
      AUTH_ENDPOINTS.passwordResetRequest,
      {
        method: 'POST',
        body: { email: email.trim().toLowerCase() },
      },
    )
    return unwrapEnvelope(raw)
  },

  verifyPasswordResetOtp: async (payload) => {
    const raw = await apiRequest<ApiSuccessEnvelope<PasswordResetVerifyResponse>>(
      AUTH_ENDPOINTS.passwordResetVerify,
      {
        method: 'POST',
        body: {
          challengeId: payload.challengeId,
          code: payload.code.trim(),
        },
      },
    )
    return unwrapEnvelope(raw)
  },

  completePasswordReset: async (payload) => {
    await apiRequest<void>(AUTH_ENDPOINTS.passwordResetComplete, {
      method: 'POST',
      body: {
        resetToken: payload.resetToken,
        newPassword: payload.newPassword,
      },
    })
  },

  requestEmailVerification: async (token) => {
    const raw = await apiRequest<ApiSuccessEnvelope<EmailVerificationRequestResponse>>(
      AUTH_ENDPOINTS.emailVerificationRequest,
      {
        method: 'POST',
        token,
      },
    )
    return unwrapEnvelope(raw)
  },

  confirmEmailVerification: async (token) => {
    const raw = await apiRequest<ApiSuccessEnvelope<EmailVerificationConfirmResponse>>(
      AUTH_ENDPOINTS.emailVerificationConfirm,
      {
        method: 'POST',
        body: { token },
      },
    )
    return unwrapEnvelope(raw)
  },

  getCurrentUser: async (token) => {
    const raw = await apiRequest<
      ApiSuccessEnvelope<{
        user: User
        activeBusiness?: BusinessMembership
        activeBranch?: BranchAssignment
      }>
    >(AUTH_ENDPOINTS.me, { method: 'GET', token })
    return unwrapEnvelope(raw)
  },

  updateProfile: async (token, updates) => {
    const raw = await apiRequest<ApiSuccessEnvelope<{ user: User; message?: string }>>(
      AUTH_ENDPOINTS.me,
      {
        method: 'PATCH',
        token,
        body: updates,
      },
    )
    return unwrapEnvelope(raw)
  },

  changePassword: async (token, payload) => {
    const raw = await apiRequest<
      ApiSuccessEnvelope<{ passwordUpdatedAt?: string; message?: string }>
    >(AUTH_ENDPOINTS.changePassword, {
      method: 'POST',
      token,
      body: payload,
    })
    return unwrapEnvelope(raw)
  },

  setActiveContext: async (token, payload) => {
    const raw = await apiRequest<ApiSuccessEnvelope<ActiveContextApiResponse>>(
      AUTH_ENDPOINTS.activeContext,
      {
        method: 'POST',
        token,
        body: payload,
      },
    )
    return unwrapEnvelope(raw)
  },
}
