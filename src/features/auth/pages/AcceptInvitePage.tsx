import { useState, type FormEvent } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { useWorkspaceData } from '../../../app/context/useWorkspaceData'
import { Alert } from '../../../shared/ui/Alert'
import { Button } from '../../../shared/ui/Button'
import { Input } from '../../../shared/ui/Input'
import { AuthCard } from '../components/AuthCard'
import { PasswordField } from '../components/PasswordField'
import { useAuth } from '../context/useAuth'
import { landingPath } from '../lib/permissions'
import { staffUser } from '../../staff/lib/staffAccess'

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
  const valid = member?.status === 'Invited' && Boolean(member.expiresAt && Date.parse(member.expiresAt) > openedAt)

  const submit = (event: FormEvent) => {
    event.preventDefault()
    if (!member || !valid) return
    if (!fullName.trim()) { setError('Enter your full name.'); return }
    if (password !== 'password123') { setError('Use password123 for this frontend demo.'); return }
    if (password !== confirmation) { setError('Passwords do not match.'); return }
    try {
      const accepted = acceptStaffInvite(member.id, fullName)
      const user = staffUser(accepted, branches)
      activateStaffSession(user)
      navigate(landingPath(user.memberships[0].role))
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Unable to accept invitation.') }
  }

  return <AuthCard badge="Staff Onboarding" title="Accept invitation" subtitle="Join your team with the role and shops assigned by the owner.">
    {!valid ? <div className="space-y-4"><Alert variant="warning">{member?.status === 'Active' ? 'This invitation has already been accepted. Sign in to continue.' : 'This invitation is expired or unavailable. Ask the owner to resend it.'}</Alert><Link to="/" className="text-primary underline">Sign in</Link></div> : <form onSubmit={submit} className="space-y-4">
      <div className="rounded-xl border border-divider bg-selected/30 p-4 space-y-2 text-sm">
        <p className="font-bold">{member.business?.businessName || 'Apex Retailers Ghana'}</p>
        <p>{member.role} ? {member.branches.join(', ')}</p>
        <p>Expires: {new Date(member.expiresAt!).toLocaleString()}</p>
      </div>
      {error && <Alert variant="danger">{error}</Alert>}
      <Input label="Invited email" value={member.email} readOnly />
      <Input label="Full name" value={fullName} onChange={(e) => setFullName(e.target.value)} required />
      <p className="text-xs text-ink-muted">Use password123 for this frontend demo and future sign-ins.</p>
      <PasswordField label="Demo password" value={password} onChange={(e) => setPassword(e.target.value)} required />
      <PasswordField label="Confirm password" value={confirmation} onChange={(e) => setConfirmation(e.target.value)} required />
      <Button type="submit" fullWidth>Accept invitation &amp; open workspace</Button>
    </form>}
  </AuthCard>
}
export default AcceptInvitePage
