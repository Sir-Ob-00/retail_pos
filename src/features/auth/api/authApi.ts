import {
  ApiError,
  apiRequest,
  unwrapEnvelope,
  type ApiSuccessEnvelope,
} from '../../../shared/api/httpClient'
import type {
  ActiveSupportSession,
  AuthSession,
  BranchAssignment,
  BusinessMembership,
  EmailOtpChallenge,
  SessionSubscriptionSummary,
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
  avatar: '/me/avatar',
  changePassword: '/me/password/change',
  changeEmail: '/me/email',
  mfaStatus: '/me/mfa',
  activeContext: '/me/active-context',
  pushConfig: '/me/push-subscriptions/config',
  pushSubscribe: '/me/push-subscriptions',
  pushUnsubscribe: '/me/push-subscriptions/unsubscribe',
  memberships: '/memberships',
  sessions: '/auth/sessions',
  sessionsRevokeOthers: '/auth/sessions/revoke-others',
} as const

export const ACCEPTED_TERMS_VERSION = '2026-12-01'

export interface BackendUser {
  id: string
  email: string
  fullName: string
  phone?: string | null
  jobTitle?: string | null
  bio?: string | null
  avatarUrl?: string | null
  emailVerified?: boolean
  passwordChangeRequired?: boolean
  platformRole?: 'platform_operator' | null
  passwordUpdatedAt?: string | null
  lastLoginAt?: string | null
  createdAt?: string
  version?: number
  mfaEnabled?: boolean
  mfa?: {
    enabled: boolean
    methods: string[]
  }
}

export type BackendProfileData = BackendUser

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

export interface BackendBusinessContext {
  business: {
    id: string
    name: string
    status: 'active' | 'suspended' | 'closed'
    currency: string
    currencyExponent?: number
    timezone: string
  }
  membership: {
    id: string | null
    role: UserRole
    capabilities: string[]
  }
  supportSession: ActiveSupportSession | null
  branches: BranchAssignment[]
  activeBranchId: string | null
  subscription?: SessionSubscriptionSummary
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
  phone?: string | null
  jobTitle?: string | null
  bio?: string | null
}

export interface ChangePasswordPayload {
  currentPassword: string
  newPassword: string
}

export interface ChangePasswordResponse {
  revokedSessions?: number
}

export interface ChangeEmailPayload {
  newEmail: string
  currentPassword: string
}

export interface MfaStatusResponse {
  enabled: boolean
  required: boolean
  methods: string[]
}

