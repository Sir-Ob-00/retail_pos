import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ApiError, extractErrorMessage } from '../../../shared/api/httpClient'
import {
  businessSettingsKey,
  getInitialSystemSettings,
  migrateLegacySettings,
  SETTINGS_CHANGED,
} from '../../settings/context/settingsUtils'
import type { SystemSettings } from '../../settings/types'
import {
  authApi,
  evaluateSessionAccess,
  extractDirectSession,
  isMembershipUsable,
  mapBackendSessionToAuthSession,
  type AuthApi,
  type RegisterBusinessRequest,
} from '../api/authApi'
import { validatePasswordChange } from '../lib/passwordHelpers'
import type {
  AuthActionResult,
  AuthSession,
  BranchAssignment,
  LoginResult,
  PendingAuthChallenge,
  ResendCodeResult,
  User,
  VerifyCodeResult,
} from '../types'
import { AuthContext, type PasswordChangeInput, type ProfileUpdateInput } from './authContextDef'

const LEGACY_STORAGE_KEY = 'retail_pos_auth_session'
const SESSION_HINT_KEY = 'retail_pos_has_session'

function clearLegacyTokenStorage(): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(LEGACY_STORAGE_KEY)
    if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(LEGACY_STORAGE_KEY)
  } catch {
    // Ignore storage access errors.
  }
}

function hasSessionHint(): boolean {
  try {
    if (typeof localStorage !== 'undefined' && localStorage.getItem(SESSION_HINT_KEY) === '1') {
      return true
    }
    if (typeof sessionStorage !== 'undefined' && sessionStorage.getItem(SESSION_HINT_KEY) === '1') {
      return true
    }
  } catch {
    // Ignore storage access errors.
  }
  return false
}

function setSessionHint(active: boolean): void {
  try {
    if (typeof localStorage !== 'undefined') {
      if (active) localStorage.setItem(SESSION_HINT_KEY, '1')
      else localStorage.removeItem(SESSION_HINT_KEY)
    }
    if (typeof sessionStorage !== 'undefined') {
      if (active) sessionStorage.setItem(SESSION_HINT_KEY, '1')
      else sessionStorage.removeItem(SESSION_HINT_KEY)
    }
  } catch {
    // Ignore storage access errors.
  }
}

function countUsableBusinesses(session: AuthSession): number {
  return session.user.memberships.filter(
    (m) => m.role !== 'platform_operator' && isMembershipUsable(m),
  ).length
}

export interface AuthProviderProps {
  children: React.ReactNode
  api?: AuthApi
  initialSession?: AuthSession | null
  skipBootstrap?: boolean
}

