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
  normalizeMfaChallenge,
  normalizeSessionResponse,
  type AcceptInvitationPayload,
  type AuthApi,
  type RegisterBusinessRequest,
} from '../api/authApi'
import { validatePasswordChange } from '../lib/passwordHelpers'
import type {
  AuthActionResult,
  AuthSession,
  BranchAssignment,
  LoginResult,
  PendingMfaChallenge,
  User,
  VerifyMfaResult,
} from '../types'
import { AuthContext, type PasswordChangeInput, type ProfileUpdateInput } from './authContextDef'

const STORAGE_KEY = 'retail_pos_auth_session'

function readStoredSession(): AuthSession | null {
  try {
    const raw =
      (typeof localStorage !== 'undefined' && localStorage.getItem(STORAGE_KEY)) ||
      (typeof sessionStorage !== 'undefined' && sessionStorage.getItem(STORAGE_KEY))
    if (!raw) {
      if (typeof localStorage !== 'undefined') {
        try {
          migrateLegacySettings(localStorage)
        } catch {
          // Preserve unreadable legacy data.
        }
      }
      return null
    }
    const parsed = JSON.parse(raw) as AuthSession
    if (!parsed?.token || !parsed?.user || !parsed?.activeBusiness) return null
    if (typeof localStorage !== 'undefined') {
      try {
        migrateLegacySettings(localStorage, parsed.activeBusiness.businessId)
      } catch {
        // Preserve legacy data without blocking sign-in.
      }
    }
    return parsed
  } catch {
    return null
  }
}

function clearStoredSession(): void {
  try {
    if (typeof localStorage !== 'undefined') localStorage.removeItem(STORAGE_KEY)
    if (typeof sessionStorage !== 'undefined') sessionStorage.removeItem(STORAGE_KEY)
  } catch {
    // Ignore storage removal errors.
  }
}

function isRememberedSession(): boolean {
  try {
    if (typeof localStorage !== 'undefined' && localStorage.getItem(STORAGE_KEY)) return true
    if (typeof sessionStorage !== 'undefined' && sessionStorage.getItem(STORAGE_KEY)) return false
  } catch {
    // Default to remember when storage cannot be probed.
  }
  return true
}

export interface AuthProviderProps {
  children: React.ReactNode
  api?: AuthApi
}

