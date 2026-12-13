export interface PasswordChangeValidationInput {
  currentPassword: string
  newPassword: string
  confirmPassword: string
}

export function validateBackendPassword(password: string): string | null {
  if (password.length < 8 || password.length > 72) {
    return 'Password must be between 8 and 72 characters long.'
  }
  if (!/[a-z]/.test(password)) {
    return 'Password must include at least one lowercase letter.'
  }
  if (!/[A-Z]/.test(password)) {
    return 'Password must include at least one uppercase letter.'
  }
  if (!/\d/.test(password)) {
    return 'Password must include at least one number.'
  }
  if (!/[^A-Za-z0-9]/.test(password)) {
    return 'Password must include at least one symbol (e.g. !@#$%).'
  }
  return null
}

export function validatePasswordChange(input: PasswordChangeValidationInput): string | null {
  const { currentPassword, newPassword, confirmPassword } = input
  if (!currentPassword) return 'Enter your current password.'
  const policyError = validateBackendPassword(newPassword)
  if (policyError) return policyError.replace(/^Password/, 'New password')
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
  if (/[^A-Za-z0-9]/.test(password)) score += 1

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

export function secondsUntil(isoDate?: string, now = Date.now()): number {
  if (!isoDate) return 0
  const target = Date.parse(isoDate)
  if (!Number.isFinite(target)) return 0
  return Math.max(0, Math.ceil((target - now) / 1000))
}
