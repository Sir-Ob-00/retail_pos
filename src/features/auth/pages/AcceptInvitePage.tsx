import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import { Alert } from '../../../shared/ui/Alert'
import { Button } from '../../../shared/ui/Button'
import { Input } from '../../../shared/ui/Input'
import { staffUser } from '../../staff/lib/staffAccess'
import { AuthCard } from '../components/AuthCard'
import { PasswordField } from '../components/PasswordField'
import { PasswordStrengthMeter } from '../components/PasswordStrengthMeter'
import { useAuth } from '../context/useAuth'
import { landingPath } from '../lib/permissions'
import { saveUserProfileOverride } from '../lib/profileStorage'

export function AcceptInvitePage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const { staff, branches, acceptStaffInvite } = useWorkspaceData()
  const { activateStaffSession } = useAuth()
  const member = staff.find((s) => s.id === params.get('invite'))
  const [fullName, setFullName] = useState(member?.name || '')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [openedAt] = useState(Date.now)
  const valid =
    member?.status === 'Invited' &&
    Boolean(member.expiresAt && Date.parse(member.expiresAt) > openedAt)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!member || !valid) return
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
    try {
      const accepted = acceptStaffInvite(member.id, fullName.trim())
      saveUserProfileOverride(accepted.email, {
        fullName: accepted.name,
        password,
        passwordUpdatedAt: new Date().toISOString(),
      })
      const user = staffUser(accepted, branches)
      activateStaffSession(user)
      navigate(landingPath(user.memberships[0].role))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Unable to accept invitation.')
    }
  }

  return (
    <AuthCard
      badge="Staff Onboarding"
      title="Accept invitation"
      subtitle="Set up your account credentials to join your retail workspace."
    >
      {!valid ? (
        <div className="space-y-4">
          <Alert variant="warning">
            {member?.status === 'Active'
              ? 'This invitation has already been accepted. Sign in to continue.'
              : 'This invitation is expired or unavailable. Ask the business owner for access.'}
          </Alert>
          <Link to="/" className="text-sm font-semibold text-primary hover:underline">
            &larr; Return to Sign In
          </Link>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <div className="rounded-xl border border-divider bg-selected/30 p-4 space-y-1.5 text-sm">
            <p className="font-bold text-ink">
              {member.business?.businessName || 'Retail Workspace'}
            </p>
            <p className="text-xs text-ink-muted">
              {member.role} &middot; {member.branches.join(', ')}
            </p>
            <p className="text-[11px] text-ink-muted">
              Expires: {new Date(member.expiresAt!).toLocaleDateString()}
            </p>
          </div>
          {error && (
            <Alert variant="danger" onDismiss={() => setError(null)}>
              {error}
            </Alert>
          )}
          <Input label="Work Email" value={member.email} readOnly />
          <Input
            label="Full Name"
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            required
          />
          <div>
            <PasswordField
              label="Create Password"
              placeholder="At least 8 characters"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
            {password.length > 0 && <PasswordStrengthMeter password={password} />}
          </div>
          <PasswordField
            label="Confirm Password"
            placeholder="Re-enter your password"
            value={confirmation}
            onChange={(e) => setConfirmation(e.target.value)}
            required
          />
          <Button type="submit" fullWidth>
            Activate Account &amp; Open Workspace
          </Button>
        </form>
      )}
    </AuthCard>
  )
}

export default AcceptInvitePage
