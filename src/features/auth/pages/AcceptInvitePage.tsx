import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { extractErrorMessage } from '../../../shared/api/httpClient'
import { Alert } from '../../../shared/ui/Alert'
import { Button } from '../../../shared/ui/Button'
import { Input } from '../../../shared/ui/Input'
import { authApi, type AuthApi } from '../api/authApi'
import { AuthCard } from '../components/AuthCard'
import { PasswordField } from '../components/PasswordField'
import { PasswordStrengthMeter } from '../components/PasswordStrengthMeter'
import { useAuth } from '../context/useAuth'
import { landingPath, ROLE_LABELS } from '../lib/permissions'
import type { InvitationDetails, UserRole } from '../types'

export interface AcceptInvitePageProps {
  api?: Pick<AuthApi, 'getInvitation'>
  initialInvitation?: InvitationDetails | null
}

function formatRoleLabel(role: string): string {
  return (ROLE_LABELS as Record<string, string>)[role as UserRole] || role
}

export function AcceptInvitePage({
  api = authApi,
  initialInvitation,
}: AcceptInvitePageProps = {}) {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { acceptInvitation, isLoading: isSubmitting } = useAuth()

  const token = (params.get('token') || params.get('invite') || '').trim()

  const [invitation, setInvitation] = useState<InvitationDetails | null>(initialInvitation ?? null)
  const [loadingInvite, setLoadingInvite] = useState(
    initialInvitation === undefined && Boolean(token),
  )
  const [loadError, setLoadError] = useState<string | null>(
    !token && initialInvitation === undefined
      ? 'This invitation link is missing a valid token. Ask the business owner for access.'
      : null,
  )

  const [fullName, setFullName] = useState(initialInvitation?.fullName || '')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [openedAt] = useState(Date.now)

  useEffect(() => {
    if (initialInvitation !== undefined || !token) return
    let active = true
    api
      .getInvitation(token)
      .then((details) => {
        if (!active) return
        setInvitation(details)
        if (details.fullName) setFullName(details.fullName)
        setLoadError(null)
      })
      .catch((cause) => {
        if (!active) return
        setInvitation(null)
        setLoadError(
          extractErrorMessage(
            cause,
            'This invitation is expired or unavailable. Ask the business owner for access.',
          ),
        )
      })
      .finally(() => {
        if (active) setLoadingInvite(false)
      })

    return () => {
      active = false
    }
  }, [api, initialInvitation, token])

  const isExpired = Boolean(
    invitation?.expiresAt && Date.parse(invitation.expiresAt) <= openedAt,
  )
  const isAccepted = invitation?.status === 'Active'
  const isValid =
    Boolean(invitation) &&
    (!invitation?.status || invitation.status === 'Invited') &&
    !isExpired

  const handleSubmit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    if (!invitation || !isValid) return

    if (!fullName.trim()) {
      setError('Enter your full name.')
      return
    }
    if (password.length < 8) {
      setError('Password must be at least 8 characters long.')
      return
    }
    if (password !== confirmation) {
      setError('Passwords do not match.')
      return
    }

    const result = await acceptInvitation(invitation.token || token, {
      fullName: fullName.trim(),
      password,
    })

    if (!result.success) {
      setError(result.error || 'Unable to accept invitation.')
      return
    }

    if (result.multipleTenants) {
      navigate('/auth/select-tenant', { replace: true })
    } else {
      navigate(landingPath(result.role), { replace: true })
    }
  }

  return (
    <AuthCard
      badge="Staff Onboarding"
      title="Accept invitation"
      subtitle="Set up your account credentials to join your retail workspace."
    >
      {loadingInvite ? (
        <div className="py-8 text-center text-sm text-ink-muted">
          Validating your invitation...
        </div>
      ) : !isValid ? (
        <div className="space-y-4">
          <Alert variant="warning">
            {isAccepted
              ? 'This invitation has already been accepted. Sign in to continue.'
              : loadError ||
                'This invitation is expired or unavailable. Ask the business owner for access.'}
          </Alert>
          <Link to="/" className="text-sm font-semibold text-primary hover:underline">
            &larr; Return to Sign In
          </Link>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4" noValidate>
          <div className="rounded-xl border border-divider bg-selected/30 p-4 space-y-1.5 text-sm">
            <p className="font-bold text-ink">
              {invitation?.businessName || 'Retail Workspace'}
            </p>
            <p className="text-xs text-ink-muted">
              {formatRoleLabel(String(invitation?.role || ''))}
              {invitation?.branches?.length ? ` · ${invitation.branches.join(', ')}` : ''}
            </p>
            {invitation?.expiresAt && (
              <p className="text-[11px] text-ink-muted">
                Expires: {new Date(invitation.expiresAt).toLocaleDateString()}
              </p>
            )}
          </div>

          {error && (
            <Alert variant="danger" onDismiss={() => setError(null)}>
              {error}
            </Alert>
          )}

          <Input label="Work Email" value={invitation?.email || ''} readOnly />
          <Input
            label="Full Name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required
          />
          <div>
            <PasswordField
              label="Create Password"
              autoComplete="new-password"
              placeholder="At least 8 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            {password.length > 0 && <PasswordStrengthMeter password={password} />}
          </div>
          <PasswordField
            label="Confirm Password"
            autoComplete="new-password"
            placeholder="Re-enter your password"
            value={confirmation}
            onChange={(e) => setConfirmation(e.target.value)}
            required
          />
          <Button type="submit" fullWidth isLoading={isSubmitting}>
            Activate Account &amp; Open Workspace
          </Button>
        </form>
      )}
    </AuthCard>
  )
}

export default AcceptInvitePage
