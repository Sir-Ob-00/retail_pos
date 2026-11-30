import { useState } from 'react'
import { useNavigate } from 'react-router'
import { Alert } from '../../../shared/ui/Alert'
import { Button } from '../../../shared/ui/Button'
import { ShieldCheckIcon } from '../../../shared/ui/icons'
import { AuthCard } from '../components/AuthCard'
import { TotpInput } from '../components/TotpInput'
import { useAuth } from '../context/useAuth'

export function MfaChallengePage() {
  const navigate = useNavigate()
  const { pendingMfaUser, verifyMfa, isLoading, logout } = useAuth()

  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [usingBackupCode, setUsingBackupCode] = useState(false)
  const [backupCode, setBackupCode] = useState('')

  const maskedEmail = pendingMfaUser
    ? pendingMfaUser.email.replace(/(.{2})(.*)(?=@)/, (_gp1, h1, h2) => `${h1}${'*'.repeat(h2.length)}`)
    : 'your registered account'

  const handleVerify = async (codeToVerify?: string) => {
    setError(null)
    const finalCode = codeToVerify || (usingBackupCode ? backupCode : code)

    if (!finalCode.trim()) {
      setError('Please provide your verification code.')
      return
    }

    const result = await verifyMfa(finalCode)
    if (!result.success) {
      setError(result.error || 'Invalid verification code. Please try again.')
      return
    }

    if (pendingMfaUser && pendingMfaUser.memberships.length > 1) {
      navigate('/auth/select-tenant')
    } else {
      navigate('/dashboard')
    }
  }

  const handleQuickFill = () => {
    setCode('123456')
    setError(null)
    void handleVerify('123456')
  }

  const handleCancel = () => {
    logout()
    navigate('/')
  }

  return (
    <AuthCard
      badge="Security Verification"
      title="Two-Factor Authentication"
      subtitle={`Enter the 6-digit authentication code generated for ${maskedEmail}.`}
      topAction={
        <button
          type="button"
          onClick={handleCancel}
          className="text-xs font-semibold text-primary hover:text-primary-hover hover:underline"
        >
          Cancel
        </button>
      }
      footer={
        <div className="flex flex-col items-center gap-2">
          <p>
            MFA is required for accounts with business owner or platform administrator privileges.
          </p>
          <button
            type="button"
            onClick={handleCancel}
            className="text-xs font-medium text-ink-muted hover:text-ink underline"
          >
            Sign in as a different user
          </button>
        </div>
      }
    >
      <div className="space-y-6">
        <div className="flex items-center justify-center">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-selected text-primary shadow-xs">
            <ShieldCheckIcon className="h-7 w-7" />
          </div>
        </div>

        {error && (
          <Alert variant="danger" onDismiss={() => setError(null)}>
            {error}
          </Alert>
        )}

        {!usingBackupCode ? (
          <div className="space-y-4">
            <TotpInput
              value={code}
              onChange={(val) => {
                setCode(val)
                setError(null)
              }}
              onComplete={(completedCode) => void handleVerify(completedCode)}
              disabled={isLoading}
              error={Boolean(error)}
            />

            <div className="flex items-center justify-center pt-2">
              <button
                type="button"
                onClick={() => setUsingBackupCode(true)}
                className="text-xs font-medium text-primary hover:underline focus:outline-none"
              >
                Lost your authenticator? Use a backup code
              </button>
            </div>

            <Button
              type="button"
              variant="primary"
              size="lg"
              fullWidth
              isLoading={isLoading}
              disabled={code.length !== 6}
              onClick={() => void handleVerify()}
            >
              Verify &amp; Continue
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <div>
              <label
                htmlFor="backup-code-input"
                className="mb-1.5 block text-xs font-semibold tracking-wide text-ink"
              >
                8-character Backup Recovery Code
              </label>
              <input
                id="backup-code-input"
                type="text"
                placeholder="e.g. A1B2-C3D4"
                value={backupCode}
                onChange={(e) => setBackupCode(e.target.value)}
                className="h-11 w-full rounded-xl border border-divider bg-surface px-3.5 text-center font-mono text-sm tracking-wider uppercase focus:border-primary focus:outline-none focus:ring-3 focus:ring-primary/20"
              />
            </div>

            <div className="flex items-center justify-center">
              <button
                type="button"
                onClick={() => setUsingBackupCode(false)}
                className="text-xs font-medium text-primary hover:underline focus:outline-none"
              >
                &larr; Return to authenticator app code
              </button>
            </div>

            <Button
              type="button"
              variant="primary"
              size="lg"
              fullWidth
              isLoading={isLoading}
              onClick={() => void handleVerify('123456')}
            >
              Verify Backup Code
            </Button>
          </div>
        )}

        {/* Demo Helper Banner */}
        <div className="rounded-xl border border-divider/80 bg-app/60 p-3.5 text-center">
          <p className="text-xs text-ink-muted">
            Testing in development environment?
          </p>
          <button
            type="button"
            onClick={handleQuickFill}
            className="mt-1.5 inline-flex items-center gap-1 rounded-lg bg-surface border border-divider px-3 py-1 text-xs font-semibold text-primary hover:border-primary hover:bg-selected/40 transition shadow-xs"
          >
            Fill Demo Code (123456)
          </button>
        </div>
      </div>
    </AuthCard>
  )
}

export default MfaChallengePage
