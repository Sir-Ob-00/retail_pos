import { useRef, useState, type ChangeEvent, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { Alert } from '../../../shared/ui/Alert'
import {
  BuildingIcon,
  CheckCircleIcon,
  EyeIcon,
  EyeOffIcon,
  LockIcon,
  LogOutIcon,
  MailIcon,
  ShieldCheckIcon,
  StoreIcon,
} from '../../../shared/ui/icons'
import { useAuth } from '../context/useAuth'
import type { PasswordChangeInput, ProfileUpdateInput } from '../context/authContextDef'
import { ROLE_LABELS } from '../lib/permissions'
import { getPasswordStrength, getUserInitials } from '../lib/passwordHelpers'
import type { AuthActionResult, AuthSession, User } from '../types'

const MAX_AVATAR_BYTES = 2 * 1024 * 1024

function formatPasswordUpdated(raw?: string): string {
  if (!raw) return 'Not changed recently'
  const parsed = Date.parse(raw)
  if (!Number.isFinite(parsed)) return 'Recently updated'
  return new Date(parsed).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  })
}

interface ProfileContentProps {
  user: User
  session: AuthSession
  onUpdateProfile: (updates: ProfileUpdateInput) => Promise<AuthActionResult>
  onChangePassword: (input: PasswordChangeInput) => Promise<AuthActionResult>
  onSignOut: () => Promise<void>
}