export function AuthProvider({
  children,
  api = authApi,
  initialSession = null,
  skipBootstrap = false,
}: AuthProviderProps) {
  // Keep accessToken strictly in memory (never in localStorage).
  const [rawSession, setRawSession] = useState<AuthSession | null>(initialSession)
  const sessionRef = useRef<AuthSession | null>(initialSession)
  const [settingsSnapshot, setSettingsSnapshot] = useState<{
    session: AuthSession
    settings: SystemSettings
  } | null>(null)
  const [pendingChallenge, setPendingChallenge] = useState<PendingAuthChallenge | null>(null)
  const pendingChallengeRef = useRef<PendingAuthChallenge | null>(null)
  const [isLoading, setIsLoading] = useState(false)
  const [isHydrating, setIsHydrating] = useState(
    () => !skipBootstrap && initialSession === null && typeof window !== 'undefined' && hasSessionHint(),
  )

  const applySession = useCallback((nextSession: AuthSession | null) => {
    sessionRef.current = nextSession
    setRawSession(nextSession)
    setSessionHint(Boolean(nextSession))
    if (nextSession && typeof localStorage !== 'undefined') {
      try {
        migrateLegacySettings(localStorage, nextSession.activeBusiness.businessId)
      } catch {
        // Preserve legacy settings without blocking authentication.
      }
    }
  }, [])

  const applyPendingChallenge = useCallback((challenge: PendingAuthChallenge | null) => {
    pendingChallengeRef.current = challenge
    setPendingChallenge(challenge)
  }, [])

  /**
   * Validates role + business membership before accepting a session.
   * Rejected sessions are revoked on the server so no usable token lingers.
   */
  const acceptSession = useCallback(
    async (
      nextSession: AuthSession,
    ): Promise<{ ok: true } | { ok: false; error: string; code: string }> => {
      const access = evaluateSessionAccess(nextSession)
      if (access.ok) {
        applySession(nextSession)
        return { ok: true }
      }
      applySession(null)
      try {
        await api.logout(nextSession.token)
      } catch {
        // Best-effort revoke; the session is already discarded locally.
      }
      return {
        ok: false,
        error: access.message || 'Your account cannot access a business workspace.',
        code: (access.issue || 'NO_BUSINESS').toUpperCase(),
      }
    },
    [api, applySession],
  )

  const buildSuccessResult = (nextSession: AuthSession) => ({
    success: true as const,
    passwordChangeRequired: nextSession.user.passwordChangeRequired,
    multipleTenants: countUsableBusinesses(nextSession) > 1,
    role: nextSession.activeBusiness.role,
  })

  const session = useMemo(() => {
    if (!rawSession) return null
    const configured = (
      settingsSnapshot?.session === rawSession
        ? settingsSnapshot.settings
        : getInitialSystemSettings(rawSession.activeBusiness)
    ).business
    return {
      ...rawSession,
      activeBusiness: {
        ...rawSession.activeBusiness,
        currency: configured.currency,
        timezone: configured.timezone,
        businessName: configured.tradingName,
      },
    }
  }, [rawSession, settingsSnapshot])

  useEffect(() => {
    const refreshSettings = () => {
      if (rawSession) {
        setSettingsSnapshot({
          session: rawSession,
          settings: getInitialSystemSettings(rawSession.activeBusiness),
        })
      }
    }
    const handleStorage = (event: StorageEvent) => {
      if (
        event.key === null ||
        event.key === businessSettingsKey(rawSession?.activeBusiness.businessId || '')
      ) {
        refreshSettings()
      }
    }
    window.addEventListener(SETTINGS_CHANGED, refreshSettings)
    window.addEventListener('storage', handleStorage)
    return () => {
      window.removeEventListener(SETTINGS_CHANGED, refreshSettings)
      window.removeEventListener('storage', handleStorage)
    }
  }, [rawSession])

  // Bootstrap CSRF cookie/token and restore session from HttpOnly rp_refresh cookie only when a prior session exists.
  useEffect(() => {
    clearLegacyTokenStorage()
    if (skipBootstrap || initialSession !== null || !hasSessionHint()) return
    let active = true
    ;(async () => {
      try {
        await api.getCsrfToken()
        const refreshed = await api.refresh()
        if (!active) return
        await acceptSession(mapBackendSessionToAuthSession(refreshed, sessionRef.current))
      } catch {
        if (!active) return
        applySession(null)
      } finally {
        if (active) setIsHydrating(false)
      }
    })()

    return () => {
      active = false
    }
  }, [api, acceptSession, applySession, initialSession, skipBootstrap])

  // Proactively refresh the in-memory access token shortly before it expires.
  useEffect(() => {
    if (skipBootstrap || !rawSession?.expiresAt) return
    const expiresMs = Date.parse(rawSession.expiresAt)
    if (!Number.isFinite(expiresMs)) return
    const delayMs = Math.max(5_000, expiresMs - Date.now() - 120_000)
    const timer = window.setTimeout(() => {
      void api
        .refresh()
        .then((refreshed) => {
          void acceptSession(mapBackendSessionToAuthSession(refreshed, sessionRef.current))
        })
        .catch((cause) => {
          if (cause instanceof ApiError && cause.status === 401) {
            applySession(null)
          }
        })
    }, delayMs)
    return () => window.clearTimeout(timer)
  }, [api, acceptSession, applySession, rawSession?.expiresAt, skipBootstrap])

  const refreshSession = useCallback(async (): Promise<boolean> => {
    try {
      const refreshed = await api.refresh()
      const result = await acceptSession(
        mapBackendSessionToAuthSession(refreshed, sessionRef.current),
      )
      return result.ok
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        applySession(null)
      }
      return false
    }
  }, [api, acceptSession, applySession])

  const login = useCallback(
    async (email: string, password: string, rememberMe = true): Promise<LoginResult> => {
      setIsLoading(true)
      try {
        const normalizedEmail = email.trim().toLowerCase()
        const response = await api.login({
          email: normalizedEmail,
          password,
          rememberMe,
        })

        if (response.challenge) {
          applyPendingChallenge({
            ...response.challenge,
            flow: 'login',
            email: normalizedEmail,
          })
          return { success: true, otpRequired: true }
        }

        const directSession = extractDirectSession(response, sessionRef.current)
        if (!directSession) {
          return {
            success: false,
            error: 'Authentication response was incomplete. Please try again.',
          }
        }

        applyPendingChallenge(null)
        const accepted = await acceptSession(directSession)
        if (!accepted.ok) return { success: false, error: accepted.error, code: accepted.code }
        return buildSuccessResult(directSession)
      } catch (cause) {
        return {
          success: false,
          error: extractErrorMessage(cause, 'Invalid email or password. Please try again.'),
          code: cause instanceof ApiError ? cause.code : undefined,
        }
      } finally {
        setIsLoading(false)
      }
    },
    [api, acceptSession, applyPendingChallenge],
  )

  const registerBusiness = useCallback(
    async (details: RegisterBusinessRequest): Promise<LoginResult> => {
      setIsLoading(true)
      try {
        const normalizedEmail = details.email.trim().toLowerCase()
        const response = await api.registerBusiness({
          ...details,
          email: normalizedEmail,
        })

        if (response.challenge) {
          applyPendingChallenge({
            ...response.challenge,
            flow: 'register',
            email: normalizedEmail,
          })
          return { success: true, otpRequired: true }
        }

        const directSession = extractDirectSession(response, sessionRef.current)
        if (!directSession) {
          return {
            success: false,
            error: 'Registration completed, but no verification challenge was returned.',
          }
        }

        applyPendingChallenge(null)
        const accepted = await acceptSession(directSession)
        if (!accepted.ok) return { success: false, error: accepted.error, code: accepted.code }
        return buildSuccessResult(directSession)
      } catch (cause) {
        return {
          success: false,
          error: extractErrorMessage(cause, 'Failed to create business account. Please try again.'),
          code: cause instanceof ApiError ? cause.code : undefined,
        }
      } finally {
        setIsLoading(false)
      }
    },
    [api, acceptSession, applyPendingChallenge],
  )

  const verifyAuthCode = useCallback(
    async (code: string): Promise<VerifyCodeResult> => {
      const challenge = pendingChallengeRef.current
      if (!challenge) {
        return {
          success: false,
          code: 'CHALLENGE_EXPIRED',
          error: 'No verification challenge is active. Please sign in again.',
        }
      }

      const trimmedCode = code.trim()
      if (!/^\d{6}$/.test(trimmedCode)) {
        return { success: false, error: 'Please enter the 6-digit code sent to your email.' }
      }

      setIsLoading(true)
      try {
        const data = await api.verifyChallenge({
          challengeId: challenge.challengeId,
          method: 'email_otp',
          code: trimmedCode,
        })

        const nextSession = mapBackendSessionToAuthSession(data, sessionRef.current)
        applyPendingChallenge(null)
        const accepted = await acceptSession(nextSession)
        if (!accepted.ok) {
          return { success: false, error: accepted.error, code: accepted.code }
        }

        return buildSuccessResult(nextSession)
      } catch (cause) {
        const apiErr = cause instanceof ApiError ? cause : null
        return {
          success: false,
          error: extractErrorMessage(cause, 'The verification code is incorrect. Please try again.'),
          code: apiErr?.code,
          attemptsRemaining: apiErr?.details?.attemptsRemaining,
        }
      } finally {
        setIsLoading(false)
      }
    },
    [api, acceptSession, applyPendingChallenge],
  )

  const resendAuthCode = useCallback(async (): Promise<ResendCodeResult> => {
    const challenge = pendingChallengeRef.current
    if (!challenge) {
      return {
        success: false,
        code: 'CHALLENGE_EXPIRED',
        error: 'This verification challenge has expired. Please sign in again.',
      }
    }

    setIsLoading(true)
    try {
      const data = await api.resendChallenge({ challengeId: challenge.challengeId })
      const updatedChallenge: PendingAuthChallenge = {
        ...data.challenge,
        flow: challenge.flow,
        email: challenge.email,
      }
      applyPendingChallenge(updatedChallenge)
      return { success: true, challenge: data.challenge }
    } catch (cause) {
      const apiErr = cause instanceof ApiError ? cause : null
      return {
        success: false,
        error: extractErrorMessage(cause, 'Unable to resend verification code right now.'),
        code: apiErr?.code,
        retryAfterSeconds: apiErr?.details?.retryAfterSeconds,
      }
    } finally {
      setIsLoading(false)
    }
  }, [api, applyPendingChallenge])

  const cancelAuthChallenge = useCallback(() => {
    applyPendingChallenge(null)
  }, [applyPendingChallenge])

  const logout = useCallback(async () => {
    const token = sessionRef.current?.token
    applySession(null)
    applyPendingChallenge(null)
    clearLegacyTokenStorage()
    try {
      await api.logout(token)
    } catch {
      // Local session is already cleared; ignore transport errors during sign-out.
    }
  }, [api, applyPendingChallenge, applySession])

  const setActiveTenant = useCallback(
    async (businessId: string, branchId?: string) => {
      const current = sessionRef.current
      if (!current) return

      const membership = current.user.memberships.find((m) => m.businessId === businessId)
      if (!membership) {
        throw new Error('Access denied: you do not belong to this business.')
      }
      if (!isMembershipUsable(membership)) {
        throw new Error(
          membership.businessStatus === 'closed'
            ? 'This business account has been closed and can no longer be accessed.'
            : 'This business account is suspended. Please contact the business owner or support.',
        )
      }

      let selectedBranch: BranchAssignment | undefined
      if (branchId) {
        selectedBranch = membership.branches.find((b) => b.id === branchId)
        if (!selectedBranch) {
          throw new Error('Access denied: you are not assigned to this shop.')
        }
      } else {
        selectedBranch = membership.branches[0]
      }

      const response = await api.setActiveContext(current.token, {
        businessId,
        branchId: selectedBranch?.id,
      })

      const latest = sessionRef.current ?? current
      const updatedSession: AuthSession = {
        ...latest,
        activeBusiness: response.activeBusiness ?? membership,
        activeBranch: response.activeBranch ?? selectedBranch,
        token: response.accessToken ?? latest.token,
      }

      applySession(updatedSession)
    },
    [api, applySession],
  )

  const updateProfile = useCallback(
    async (updates: ProfileUpdateInput): Promise<AuthActionResult> => {
      const current = sessionRef.current
      if (!current) {
        return { ok: false, message: 'Sign in before updating your profile.' }
      }

      const cleanPatch: ProfileUpdateInput = {}
      if (updates.fullName !== undefined) {
        const trimmed = updates.fullName.trim()
        if (!trimmed) return { ok: false, message: 'Full name is required.' }
        cleanPatch.fullName = trimmed
      }
      if (updates.phone !== undefined) cleanPatch.phone = updates.phone.trim()
      if (updates.jobTitle !== undefined) cleanPatch.jobTitle = updates.jobTitle.trim()
      if (updates.bio !== undefined) cleanPatch.bio = updates.bio.trim()
      if (updates.avatarUrl !== undefined) cleanPatch.avatarUrl = updates.avatarUrl
      if (updates.mfaEnabled !== undefined) cleanPatch.mfaEnabled = updates.mfaEnabled

      setIsLoading(true)
      try {
        const response = await api.updateProfile(current.token, cleanPatch)
        const latest = sessionRef.current ?? current
        const updatedUser: User = response.user
          ? { ...latest.user, ...response.user, memberships: latest.user.memberships }
          : { ...latest.user, ...cleanPatch }
        applySession({ ...latest, user: updatedUser })
        return { ok: true, message: response.message || 'Your profile has been updated.' }
      } catch (cause) {
        return {
          ok: false,
          message: extractErrorMessage(cause, 'Unable to update your profile. Please try again.'),
        }
      } finally {
        setIsLoading(false)
      }
    },
    [api, applySession],
  )

  const changePassword = useCallback(
    async (input: PasswordChangeInput): Promise<AuthActionResult> => {
      const current = sessionRef.current
      if (!current) {
        return { ok: false, message: 'Sign in before changing your password.' }
      }

      const validationError = validatePasswordChange(input)
      if (validationError) return { ok: false, message: validationError }

      setIsLoading(true)
      try {
        const response = await api.changePassword(current.token, {
          currentPassword: input.currentPassword,
          newPassword: input.newPassword,
        })
        const latest = sessionRef.current ?? current
        const updatedUser: User = {
          ...latest.user,
          passwordChangeRequired: false,
          passwordUpdatedAt: response.passwordUpdatedAt ?? new Date().toISOString(),
        }
        applySession({ ...latest, user: updatedUser })
        return {
          ok: true,
          message:
            response.message ||
            'Password updated successfully. Use your new password on next sign-in.',
        }
      } catch (cause) {
        return {
          ok: false,
          message: extractErrorMessage(cause, 'Unable to update password. Please try again.'),
        }
      } finally {
        setIsLoading(false)
      }
    },
    [api, applySession],
  )

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        isAuthenticated: Boolean(session),
        isLoading,
        isHydrating,
        pendingChallenge,
        login,
        registerBusiness,
        verifyAuthCode,
        resendAuthCode,
        cancelAuthChallenge,
        logout,
        setActiveTenant,
        updateProfile,
        changePassword,
        refreshSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}
