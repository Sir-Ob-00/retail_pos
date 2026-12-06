import type { SystemSettings } from '../../settings/types'
import { businessSettingsKey, getInitialSystemSettings, migrateLegacySettings, SETTINGS_CHANGED } from '../../settings/context/settingsUtils'
import React, { useEffect, useMemo, useRef, useState } from 'react'
import { STAFF_CHANGED, storedStaffUser } from '../../staff/lib/staffAccess'
import {
  applyProfileOverride,
  getExpectedPassword,
  loadRegisteredUser,
  saveRegisteredUser,
  saveUserProfileOverride,
  validatePasswordChange,
} from '../lib/profileStorage'
import type { AuthSession, BusinessMembership, BranchAssignment, LoginResult, User } from '../types'
import { AuthContext, type PasswordChangeInput, type ProfileUpdateInput } from './authContextDef'
import { STAFF_DEMO_USERS } from '../data/demoAccounts'

const DEMO_USERS: Record<string, User> = {
  ...STAFF_DEMO_USERS,
  'owner@retailpos.gh': {
    id: 'usr_owner_01',
    email: 'owner@retailpos.gh',
    fullName: 'Kwame Mensah',
    phone: '+233 24 123 4567',
    mfaEnabled: true,
    memberships: [
      {
        businessId: 'biz_apex_01',
        businessName: 'Apex Retailers Ghana',
        currency: 'GHS',
        timezone: 'Africa/Accra',
        role: 'business_owner',
        branches: [
          { id: 'br_osu', name: 'Osu Flagship Shop', code: 'OSU-01', isHeadquarters: true },
          { id: 'br_east_legon', name: 'East Legon Branch', code: 'EL-02' },
        ],
      },
    ],
  },
  'manager@retailpos.gh': {
    id: 'usr_mgr_01',
    email: 'manager@retailpos.gh',
    fullName: 'Abena Osei',
    phone: '+233 20 987 6543',
    mfaEnabled: false,
    memberships: [
      {
        businessId: 'biz_apex_01',
        businessName: 'Apex Retailers Ghana',
        currency: 'GHS',
        timezone: 'Africa/Accra',
        role: 'branch_manager',
        branches: [
          { id: 'br_osu', name: 'Osu Flagship Shop', code: 'OSU-01', isHeadquarters: true },
        ],
      },
    ],
  },
  'multi@retailpos.gh': {
    id: 'usr_multi_01',
    email: 'multi@retailpos.gh',
    fullName: 'Kofi Addo',
    phone: '+233 55 444 8888',
    mfaEnabled: false,
    memberships: [
      {
        businessId: 'biz_apex_01',
        businessName: 'Apex Retailers Ghana',
        currency: 'GHS',
        timezone: 'Africa/Accra',
        role: 'business_owner',
        branches: [
          { id: 'br_osu', name: 'Osu Flagship Shop', code: 'OSU-01', isHeadquarters: true },
        ],
      },
      {
        businessId: 'biz_coast_02',
        businessName: 'Coastal Supermarkets',
        currency: 'GHS',
        timezone: 'Africa/Accra',
        role: 'branch_manager',
        branches: [
          { id: 'br_takoradi', name: 'Takoradi Harbour Branch', code: 'TKD-01' },
        ],
      },
    ],
  },
}

const STORAGE_KEY = 'retail_pos_auth_session'