function ProfileContent({
  user,
  session,
  onUpdateProfile,
  onChangePassword,
  onSignOut,
}: ProfileContentProps) {
  const fileInputRef = useRef<HTMLInputElement>(null)

  // Personal Info Form State
  const [fullName, setFullName] = useState(user.fullName || '')
  const [phone, setPhone] = useState(user.phone || '')
  const [jobTitle, setJobTitle] = useState(user.jobTitle || '')
  const [bio, setBio] = useState(user.bio || '')
  const [avatarUrl, setAvatarUrl] = useState(user.avatarUrl || '')
  const [profileFeedback, setProfileFeedback] = useState<{
    variant: 'success' | 'danger'
    message: string
  } | null>(null)
  const [savingProfile, setSavingProfile] = useState(false)

  // Password Change Form State
  const [currentPassword, setCurrentPassword] = useState('')
  const [newPassword, setNewPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [showCurrent, setShowCurrent] = useState(false)
  const [showNew, setShowNew] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [passwordFeedback, setPasswordFeedback] = useState<{
    variant: 'success' | 'danger'
    message: string
  } | null>(null)
  const [savingPassword, setSavingPassword] = useState(false)

  // MFA Feedback
  const [securityFeedback, setSecurityFeedback] = useState<{
    variant: 'success' | 'info' | 'danger'
    message: string
  } | null>(null)
  const [togglingMfa, setTogglingMfa] = useState(false)

  const roleLabel = ROLE_LABELS[session.activeBusiness.role]
  const passwordStrength = getPasswordStrength(newPassword)
  const hasMinLen = newPassword.length >= 8 && newPassword.length <= 72
  const hasUpper = /[A-Z]/.test(newPassword)
  const hasLower = /[a-z]/.test(newPassword)
  const hasNumber = /\d/.test(newPassword)
  const hasSymbol = /[^A-Za-z0-9]/.test(newPassword)
  const passwordsMatch = Boolean(confirmPassword) && newPassword === confirmPassword

  const handleAvatarFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setProfileFeedback({ variant: 'danger', message: 'Choose a PNG, JPG, or WebP image file.' })
      return
    }
    if (file.size > MAX_AVATAR_BYTES) {
      setProfileFeedback({ variant: 'danger', message: 'Profile image must be 2 MB or smaller.' })
      return
    }
    const reader = new FileReader()
    reader.onload = () => {
      const dataUrl = typeof reader.result === 'string' ? reader.result : ''
      if (!dataUrl) return
      setAvatarUrl(dataUrl)
      setProfileFeedback(null)
    }
    reader.readAsDataURL(file)
  }

  const handleSaveProfile = async (e: FormEvent) => {
    e.preventDefault()
    setProfileFeedback(null)
    setSavingProfile(true)
    try {
      const result = await onUpdateProfile({
        fullName,
        phone,
        jobTitle,
        bio,
        avatarUrl,
      })
      setProfileFeedback({
        variant: result.ok ? 'success' : 'danger',
        message: result.message,
      })
    } finally {
      setSavingProfile(false)
    }
  }

  const handlePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setPasswordFeedback(null)
    setSavingPassword(true)
    try {
      const result = await onChangePassword({
        currentPassword,
        newPassword,
        confirmPassword,
      })
      setPasswordFeedback({
        variant: result.ok ? 'success' : 'danger',
        message: result.message,
      })
      if (result.ok) {
        setCurrentPassword('')
        setNewPassword('')
        setConfirmPassword('')
      }
    } finally {
      setSavingPassword(false)
    }
  }

  const handleToggleMfa = async () => {
    const next = !user.mfaEnabled
    setTogglingMfa(true)
    try {
      const result = await onUpdateProfile({ mfaEnabled: next })
      if (result.ok) {
        setSecurityFeedback({
          variant: next ? 'success' : 'info',
          message: next
            ? 'Two-factor authentication enabled for your account.'
            : 'Two-factor authentication turned off for your account.',
        })
      } else {
        setSecurityFeedback({
          variant: 'danger',
          message: result.message,
        })
      }
    } finally {
      setTogglingMfa(false)
    }
  }

  const previewName = fullName.trim() || user.fullName || 'User'

  return (
    <div className="space-y-5 pb-10">
      {/* Page Header */}
      <div>
        <h1 className="font-heading text-xl sm:text-2xl font-bold tracking-tight text-ink">
          Profile &amp; Account
        </h1>
        <p className="text-xs text-ink-muted mt-0.5">
          Update your personal details, change your login password, and manage two-factor security
        </p>
      </div>

      {user.passwordChangeRequired && (
        <Alert variant="warning" className="text-sm">
          Your administrator requires you to set a new password before continuing to other areas of
          the workspace.
        </Alert>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Main Column (8 cols) */}
        <div className="lg:col-span-8 space-y-5">
          {/* Card 1: Personal Information */}
          <form
            onSubmit={handleSaveProfile}
            className="rounded-xl border border-divider bg-surface overflow-hidden"
          >
            <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <h2 className="font-heading text-sm font-bold text-black">Personal Information</h2>
            </div>

            <div className="p-5 space-y-5">
              {profileFeedback && (
                <Alert
                  variant={profileFeedback.variant}
                  onDismiss={() => setProfileFeedback(null)}
                  className="text-sm"
                >
                  {profileFeedback.message}
                </Alert>
              )}

              {/* Avatar Row */}
              <div className="flex flex-wrap items-center gap-4 pb-4 border-b border-divider/60">
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={previewName}
                    className="h-14 w-14 rounded-full object-cover border border-divider shrink-0"
                  />
                ) : (
                  <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-primary font-heading text-base font-bold text-on-primary">
                    {getUserInitials(previewName)}
                  </div>
                )}

                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      onChange={handleAvatarFile}
                      className="hidden"
                      aria-label="Upload profile photo"
                    />
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="inline-flex h-8.5 items-center rounded-lg border border-divider bg-surface px-3 text-xs font-semibold text-ink hover:bg-app transition cursor-pointer"
                    >
                      {avatarUrl ? 'Change Photo' : 'Upload Photo'}
                    </button>
                    {avatarUrl && (
                      <button
                        type="button"
                        onClick={() => setAvatarUrl('')}
                        className="inline-flex h-8.5 items-center rounded-lg border border-rose-200/80 bg-rose-50 px-3 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition cursor-pointer"
                      >
                        Remove
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-ink-muted">
                    JPG, PNG, or WebP up to 2 MB. Click Save Profile to keep photo changes.
                  </p>
                </div>
              </div>

              {/* Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="profile-fullname" className="block text-xs font-semibold text-ink">
                    Full Name *
                  </label>
                  <input
                    id="profile-fullname"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Enter your full name"
                    className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="profile-email" className="block text-xs font-semibold text-ink">
                    Work Email
                  </label>
                  <input
                    id="profile-email"
                    type="email"
                    value={user.email}
                    disabled
                    className="h-10 w-full rounded-lg border border-divider bg-app/50 px-3 text-sm text-ink-muted cursor-not-allowed"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="profile-phone" className="block text-xs font-semibold text-ink">
                    Phone Number
                  </label>
                  <input
                    id="profile-phone"
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="e.g. +233 24 123 4567"
                    className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
                  />
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="profile-jobtitle" className="block text-xs font-semibold text-ink">
                    Job Title / Position
                  </label>
                  <input
                    id="profile-jobtitle"
                    type="text"
                    value={jobTitle}
                    onChange={(e) => setJobTitle(e.target.value)}
                    placeholder={`e.g. ${roleLabel}`}
                    className="h-10 w-full rounded-lg border border-divider bg-surface px-3 text-sm text-ink focus:border-primary focus:outline-none"
                  />
                </div>

                <div className="sm:col-span-2 space-y-1.5">
                  <label htmlFor="profile-bio" className="block text-xs font-semibold text-ink">
                    About / Notes <span className="font-normal text-ink-muted">(Optional)</span>
                  </label>
                  <textarea
                    id="profile-bio"
                    rows={2}
                    value={bio}
                    onChange={(e) => setBio(e.target.value)}
                    placeholder="Short bio, shift schedule notes, or contact preference..."
                    className="w-full rounded-lg border border-divider bg-surface p-3 text-sm text-ink focus:border-primary focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end pt-2 border-t border-divider/60">
                <button
                  type="submit"
                  disabled={savingProfile}
                  className="inline-flex h-9.5 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-50 transition cursor-pointer"
                >
                  <CheckCircleIcon className="h-4 w-4" />
                  <span>{savingProfile ? 'Saving...' : 'Save Profile'}</span>
                </button>
              </div>
            </div>
          </form>

          {/* Card 2: Change Password */}
          <form
            onSubmit={handlePasswordSubmit}
            className="rounded-xl border border-divider bg-surface overflow-hidden"
          >
            <div className="flex items-center justify-between gap-2 bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <h2 className="font-heading text-sm font-bold text-black">Change Password</h2>
              <span className="text-[11px] font-medium text-ink-muted">
                Last updated: {formatPasswordUpdated(user.passwordUpdatedAt)}
              </span>
            </div>

            <div className="p-5 space-y-4">
              {passwordFeedback && (
                <Alert
                  variant={passwordFeedback.variant}
                  onDismiss={() => setPasswordFeedback(null)}
                  className="text-sm"
                >
                  {passwordFeedback.message}
                </Alert>
              )}

              <div className="space-y-1.5">
                <label htmlFor="current-password" className="block text-xs font-semibold text-ink">
                  Current Password *
                </label>
                <div className="relative">
                  <input
                    id="current-password"
                    type={showCurrent ? 'text' : 'password'}
                    required
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    placeholder="Enter your current password"
                    className="h-10 w-full rounded-lg border border-divider bg-surface pl-3 pr-10 text-sm text-ink focus:border-primary focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowCurrent((prev) => !prev)}
                    aria-label={showCurrent ? 'Hide current password' : 'Show current password'}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink cursor-pointer"
                  >
                    {showCurrent ? <EyeOffIcon className="h-4 w-4" /> : <EyeIcon className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label htmlFor="new-password" className="block text-xs font-semibold text-ink">
                    New Password *
                  </label>
                  <div className="relative">
                    <input
                      id="new-password"
                      type={showNew ? 'text' : 'password'}
                      required
                      autoComplete="new-password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      placeholder="At least 8 characters"
                      className="h-10 w-full rounded-lg border border-divider bg-surface pl-3 pr-10 text-sm text-ink focus:border-primary focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowNew((prev) => !prev)}
                      aria-label={showNew ? 'Hide new password' : 'Show new password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink cursor-pointer"
                    >
                      {showNew ? <EyeOffIcon className="h-4 w-4" /> : <EyeIcon className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label htmlFor="confirm-password" className="block text-xs font-semibold text-ink">
                    Confirm New Password *
                  </label>
                  <div className="relative">
                    <input
                      id="confirm-password"
                      type={showConfirm ? 'text' : 'password'}
                      required
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter new password"
                      className="h-10 w-full rounded-lg border border-divider bg-surface pl-3 pr-10 text-sm text-ink focus:border-primary focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirm((prev) => !prev)}
                      aria-label={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-muted hover:text-ink cursor-pointer"
                    >
                      {showConfirm ? <EyeOffIcon className="h-4 w-4" /> : <EyeIcon className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
              </div>

              {/* Password Strength & Rules */}
              {newPassword && (
                <div className="rounded-xl border border-divider bg-app/35 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-ink-muted font-medium">Password Strength</span>
                    <span className={`font-bold ${passwordStrength.textClass}`}>
                      {passwordStrength.label}
                    </span>
                  </div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[1, 2, 3, 4].map((step) => (
                      <div
                        key={step}
                        className={`h-1.5 rounded-full transition-colors ${
                          passwordStrength.score >= step ? passwordStrength.barClass : 'bg-divider'
                        }`}
                      />
                    ))}
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px]">
                    <span className={hasMinLen ? 'text-emerald-700 font-semibold' : 'text-ink-muted'}>
                      {hasMinLen ? '✓' : '•'} 8–72 characters
                    </span>
                    <span className={hasUpper ? 'text-emerald-700 font-semibold' : 'text-ink-muted'}>
                      {hasUpper ? '✓' : '•'} Uppercase letter
                    </span>
                    <span className={hasLower ? 'text-emerald-700 font-semibold' : 'text-ink-muted'}>
                      {hasLower ? '✓' : '•'} Lowercase letter
                    </span>
                    <span className={hasNumber ? 'text-emerald-700 font-semibold' : 'text-ink-muted'}>
                      {hasNumber ? '✓' : '•'} Number
                    </span>
                    <span className={hasSymbol ? 'text-emerald-700 font-semibold' : 'text-ink-muted'}>
                      {hasSymbol ? '✓' : '•'} Symbol
                    </span>
                    {confirmPassword && (
                      <span
                        className={
                          passwordsMatch ? 'text-emerald-700 font-semibold' : 'text-rose-700 font-semibold'
                        }
                      >
                        {passwordsMatch ? '✓ Passwords match' : '✕ Passwords do not match'}
                      </span>
                    )}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end pt-2 border-t border-divider/60">
                <button
                  type="submit"
                  disabled={savingPassword}
                  className="inline-flex h-9.5 items-center gap-1.5 rounded-lg bg-primary px-4 text-xs sm:text-sm font-semibold text-on-primary hover:bg-primary-hover disabled:opacity-50 transition cursor-pointer"
                >
                  <LockIcon className="h-4 w-4" />
                  <span>{savingPassword ? 'Updating...' : 'Update Password'}</span>
                </button>
              </div>
            </div>
          </form>

          {/* Card 3: Two-Factor Authentication */}
          <section className="rounded-xl border border-divider bg-surface overflow-hidden">
            <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <h2 className="font-heading text-sm font-bold text-black">
                Two-Factor Security (MFA)
              </h2>
            </div>

            <div className="p-5 space-y-3">
              {securityFeedback && (
                <Alert
                  variant={securityFeedback.variant}
                  onDismiss={() => setSecurityFeedback(null)}
                  className="text-sm"
                >
                  {securityFeedback.message}
                </Alert>
              )}

              <div className="flex items-center justify-between gap-4 rounded-xl border border-divider bg-app/30 px-4 py-3.5">
                <div className="flex items-start gap-2.5 min-w-0">
                  <ShieldCheckIcon
                    className={`h-5 w-5 shrink-0 mt-0.5 ${
                      user.mfaEnabled ? 'text-emerald-700' : 'text-ink-muted'
                    }`}
                  />
                  <div>
                    <p className="text-xs sm:text-sm font-semibold text-ink">
                      Two-Factor Authentication (6-Digit Code)
                    </p>
                    <p className="text-[11px] text-ink-muted mt-0.5">
                      Add an extra verification step whenever you sign in to Retail POS on a new
                      session.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  role="switch"
                  aria-checked={Boolean(user.mfaEnabled)}
                  aria-label="Toggle two-factor authentication"
                  disabled={togglingMfa}
                  onClick={() => void handleToggleMfa()}
                  className={`relative inline-flex h-6 w-11 shrink-0 rounded-full border-2 border-transparent transition-colors disabled:opacity-50 cursor-pointer ${
                    user.mfaEnabled ? 'bg-primary' : 'bg-divider'
                  }`}
                >
                  <span
                    className={`pointer-events-none inline-block h-5 w-5 rounded-full bg-white shadow transition-transform ${
                      user.mfaEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>
            </div>
          </section>
        </div>

        {/* Sticky Account Overview Sidebar (4 cols) */}
        <aside className="lg:col-span-4 lg:sticky lg:top-6 space-y-4">
          <div className="rounded-xl border border-divider bg-surface overflow-hidden">
            <div className="bg-gray-200/80 px-5 py-3.5 border-b border-divider">
              <h2 className="font-heading text-sm font-bold text-black">Account Overview</h2>
            </div>

            <div className="p-5 space-y-4">
              {/* Identity Preview */}
              <div className="flex items-center gap-3 min-w-0">
                {avatarUrl ? (
                  <img
                    src={avatarUrl}
                    alt={previewName}
                    className="h-12 w-12 rounded-full object-cover border border-divider shrink-0"
                  />
                ) : (
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary font-heading text-sm font-bold">
                    {getUserInitials(previewName)}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="font-heading text-sm font-bold text-ink truncate">{previewName}</p>
                  <p className="text-xs text-ink-muted truncate">{jobTitle.trim() || roleLabel}</p>
                  <span className="mt-1 inline-flex rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">
                    {roleLabel}
                  </span>
                </div>
              </div>

              <div className="space-y-2 border-t border-divider/60 pt-3 text-xs">
                <div className="flex items-center gap-2 text-ink-muted min-w-0">
                  <MailIcon className="h-3.5 w-3.5 shrink-0" />
                  <span className="truncate">{user.email}</span>
                </div>
                {phone.trim() && (
                  <p className="text-ink-muted pl-5.5 truncate">{phone.trim()}</p>
                )}
              </div>

              {/* Active Organization */}
              <div className="rounded-xl border border-divider bg-app/35 p-3.5 space-y-2 text-xs">
                <div className="flex items-center gap-2 text-ink font-semibold">
                  <BuildingIcon className="h-3.5 w-3.5 text-primary shrink-0" />
                  <span className="truncate">{session.activeBusiness.businessName}</span>
                </div>
                <p className="text-[11px] text-ink-muted">
                  Currency: <strong className="text-ink">{session.activeBusiness.currency}</strong>{' '}
                  · Timezone:{' '}
                  <strong className="text-ink">{session.activeBusiness.timezone}</strong>
                </p>
              </div>

              {/* Assigned Shops */}
              <div className="space-y-2 border-t border-divider/60 pt-3">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-ink-muted">
                  Assigned Shops ({session.activeBusiness.branches.length})
                </p>
                {session.activeBusiness.branches.length === 0 ? (
                  <p className="text-xs text-ink-muted">No shops assigned.</p>
                ) : (
                  <ul className="space-y-1.5">
                    {session.activeBusiness.branches.map((br) => (
                      <li
                        key={br.id}
                        className="flex items-center justify-between gap-2 text-xs text-ink"
                      >
                        <span className="inline-flex items-center gap-1.5 truncate">
                          <StoreIcon className="h-3.5 w-3.5 text-ink-muted shrink-0" />
                          <span className="truncate">{br.name}</span>
                        </span>
                        {br.isHeadquarters && (
                          <span className="rounded-full bg-selected px-2 py-0.5 text-[10px] font-bold text-primary shrink-0">
                            HQ
                          </span>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </div>

              {/* Security Quick Status */}
              <div className="space-y-2 border-t border-divider/60 pt-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-ink-muted">MFA Status</span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      user.mfaEnabled
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200/80'
                        : 'bg-slate-100 text-slate-700 border border-slate-200'
                    }`}
                  >
                    {user.mfaEnabled ? 'Enabled' : 'Off'}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-ink-muted">Password</span>
                  <span className="font-medium text-ink">
                    {formatPasswordUpdated(user.passwordUpdatedAt)}
                  </span>
                </div>
              </div>

              {/* Quick Actions */}
              <div className="space-y-2 border-t border-divider/60 pt-3">
                {user.memberships.length > 1 && (
                  <Link
                    to="/auth/select-tenant"
                    className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-divider bg-surface text-xs font-semibold text-ink hover:bg-app transition"
                  >
                    <BuildingIcon className="h-3.5 w-3.5 text-primary" />
                    <span>Switch Organization</span>
                  </Link>
                )}

                <button
                  type="button"
                  onClick={() => void onSignOut()}
                  className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-lg border border-rose-200/80 bg-rose-50 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition cursor-pointer"
                >
                  <LogOutIcon className="h-3.5 w-3.5" />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          </div>
        </aside>
      </div>
    </div>
  )
}

export function ProfilePage() {
  const navigate = useNavigate()
  const location = useLocation()
  const { user, session, updateProfile, changePassword, logout } = useAuth()
  const forcedChange = Boolean(
    user?.passwordChangeRequired ||
      (location.state as { passwordChangeRequired?: boolean } | null)?.passwordChangeRequired,
  )

  if (!user || !session) {
    return (
      <div className="space-y-4 pb-10">
        <Alert variant="warning">Sign in to view and manage your account profile.</Alert>
      </div>
    )
  }

  const handleSignOut = async () => {
    await logout()
    navigate('/', { replace: true })
  }

  return (
    <ProfileContent
      key={user.id}
      user={forcedChange ? { ...user, passwordChangeRequired: true } : user}
      session={session}
      onUpdateProfile={updateProfile}
      onChangePassword={changePassword}
      onSignOut={handleSignOut}
    />
  )
}

export default ProfilePage
