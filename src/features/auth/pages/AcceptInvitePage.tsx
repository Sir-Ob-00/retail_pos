import React, { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { Alert } from '../../../shared/ui/Alert'
import { Button } from '../../../shared/ui/Button'
import { Input } from '../../../shared/ui/Input'
import { BuildingIcon, MailIcon, StoreIcon, UserIcon } from '../../../shared/ui/icons'
import { AuthCard } from '../components/AuthCard'
import { PasswordField } from '../components/PasswordField'
import { PasswordStrengthMeter } from '../components/PasswordStrengthMeter'
import { useAuth } from '../context/useAuth'

export function AcceptInvitePage() {
  const navigate = useNavigate()
  const { registerBusiness, isLoading } = useAuth()

  const [fullName, setFullName] = useState('Abena Osei')
  const [email] = useState('abena.osei@apexretail.gh')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (!fullName.trim()) {
      setError('Please provide your full legal name.')
      return
    }

    if (password.length < 8) {
      setError('Password must be at least 8 characters long.')
      return
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match.')
      return
    }

    try {
      // Simulate invitation claim
      await registerBusiness({
        ownerName: fullName,
        email,
        businessName: 'Apex Retailers Ghana',
        firstShopName: 'Osu Flagship Shop',
        currency: 'GHS',
        timezone: 'Africa/Accra',
      })
      navigate('/dashboard')
    } catch {
      setError('Failed to claim staff invitation. Please try again.')
    }
  }

  return (
    <AuthCard
      badge="Staff Onboarding"
      title="Accept invitation"
      subtitle="Complete your profile to join your team on Retail POS & Inventory."
      topAction={
        <Link
          to="/"
          className="text-xs font-semibold text-primary hover:text-primary-hover hover:underline"
        >
          Sign in instead &rarr;
        </Link>
      }
      footer={
        <p>
          Your branch assignments and operational permissions are managed by your business owner.
        </p>
      }
    >
      <form onSubmit={handleSubmit} className="space-y-4" noValidate>
        {/* Invitation Context Card */}
        <div className="rounded-xl border border-divider bg-selected/30 p-4">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] uppercase font-bold tracking-wider text-primary">
              Invitation Details
            </span>
            <span className="inline-flex items-center rounded-md bg-primary/10 px-2 py-0.5 text-xs font-semibold text-primary">
              Branch Manager
            </span>
          </div>

          <div className="space-y-2 text-xs">
            <div className="flex items-center gap-2 text-ink">
              <BuildingIcon className="h-4 w-4 text-primary" />
              <span className="font-semibold">Apex Retailers Ghana</span>
            </div>
            <div className="flex items-center gap-2 text-ink-muted">
              <StoreIcon className="h-4 w-4 text-ink-muted" />
              <span>Assigned Branch: <strong>Osu Flagship Shop (OSU-01)</strong></span>
            </div>
          </div>
        </div>

        {error && (
          <Alert variant="danger" onDismiss={() => setError(null)}>
            {error}
          </Alert>
        )}

        <Input
          label="Invited Email Address"
          type="email"
          value={email}
          readOnly
          disabled
          helperText="This invitation was bound to this specific email address."
          leftIcon={<MailIcon className="h-4 w-4" />}
        />

        <Input
          label="Full Legal Name"
          required
          placeholder="e.g. Abena Osei"
          value={fullName}
          onChange={(e) => setFullName(e.target.value)}
          leftIcon={<UserIcon className="h-4 w-4" />}
        />

        <div>
          <PasswordField
            label="Create Password"
            required
            placeholder="Set your account password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
          {password.length > 0 && <PasswordStrengthMeter password={password} />}
        </div>

        <PasswordField
          label="Confirm Password"
          required
          placeholder="Re-enter password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
        />

        <div className="pt-2">
          <Button
            type="submit"
            variant="primary"
            size="lg"
            fullWidth
            isLoading={isLoading}
          >
            Activate Account &amp; Access Branch
          </Button>
        </div>
      </form>
    </AuthCard>
  )
}

export default AcceptInvitePage