export function AuthProvider({ children, api = authApi }: AuthProviderProps) {
  const [rawSession, setRawSession] = useState<AuthSession | null>(readStoredSession)
  const sessionRef = useRef<AuthSession | null>(rawSession)
  const [settingsSnapshot, setSettingsSnapshot] = useState<{
    session: AuthSession
    settings: SystemSettings
  } | null>(null)
  const pendingRemember = useRef(true)
  const [pendingMfa, setPendingMfa] = useState<PendingMfaChallenge | null>(null)
  const [isLoading, setIsLoading] = useState(false)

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

  const persistSession = useCallback((newSession: AuthSession, rememberMe = true) => {
    sessionRef.current = newSession
    setRawSession(newSession)
    try {
      const serialized = JSON.stringify(newSession)
      clearStoredSession()
      if (rememberMe && typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, serialized)
      } else if (typeof sessionStorage !== 'undefined') {
        sessionStorage.setItem(STORAGE_KEY, serialized)
      }
    } catch {
      // Keep in-memory session when browser storage is unavailable.
    }
  }, [])

  const clearSessionState = useCallback(() => {
    sessionRef.current = null
    clearStoredSession()
    setRawSession(null)
    setPendingMfa(null)
  }, [])

  const refreshSession = useCallback(async () => {
    const current = sessionRef.current
    if (!current?.token) return
    try {
      const data = await api.getCurrentUser(current.token)
      const latest = sessionRef.current ?? current
      const activeBusiness =
        data.activeBusiness ??
        data.user.memberships.find((m) => m.businessId === latest.activeBusiness.businessId) ??
        data.user.memberships[0]
      if (!activeBusiness) {
        clearSessionState()
        return
      }
      const activeBranch =
        data.activeBranch ??
        activeBusiness.branches.find((b) => b.id === latest.activeBranch?.id) ??
        activeBusiness.branches[0]

      persistSession(
        {
          ...latest,
          user: data.user,
          activeBusiness,
          activeBranch,
        },
        isRememberedSession(),
      )
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) {
        clearSessionState()
      }
    }
  }, [api, clearSessionState, persistSession])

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

        const mfaChallenge = normalizeMfaChallenge(response, normalizedEmail)
        if (mfaChallenge) {
          pendingRemember.current = rememberMe
          setPendingMfa(mfaChallenge)
          return { success: true, mfaRequired: true, role: mfaChallenge.role }
        }

        const nextSession = normalizeSessionResponse(response)
        if (!nextSession) {
          return {
            success: false,
            error: 'Authentication response was incomplete. Please try again.',
          }
        }

        setPendingMfa(null)
        persistSession(nextSession, rememberMe)
        return {
          success: true,
          multipleTenants: response.multipleTenants ?? nextSession.user.memberships.length > 1,
          role: nextSession.activeBusiness.role,
        }
      } catch (cause) {
        return {
          success: false,
          error: extractErrorMessage(cause, 'Invalid email or password. Please try again.'),
        }
      } finally {
        setIsLoading(false)
      }
    },
    [api, persistSession],
  )

  const verifyMfa = useCallback(
    async (code: string, isBackupCode = false): Promise<VerifyMfaResult> => {
      if (!pendingMfa) {
        return { success: false, error: 'No MFA challenge is active. Please sign in again.' }
      }

      const trimmedCode = code.trim()
      if (!isBackupCode && !/^\d{6}$/.test(trimmedCode)) {
        return { success: false, error: 'Please enter a valid 6-digit verification code.' }
      }
      if (isBackupCode && !/^[A-Za-z0-9]{4}-?[A-Za-z0-9]{4}$/.test(trimmedCode)) {
        return { success: false, error: 'Please enter a valid 8-character backup recovery code.' }
      }

      setIsLoading(true)
      try {
        const response = await api.verifyMfa({
          challengeId: pendingMfa.challengeId,
          code: trimmedCode,
          isBackupCode,
        })

        const nextSession = normalizeSessionResponse(response)
        if (!nextSession) {
          return {
            success: false,
            error: 'Verification response was incomplete. Please try again.',
          }
        }

        persistSession(nextSession, pendingRemember.current)
        setPendingMfa(null)
        return {
          success: true,
          multipleTenants: response.multipleTenants ?? nextSession.user.memberships.length > 1,
          role: nextSession.activeBusiness.role,
        }
      } catch (cause) {
        return {
          success: false,
          error: extractErrorMessage(cause, 'Invalid verification code. Please try again.'),
        }
      } finally {
        setIsLoading(false)
      }
    },
    [api, pendingMfa, persistSession],
  )

  const logout = useCallback(async () => {
    const token = sessionRef.current?.token
    clearSessionState()
    if (!token) return
    try {
      await api.logout(token)
    } catch {
      // Local session is already cleared; ignore transport errors during sign-out.
    }
  }, [api, clearSessionState])

  const setActiveTenant = useCallback(
    async (businessId: string, branchId?: string) => {
      const current = sessionRef.current
      if (!current) return

      const membership = current.user.memberships.find((m) => m.businessId === businessId)
      if (!membership) {
        throw new Error('Access denied: you do not belong to this business.')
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
        token: response.token ?? latest.token,
      }

      persistSession(updatedSession, isRememberedSession())
    },
    [api, persistSession],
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
        const updatedUser: User = response.user ?? { ...latest.user, ...cleanPatch }
        persistSession({ ...latest, user: updatedUser }, isRememberedSession())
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
    [api, persistSession],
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
          passwordUpdatedAt: response.passwordUpdatedAt ?? new Date().toISOString(),
        }
        persistSession({ ...latest, user: updatedUser }, isRememberedSession())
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
    [api, persistSession],
  )

  const registerBusiness = useCallback(
    async (details: RegisterBusinessRequest): Promise<LoginResult> => {
      setIsLoading(true)
      try {
        const normalizedEmail = details.email.trim().toLowerCase()
        const response = await api.registerBusiness({
          ...details,
          ownerName: details.ownerName.trim(),
          email: normalizedEmail,
          businessName: details.businessName.trim(),
          firstShopName: details.firstShopName.trim(),
        })

        const mfaChallenge = normalizeMfaChallenge(response, normalizedEmail)
        if (mfaChallenge) {
          pendingRemember.current = true
          setPendingMfa(mfaChallenge)
          return { success: true, mfaRequired: true, role: mfaChallenge.role }
        }

        const nextSession = normalizeSessionResponse(response)
        if (!nextSession) {
          return {
            success: false,
            error: 'Registration completed, but no session was returned. Please sign in.',
          }
        }

        persistSession(nextSession, true)
        return {
          success: true,
          multipleTenants: response.multipleTenants ?? nextSession.user.memberships.length > 1,
          role: nextSession.activeBusiness.role,
        }
      } catch (cause) {
        return {
          success: false,
          error: extractErrorMessage(cause, 'Failed to create business account. Please try again.'),
        }
      } finally {
        setIsLoading(false)
      }
    },
    [api, persistSession],
  )

  const acceptInvitation = useCallback(
    async (token: string, payload: AcceptInvitationPayload): Promise<LoginResult> => {
      setIsLoading(true)
      try {
        const response = await api.acceptInvitation(token, {
          fullName: payload.fullName.trim(),
          password: payload.password,
        })

        const nextSession = normalizeSessionResponse(response)
        if (!nextSession) {
          return {
            success: false,
            error: 'Account activated, but no session was returned. Please sign in.',
          }
        }

        persistSession(nextSession, true)
        return {
          success: true,
          multipleTenants: response.multipleTenants ?? nextSession.user.memberships.length > 1,
          role: nextSession.activeBusiness.role,
        }
      } catch (cause) {
        return {
          success: false,
          error: extractErrorMessage(cause, 'Unable to accept invitation. Please try again.'),
        }
      } finally {
        setIsLoading(false)
      }
    },
    [api, persistSession],
  )

  const unlockSession = useCallback(
    async (payload: { password: string; code?: string }): Promise<AuthActionResult> => {
      const current = sessionRef.current
      if (!current) {
        return { ok: false, message: 'Your session has ended. Please sign in again.' }
      }
      try {
        await api.unlockSession(current.token, payload)
        return { ok: true, message: 'Session unlocked.' }
      } catch (cause) {
        return {
          ok: false,
          message: extractErrorMessage(cause, 'Invalid credentials. Please try again.'),
        }
      }
    },
    [api],
  )

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        isAuthenticated: Boolean(session),
        isLoading,
        pendingMfa,
        login,
        logout,
        verifyMfa,
        setActiveTenant,
        updateProfile,
        changePassword,
        registerBusiness,
        acceptInvitation,
        unlockSession,
        refreshSession,
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}
