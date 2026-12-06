import type { User } from '../types'

export const USER_PROFILES_STORAGE_KEY = 'retail_pos_user_profiles'
export const REGISTERED_USERS_STORAGE_KEY = 'retail_pos_registered_users'
export const DEFAULT_DEMO_PASSWORD = 'password123'

export interface StoredUserProfile {
  fullName?: string
  phone?: string
  jobTitle?: string
  bio?: string
  avatarUrl?: string
  mfaEnabled?: boolean
  password?: string
  passwordUpdatedAt?: string
}

function readAllProfiles(): Record<string, StoredUserProfile> {
  if (typeof localStorage === 'undefined') return {}
  try {
    const raw = localStorage.getItem(USER_PROFILES_STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as unknown
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, StoredUserProfile>) : {}
  } catch {
    return {}
  }
}

export function loadUserProfileOverride(email: string): StoredUserProfile | null {
  const key = email.trim().toLowerCase()
  if (!key) return null
  const all = readAllProfiles()
  return all[key] ?? null
}

function readRegisteredUsers(): Record<string, User> {
  if (typeof localStorage === 'undefined') return {}
  try {
    const raw = localStorage.getItem(REGISTERED_USERS_STORAGE_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as unknown
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, User>) : {}
  } catch {
    return {}
  }
}

export function loadRegisteredUser(email: string): User | null {
  const key = email.trim().toLowerCase()
  if (!key) return null
  const all = readRegisteredUsers()
  return all[key] ?? null
}

export function saveRegisteredUser(user: User): void {
  const key = user.email.trim().toLowerCase()
  if (!key || typeof localStorage === 'undefined') return
  const all = readRegisteredUsers()
  all[key] = user
  try {
    localStorage.setItem(REGISTERED_USERS_STORAGE_KEY, JSON.stringify(all))
  } catch {
    // Ignore storage quota errors
  }
}

export function saveUserProfileOverride(
  email: string,
  patch: Partial<StoredUserProfile>,
): StoredUserProfile {
  const key = email.trim().toLowerCase()
  const all = readAllProfiles()
  const next: StoredUserProfile = { ...(all[key] ?? {}), ...patch }
  all[key] = next
  if (typeof localStorage !== 'undefined') {
    try {
      localStorage.setItem(USER_PROFILES_STORAGE_KEY, JSON.stringify(all))
    } catch {
      // Ignore storage quota errors
    }
  }
  return next
}

export function applyProfileOverride(user: User): User {
  const override = loadUserProfileOverride(user.email)
  if (!override) return user
  return {
    ...user,
    ...(override.fullName !== undefined ? { fullName: override.fullName } : {}),
    ...(override.phone !== undefined ? { phone: override.phone } : {}),
    ...(override.jobTitle !== undefined ? { jobTitle: override.jobTitle } : {}),
    ...(override.bio !== undefined ? { bio: override.bio } : {}),
    ...(override.avatarUrl !== undefined ? { avatarUrl: override.avatarUrl } : {}),
    ...(override.mfaEnabled !== undefined ? { mfaEnabled: override.mfaEnabled } : {}),
    ...(override.passwordUpdatedAt !== undefined
      ? { passwordUpdatedAt: override.passwordUpdatedAt }
      : {}),
  }
}

export function getExpectedPassword(email: string): string {
  const override = loadUserProfileOverride(email)
  return override?.password || DEFAULT_DEMO_PASSWORD
}

export function validatePasswordChange(input: {
  currentPassword: string
  newPassword: string
  confirmPassword: string
  expectedPassword: string
}): string | null {
  const { currentPassword, newPassword, confirmPassword, expectedPassword } = input
  if (!currentPassword) return 'Enter your current password.'
  if (currentPassword !== expectedPassword) return 'Current password is incorrect.'
  if (newPassword.length < 8) return 'New password must be at least 8 characters long.'
  if (!/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) {
    return 'New password must include at least one letter and one number.'
  }
  if (newPassword === currentPassword) {
    return 'New password must be different from your current password.'
  }
  if (newPassword !== confirmPassword) {
    return 'New password and confirmation do not match.'
  }
  return null
}

export interface PasswordStrengthInfo {
  score: 0 | 1 | 2 | 3 | 4
  label: string
  barClass: string
  textClass: string
}

export function getPasswordStrength(password: string): PasswordStrengthInfo {
  if (!password) {
    return { score: 0, label: '', barClass: 'bg-divider', textClass: 'text-ink-muted' }
  }
  let score = 0
  if (password.length >= 8) score += 1
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1
  if (/\d/.test(password)) score += 1
  if (/[^A-Za-z0-9]/.test(password) || password.length >= 12) score += 1

  const clamped = Math.min(4, Math.max(1, score)) as 1 | 2 | 3 | 4
  if (clamped === 1) {
    return { score: 1, label: 'Weak', barClass: 'bg-rose-500', textClass: 'text-rose-700' }
  }
  if (clamped === 2) {
    return { score: 2, label: 'Fair', barClass: 'bg-amber-500', textClass: 'text-amber-700' }
  }
  if (clamped === 3) {
    return { score: 3, label: 'Good', barClass: 'bg-sky-500', textClass: 'text-sky-700' }
  }
  return { score: 4, label: 'Strong', barClass: 'bg-emerald-600', textClass: 'text-emerald-700' }
}

export function getUserInitials(name?: string): string {
  const clean = (name || '').trim()
  if (!clean) return 'U'
  return clean
    .split(/\s+/)
    .map((part) => part[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()
}