export interface ActiveContextPayload {
  businessId: string
  branchId: string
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

export interface PushConfigResponse {
  enabled: boolean
  publicKey: string | null
}

export interface PushSubscriptionPayload {
  endpoint: string
  keys: {
    p256dh: string
    auth: string
  }
}

export interface MembershipListItem {
  id: string
  name: string
  status: 'active' | 'suspended' | 'closed'
  currency: string
  timezone: string
  role: UserRole
}

export interface PaginatedMembershipsResponse {
  items: MembershipListItem[]
  nextCursor: string | null
  hasMore: boolean
}

export interface ActiveSessionItem {
  id: string
  deviceLabel: string
  ipAddress: string
  rememberMe: boolean
  createdAt: string
  lastUsedAt: string
  expiresAt: string
  current: boolean
}

export interface PaginatedSessionsResponse {
  items: ActiveSessionItem[]
  nextCursor: string | null
  hasMore: boolean
}

export interface RevokeOtherSessionsResponse {
  revokedCount: number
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
  getProfile: (token: string) => Promise<BackendProfileData>
  updateProfile: (token: string, updates: ProfileUpdatePayload, ifMatch: string | number) => Promise<BackendProfileData>
  uploadAvatar: (token: string, file: File) => Promise<BackendProfileData>
  deleteAvatar: (token: string) => Promise<void>
  changePassword: (token: string, payload: ChangePasswordPayload) => Promise<ChangePasswordResponse>
  requestEmailChange: (token: string, payload: ChangeEmailPayload) => Promise<EmailVerificationRequestResponse>
  getMfaStatus: (token: string) => Promise<MfaStatusResponse>
  getBusinessContext?: (token: string, businessId: string) => Promise<BackendBusinessContext>
  setActiveContext: (token: string, payload: ActiveContextPayload) => Promise<BackendBusinessContext>
  getMemberships: (token: string, params?: { cursor?: string; limit?: number }) => Promise<PaginatedMembershipsResponse>
  getPushConfig: (token: string) => Promise<PushConfigResponse>
  subscribePush: (token: string, payload: PushSubscriptionPayload) => Promise<{ endpoint: string; createdAt: string }>
  unsubscribePush: (token: string, endpoint: string) => Promise<void>
  listSessions?: (
    token: string,
    params?: { cursor?: string; limit?: number; signal?: AbortSignal },
  ) => Promise<PaginatedSessionsResponse>
  revokeOtherSessions?: (token: string, password: string) => Promise<RevokeOtherSessionsResponse>
  revokeSession?: (token: string, sessionId: string) => Promise<void>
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

export function mergeProfileIntoUser(existing: User, profile: BackendProfileData): User {
  return {
    ...existing,
    id: profile.id || existing.id,
    email: profile.email || existing.email,
    fullName: profile.fullName || existing.fullName,
    phone: profile.phone ?? undefined,
    jobTitle: profile.jobTitle ?? undefined,
    bio: profile.bio ?? undefined,
    avatarUrl: profile.avatarUrl ?? undefined,
    passwordUpdatedAt: profile.passwordUpdatedAt ?? existing.passwordUpdatedAt,
    emailVerified: profile.emailVerified ?? existing.emailVerified,
    passwordChangeRequired: profile.passwordChangeRequired ?? existing.passwordChangeRequired,
    platformRole: profile.platformRole !== undefined ? profile.platformRole : existing.platformRole,
    mfaEnabled: profile.mfaEnabled ?? profile.mfa?.enabled ?? true,
    mfaMethods: profile.mfa?.methods ?? existing.mfaMethods ?? ['email_otp'],
    lastLoginAt: profile.lastLoginAt !== undefined ? profile.lastLoginAt : existing.lastLoginAt,
    createdAt: profile.createdAt ?? existing.createdAt,
    version: profile.version !== undefined ? profile.version : existing.version,
    memberships: existing.memberships,
  }
}

export function applyBusinessContextToSession(
  session: AuthSession,
  ctx: BackendBusinessContext,
): AuthSession {
  const updatedMembership: BusinessMembership = {
    membershipId: ctx.membership.id ?? undefined,
    businessId: ctx.business.id,
    businessName: ctx.business.name,
    businessStatus: ctx.business.status,
    currency: ctx.business.currency,
    currencyExponent: ctx.business.currencyExponent,
    timezone: ctx.business.timezone,
    role: ctx.membership.role,
    branches: ctx.branches,
    capabilities: ctx.membership.capabilities,
  }

  const hasExisting = session.user.memberships.some((m) => m.businessId === ctx.business.id)
  const nextMemberships = hasExisting
    ? session.user.memberships.map((m) =>
        m.businessId === ctx.business.id ? updatedMembership : m,
      )
    : [...session.user.memberships, updatedMembership]

  const activeBranch =
    (ctx.activeBranchId
      ? ctx.branches.find((b) => b.id === ctx.activeBranchId)
      : undefined) ?? ctx.branches[0]

  return {
    ...session,
    user: {
      ...session.user,
      memberships: nextMemberships,
    },
    activeBusiness: updatedMembership,
    activeBranch,
    subscription: ctx.subscription ?? session.subscription,
    supportSession: ctx.supportSession,
  }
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

  const prevUser = previousSession?.user
  const user: User = {
    id: data.user.id,
    email: data.user.email,
    fullName: data.user.fullName,
    phone: (data.user.phone ?? prevUser?.phone) || undefined,
    jobTitle: (data.user.jobTitle ?? prevUser?.jobTitle) || undefined,
    bio: (data.user.bio ?? prevUser?.bio) || undefined,
    avatarUrl: (data.user.avatarUrl ?? prevUser?.avatarUrl) || undefined,
    emailVerified: data.user.emailVerified,
    passwordChangeRequired: data.user.passwordChangeRequired,
    platformRole: data.user.platformRole,
    passwordUpdatedAt: (data.user.passwordUpdatedAt ?? prevUser?.passwordUpdatedAt) || undefined,
    lastLoginAt: data.user.lastLoginAt !== undefined ? data.user.lastLoginAt : prevUser?.lastLoginAt,
    createdAt: data.user.createdAt ?? prevUser?.createdAt,
    version: data.user.version ?? prevUser?.version,
    mfaEnabled: data.user.mfaEnabled ?? data.user.mfa?.enabled ?? true,
    mfaMethods: data.user.mfa?.methods ?? ['email_otp'],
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
    activeBusiness: resolvedBusiness,
    activeBranch,
    subscription: previousSession?.subscription,
    supportSession: previousSession?.supportSession ?? null,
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

  getProfile: async (token) => {
    const raw = await apiRequest<ApiSuccessEnvelope<BackendProfileData>>(AUTH_ENDPOINTS.me, {
      method: 'GET',
      token,
    })
    return unwrapEnvelope(raw)
  },

  updateProfile: async (token, updates, ifMatch) => {
    const raw = await apiRequest<ApiSuccessEnvelope<BackendProfileData>>(AUTH_ENDPOINTS.me, {
      method: 'PATCH',
      token,
      ifMatch,
      body: updates,
    })
    return unwrapEnvelope(raw)
  },

  uploadAvatar: async (token, file) => {
    const formData = new FormData()
    formData.append('image', file)
    const raw = await apiRequest<ApiSuccessEnvelope<BackendProfileData>>(AUTH_ENDPOINTS.avatar, {
      method: 'PUT',
      token,
      body: formData,
    })
    return unwrapEnvelope(raw)
  },

  deleteAvatar: async (token) => {
    await apiRequest<void>(AUTH_ENDPOINTS.avatar, {
      method: 'DELETE',
      token,
    })
  },

  changePassword: async (token, payload) => {
    const raw = await apiRequest<ApiSuccessEnvelope<ChangePasswordResponse>>(
      AUTH_ENDPOINTS.changePassword,
      {
        method: 'POST',
        token,
        body: payload,
      },
    )
    return unwrapEnvelope(raw)
  },

  requestEmailChange: async (token, payload) => {
    const raw = await apiRequest<ApiSuccessEnvelope<EmailVerificationRequestResponse>>(
      AUTH_ENDPOINTS.changeEmail,
      {
        method: 'POST',
        token,
        body: {
          newEmail: payload.newEmail.trim().toLowerCase(),
          currentPassword: payload.currentPassword,
        },
      },
    )
    return unwrapEnvelope(raw)
  },

  getMfaStatus: async (token) => {
    const raw = await apiRequest<ApiSuccessEnvelope<MfaStatusResponse>>(AUTH_ENDPOINTS.mfaStatus, {
      method: 'GET',
      token,
    })
    return unwrapEnvelope(raw)
  },

  getBusinessContext: async (token, businessId) => {
    const raw = await apiRequest<ApiSuccessEnvelope<BackendBusinessContext>>(
      `/businesses/${encodeURIComponent(businessId)}/context`,
      {
        method: 'GET',
        token,
      },
    )
    return unwrapEnvelope(raw)
  },

  setActiveContext: async (token, payload) => {
    const raw = await apiRequest<ApiSuccessEnvelope<BackendBusinessContext>>(
      AUTH_ENDPOINTS.activeContext,
      {
        method: 'PUT',
        token,
        body: payload,
      },
    )
    return unwrapEnvelope(raw)
  },

  getMemberships: async (token, params) => {
    const query = new URLSearchParams()
    if (params?.cursor) query.set('cursor', params.cursor)
    if (params?.limit) query.set('limit', String(params.limit))
    const suffix = query.toString() ? `?${query.toString()}` : ''
    const raw = await apiRequest<
      ApiSuccessEnvelope<MembershipListItem[]> & {
        meta?: { nextCursor?: string | null; hasMore?: boolean }
      }
    >(`${AUTH_ENDPOINTS.memberships}${suffix}`, {
      method: 'GET',
      token,
    })
    return {
      items: unwrapEnvelope(raw),
      nextCursor: raw?.meta?.nextCursor ?? null,
      hasMore: Boolean(raw?.meta?.hasMore),
    }
  },

  getPushConfig: async (token) => {
    const raw = await apiRequest<ApiSuccessEnvelope<PushConfigResponse>>(
      AUTH_ENDPOINTS.pushConfig,
      {
        method: 'GET',
        token,
      },
    )
    return unwrapEnvelope(raw)
  },

  subscribePush: async (token, payload) => {
    const raw = await apiRequest<ApiSuccessEnvelope<{ endpoint: string; createdAt: string }>>(
      AUTH_ENDPOINTS.pushSubscribe,
      {
        method: 'POST',
        token,
        body: payload,
      },
    )
    return unwrapEnvelope(raw)
  },

  unsubscribePush: async (token, endpoint) => {
    await apiRequest<void>(AUTH_ENDPOINTS.pushUnsubscribe, {
      method: 'POST',
      token,
      body: { endpoint },
    })
  },

  listSessions: async (token, params) => {
    const query = new URLSearchParams()
    if (params?.cursor) query.set('cursor', params.cursor)
    if (params?.limit) query.set('limit', String(Math.min(100, Math.max(1, params.limit))))
    const suffix = query.toString() ? `?${query.toString()}` : ''
    const raw = await apiRequest<
      ApiSuccessEnvelope<ActiveSessionItem[]> & {
        meta?: { nextCursor?: string | null; hasMore?: boolean }
      }
    >(`${AUTH_ENDPOINTS.sessions}${suffix}`, {
      method: 'GET',
      token,
      signal: params?.signal,
    })
    return {
      items: unwrapEnvelope(raw),
      nextCursor: raw?.meta?.nextCursor ?? null,
      hasMore: Boolean(raw?.meta?.hasMore),
    }
  },

  revokeOtherSessions: async (token, password) => {
    const raw = await apiRequest<ApiSuccessEnvelope<RevokeOtherSessionsResponse>>(
      AUTH_ENDPOINTS.sessionsRevokeOthers,
      {
        method: 'POST',
        token,
        body: { password },
      },
    )
    return unwrapEnvelope(raw)
  },

  revokeSession: async (token, sessionId) => {
    await apiRequest<void>(`${AUTH_ENDPOINTS.sessions}/${encodeURIComponent(sessionId)}`, {
      method: 'DELETE',
      token,
    })
  },
}

export interface MyBusinessSummary {
  id: string
  name: string
  status: string
  currency: string
  timezone: string
  role: string
}

/** GET /businesses — the businesses the signed-in user belongs to (compact list). */
export async function listMyBusinesses(
  token: string,
  params: { cursor?: string | null; limit?: number; signal?: AbortSignal } = {},
): Promise<{ items: MyBusinessSummary[]; nextCursor: string | null; hasMore: boolean }> {
  const query = new URLSearchParams()
  if (params.cursor) query.set('cursor', params.cursor)
  if (typeof params.limit === 'number') query.set('limit', String(Math.min(100, Math.max(1, params.limit))))
  const qs = query.toString()
  const raw = await apiRequest<{ data: MyBusinessSummary[]; meta?: { nextCursor?: string | null; hasMore?: boolean } }>(
    `/businesses${qs ? `?${qs}` : ''}`,
    { method: 'GET', token, signal: params.signal },
  )
  return {
    items: Array.isArray(raw?.data) ? raw.data : [],
    nextCursor: raw?.meta?.nextCursor ?? null,
    hasMore: Boolean(raw?.meta?.hasMore),
  }
}