function getInitialSession(): AuthSession | null {
  try {
    const stored = localStorage.getItem(STORAGE_KEY) || sessionStorage.getItem(STORAGE_KEY)
    if (stored) {
      const parsed = JSON.parse(stored) as AuthSession
      try { migrateLegacySettings(localStorage, parsed.activeBusiness.businessId) } catch { /* Preserve legacy data without blocking sign-in. */ }
      const staff = storedStaffUser(parsed.user.email)
      if (staff === null) return null
      const canonicalUser = staff || loadRegisteredUser(parsed.user.email) || DEMO_USERS[parsed.user.email]
      if (canonicalUser) {
        const mergedUser = applyProfileOverride(canonicalUser)
        const membership = mergedUser.memberships.find((m) => m.businessId === parsed.activeBusiness.businessId)
        if (!membership) return null
        return { ...parsed, user: mergedUser, activeBusiness: membership, activeBranch: membership.branches.find((b) => b.id === parsed.activeBranch?.id) || membership.branches[0] }
      }
      return { ...parsed, user: applyProfileOverride(parsed.user) }
    }
  } catch (e) {
    console.error('Failed to parse initial auth session:', e)
  }
  try { migrateLegacySettings(localStorage) } catch { /* Preserve unreadable legacy data. */ }
  return null
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [rawSession, setSession] = useState<AuthSession | null>(getInitialSession)
  const [settingsSnapshot, setSettingsSnapshot] = useState<{ session: AuthSession; settings: SystemSettings } | null>(null)
  const session = useMemo(() => {
    if (!rawSession) return null
    const configured = (settingsSnapshot?.session === rawSession ? settingsSnapshot.settings : getInitialSystemSettings(rawSession.activeBusiness)).business
    return { ...rawSession, activeBusiness: { ...rawSession.activeBusiness, currency: configured.currency, timezone: configured.timezone, businessName: configured.tradingName } }
  }, [rawSession, settingsSnapshot])
  useEffect(() => {
    const refresh = () => { if (rawSession) setSettingsSnapshot({ session: rawSession, settings: getInitialSystemSettings(rawSession.activeBusiness) }) }
    const storage = (event: StorageEvent) => { if (event.key === null || event.key === businessSettingsKey(rawSession?.activeBusiness.businessId || '')) refresh() }
    window.addEventListener(SETTINGS_CHANGED, refresh)
    window.addEventListener('storage', storage)
    return () => { window.removeEventListener(SETTINGS_CHANGED, refresh); window.removeEventListener('storage', storage) }
  }, [rawSession])
  const pendingRemember = useRef(true)
  const [pendingMfaUser, setPendingMfaUser] = useState<User | null>(null)
  const [isLoading, setIsLoading] = useState(false)

  useEffect(() => {
    const refresh = () => setSession((current) => {
      if (!current) return current
      const updated = storedStaffUser(current.user.email)
      if (updated === undefined) return current
      const membership = updated?.memberships.find((m) => m.businessId === current.activeBusiness.businessId)
      if (updated && !membership) return current
      const next = updated && membership ? { ...current, user: applyProfileOverride(updated), activeBusiness: membership, activeBranch: membership.branches.find((b) => b.id === current.activeBranch?.id) || membership.branches[0] } : null
      if (JSON.stringify(next) === JSON.stringify(current)) return current
      const storage = localStorage.getItem(STORAGE_KEY) ? localStorage : sessionStorage
      if (next) storage.setItem(STORAGE_KEY, JSON.stringify(next))
      else { localStorage.removeItem(STORAGE_KEY); sessionStorage.removeItem(STORAGE_KEY) }
      return next
    })
    window.addEventListener(STAFF_CHANGED, refresh)
    window.addEventListener('storage', refresh)
    return () => { window.removeEventListener(STAFF_CHANGED, refresh); window.removeEventListener('storage', refresh) }
  }, [])

  const persistSession = (newSession: AuthSession, rememberMe = true) => {
    setSession(newSession)
    const serialized = JSON.stringify(newSession)
    localStorage.removeItem(STORAGE_KEY)
    sessionStorage.removeItem(STORAGE_KEY)
    if (rememberMe) {
      localStorage.setItem(STORAGE_KEY, serialized)
    } else {
      sessionStorage.setItem(STORAGE_KEY, serialized)
    }
  }

  const login = async (
    email: string,
    password: string,
    rememberMe = true,
  ): Promise<LoginResult> => {
    setIsLoading(true)
    await new Promise((resolve) => setTimeout(resolve, 600))

    const normalizedEmail = email.trim().toLowerCase()
    const staff = storedStaffUser(normalizedEmail)
    if (staff === null) {
      setIsLoading(false)
      return { success: false, error: 'Staff access is pending, expired, or revoked. Contact the business owner.' }
    }
    const rawFoundUser = staff || loadRegisteredUser(normalizedEmail) || DEMO_USERS[normalizedEmail]
    const foundUser = rawFoundUser ? applyProfileOverride(rawFoundUser) : undefined

    if (!foundUser) {
      if (password.length < 6) {
        setIsLoading(false)
        return { success: false, error: 'Password must be at least 6 characters.' }
      }

      const fallbackUser: User = {
        id: `usr_${Date.now()}`,
        email: normalizedEmail,
        fullName: normalizedEmail.split('@')[0].toUpperCase(),
        mfaEnabled: false,
        memberships: [
          {
            businessId: 'biz_custom_01',
            businessName: 'My Retail Enterprise',
            currency: 'GHS',
            timezone: 'Africa/Accra',
            role: 'business_owner',
            branches: [
              { id: 'br_main', name: 'Main Shop', code: 'MAIN-01', isHeadquarters: true },
            ],
          },
        ],
      }

      persistSession(
        {
          user: fallbackUser,
          activeBusiness: fallbackUser.memberships[0],
          activeBranch: fallbackUser.memberships[0].branches[0],
          token: `jwt_mock_${Date.now()}`,
        },
        rememberMe,
      )
      setIsLoading(false)
      return { success: true, role: fallbackUser.memberships[0].role }
    }

    const expectedPassword = getExpectedPassword(normalizedEmail)
    if (password !== expectedPassword) {
      setIsLoading(false)
      return {
        success: false,
        error: 'Invalid email or password. Please verify your credentials.',
      }
    }

    if (foundUser.mfaEnabled || (foundUser.memberships.some((m) => getInitialSystemSettings(m).security.enforceMfaForManagers && ['business_owner', 'branch_manager', 'platform_operator'].includes(m.role)))) {
      pendingRemember.current = rememberMe
      setPendingMfaUser(foundUser)
      setIsLoading(false)
      return { success: true, mfaRequired: true, role: foundUser.memberships[0]?.role }
    }

    if (foundUser.memberships.length > 1) {
      const activeBiz = foundUser.memberships[0]
      persistSession(
        {
          user: foundUser,
          activeBusiness: activeBiz,
          activeBranch: activeBiz.branches[0],
          token: `jwt_mock_${Date.now()}`,
        },
        rememberMe,
      )
      setIsLoading(false)
      return { success: true, multipleTenants: true, role: activeBiz.role }
    }

    const defaultBiz = foundUser.memberships[0]
    persistSession(
      {
        user: foundUser,
        activeBusiness: defaultBiz,
        activeBranch: defaultBiz.branches[0],
        token: `jwt_mock_${Date.now()}`,
      },
      rememberMe,
    )

    setIsLoading(false)
    return { success: true, role: defaultBiz.role }
  }

  const verifyMfa = async (code: string): Promise<{ success: boolean; error?: string }> => {
    setIsLoading(true)
    await new Promise((resolve) => setTimeout(resolve, 500))

    if (!pendingMfaUser) {
      setIsLoading(false)
      return { success: false, error: 'No MFA challenge pending.' }
    }

    const trimmedCode = code.trim()
    const isTotp = /^\d{6}$/.test(trimmedCode)
    const isBackup = /^[A-Za-z0-9]{4}-?[A-Za-z0-9]{4}$/.test(trimmedCode)
    if (!isTotp && !isBackup) {
      setIsLoading(false)
      return { success: false, error: 'Please enter a valid 6-digit verification code or 8-character backup code.' }
    }

    const currentStaff = storedStaffUser(pendingMfaUser.email)
    if (currentStaff === null) {
      setPendingMfaUser(null)
      setIsLoading(false)
      return { success: false, error: 'Staff access is no longer active. Contact the business owner.' }
    }
    const verifiedUser = applyProfileOverride(currentStaff || pendingMfaUser)
    const defaultBiz = verifiedUser.memberships[0]
    persistSession({
      user: verifiedUser,
      activeBusiness: defaultBiz,
      activeBranch: defaultBiz.branches[0],
      token: `jwt_mock_${Date.now()}`,
    }, pendingRemember.current)

    setPendingMfaUser(null)
    setIsLoading(false)
    return { success: true }
  }

  const logout = () => {
    localStorage.removeItem(STORAGE_KEY)
    sessionStorage.removeItem(STORAGE_KEY)
    setSession(null)
    setPendingMfaUser(null)
  }

  const setActiveTenant = (businessId: string, branchId?: string) => {
    if (!session) return

    const membership = session.user.memberships.find((m) => m.businessId === businessId)
    if (!membership) return

    let selectedBranch: BranchAssignment | undefined
    if (branchId) {
      selectedBranch = membership.branches.find((b) => b.id === branchId)
      if (!selectedBranch) throw new Error('Access denied: you are not assigned to this shop.')
    } else {
      selectedBranch = membership.branches[0]
    }

    const updatedSession: AuthSession = {
      ...session,
      activeBusiness: membership,
      activeBranch: selectedBranch,
    }

    persistSession(updatedSession)
  }

  const previewDemoAccount = (email: string) => {
    const staff = storedStaffUser(email)
    if (staff === null) throw new Error('This staff account is not active.')
    const rawDemoUser = staff || DEMO_USERS[email]
    const demoUser = rawDemoUser ? applyProfileOverride(rawDemoUser) : undefined
    if (
      !demoUser ||
      ![
        'superadmin@retailpos.gh',
        'owner@retailpos.gh',
        'sales@retailpos.gh',
        'cashier@retailpos.gh',
        'manager@retailpos.gh',
        'stockkeeper@retailpos.gh',
      ].includes(email)
    ) {
      throw new Error('Choose one of the available role demos.')
    }
    setPendingMfaUser(null)
    persistSession({ user: demoUser, activeBusiness: demoUser.memberships[0], activeBranch: demoUser.memberships[0].branches[0], token: `jwt_mock_${Date.now()}` })
  }

  const updateProfile = (updates: ProfileUpdateInput): { ok: boolean; message: string } => {
    if (!rawSession) {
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

    saveUserProfileOverride(rawSession.user.email, cleanPatch)
    const updatedUser: User = { ...rawSession.user, ...cleanPatch }
    const rememberMe = Boolean(localStorage.getItem(STORAGE_KEY) || !sessionStorage.getItem(STORAGE_KEY))
    persistSession({ ...rawSession, user: updatedUser }, rememberMe)
    return { ok: true, message: 'Your profile has been updated.' }
  }

  const changePassword = (input: PasswordChangeInput): { ok: boolean; message: string } => {
    if (!rawSession) {
      return { ok: false, message: 'Sign in before changing your password.' }
    }
    const error = validatePasswordChange({
      ...input,
      expectedPassword: getExpectedPassword(rawSession.user.email),
    })
    if (error) return { ok: false, message: error }

    const passwordUpdatedAt = new Date().toISOString()
    saveUserProfileOverride(rawSession.user.email, {
      password: input.newPassword,
      passwordUpdatedAt,
    })
    const updatedUser: User = { ...rawSession.user, passwordUpdatedAt }
    const rememberMe = Boolean(localStorage.getItem(STORAGE_KEY) || !sessionStorage.getItem(STORAGE_KEY))
    persistSession({ ...rawSession, user: updatedUser }, rememberMe)
    return { ok: true, message: 'Password updated successfully. Use your new password on next sign-in.' }
  }

  const registerBusiness = async (details: {
    ownerName: string
    email: string
    password?: string
    businessName: string
    firstShopName: string
    currency: string
    timezone: string
  }) => {
    setIsLoading(true)
    await new Promise((resolve) => setTimeout(resolve, 400))

    const normalizedEmail = details.email.trim().toLowerCase()
    const newBranch: BranchAssignment = {
      id: `br_${Date.now()}`,
      name: details.firstShopName.trim(),
      code: 'SHOP-01',
      isHeadquarters: true,
    }

    const newMembership: BusinessMembership = {
      businessId: `biz_${Date.now()}`,
      businessName: details.businessName.trim(),
      currency: details.currency,
      timezone: details.timezone,
      role: 'business_owner',
      branches: [newBranch],
    }

    const passwordUpdatedAt = details.password ? new Date().toISOString() : undefined
    const newUser: User = {
      id: `usr_${Date.now()}`,
      email: normalizedEmail,
      fullName: details.ownerName.trim(),
      memberships: [newMembership],
      mfaEnabled: false,
      ...(passwordUpdatedAt ? { passwordUpdatedAt } : {}),
    }

    saveRegisteredUser(newUser)
    if (details.password) {
      saveUserProfileOverride(normalizedEmail, {
        fullName: newUser.fullName,
        password: details.password,
        passwordUpdatedAt,
      })
    }

    persistSession({
      user: newUser,
      activeBusiness: newMembership,
      activeBranch: newBranch,
      token: `jwt_mock_${Date.now()}`,
    })

    setIsLoading(false)
  }

  return (
    <AuthContext.Provider
      value={{
        session,
        user: session?.user ?? null,
        isAuthenticated: Boolean(session),
        isLoading,
        pendingMfaUser,
        login,
        logout,
        verifyMfa,
        setActiveTenant,
        previewDemoAccount,
        updateProfile,
        changePassword,
        registerBusiness,
        activateStaffSession: (staff) => {
          const merged = applyProfileOverride(staff)
          const membership = merged.memberships[0]
          persistSession({ user: merged, activeBusiness: membership, activeBranch: membership.branches[0], token: `jwt_mock_${Date.now()}` })
        },
      }}
    >
      {children}
    </AuthContext.Provider>
  )
}
