import { useState } from 'react'
import { Navigate, useNavigate } from 'react-router'
import { Alert } from '../../../shared/ui/Alert'
import { Button } from '../../../shared/ui/Button'
import { ShieldCheckIcon } from '../../../shared/ui/icons'
import { AuthCard } from '../components/AuthCard'
import { TotpInput } from '../components/TotpInput'
import { useAuth } from '../context/useAuth'
import { landingPath } from '../lib/permissions'

export function MfaChallengePage() {
  const navigate = useNavigate()
  const { pendingMfa, verifyMfa, isLoading, logout } = useAuth()

  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [usingBackupCode, setUsingBackupCode] = useState(false)
  const [backupCode, setBackupCode] = useState('')

  if (!pendingMfa) {
    return <Navigate to="/" replace />
  }

  const maskedEmail = pendingMfa.email.replace(
    /(.{2})(.*)(?=@)/,
    (_gp1, h1, h2) => `${h1}${'*'.repeat(h2.length)}`,
  )

  const handleVerify = async (codeToVerify?: string) => {
    setError(null)
    const finalCode = (codeToVerify ?? (usingBackupCode ? backupCode : code)).trim()

    if (!finalCode) {
      setError('Please enter your verification code.')
      return
    }

    const result = await verifyMfa(finalCode, usingBackupCode)
    if (!result.success) {
      setError(result.error || 'Invalid verification code. Please try again.')
      return
    }

    if (result.multipleTenants) {
      navigate('/auth/select-tenant', { replace: true })
    } else {
      navigate(landingPath(result.role ?? pendingMfa.role), { replace: true })
    }
  }

  const handleCancel = async () => {
    await logout()
    navigate('/', { replace: true })
  }

  return (
    <AuthCard
      badge="Security Verification"
      title="Two-Factor Authentication"
      subtitle={`Enter the 6-digit authentication code from your authenticator app for ${maskedEmail}.`}
      topAction={
        <button
          type="button"
          onClick={() => void handleCancel()}
          className="text-xs font-semibold text-primary hover:text-primary-hover hover:underline cursor-pointer"
        >
          Cancel
        </button>
      }
      footer={
        <div className="flex flex-col items-center gap-2">
          <p>Two-factor verification protects business owner and manager accounts.</p>
          <button
            type="button"
            onClick={() => void handleCancel()}
            className="text-xs font-medium text-ink-muted hover:text-ink underline cursor-pointer"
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
                onClick={() => {
                  setUsingBackupCode(true)
                  setError(null)
                }}
                className="text-xs font-medium text-primary hover:underline focus:outline-none cursor-pointer"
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
                8-Character Backup Recovery Code
              </label>
              <input
                id="backup-code-input"
                type="text"
                placeholder="XXXX-XXXX"
                value={backupCode}
                onChange={(e) => {
                  setBackupCode(e.target.value)
                  setError(null)
                }}
                className="h-11 w-full rounded-xl border border-divider bg-surface px-3.5 text-center font-mono text-sm tracking-wider uppercase focus:border-primary focus:outline-none focus:ring-3 focus:ring-primary/20"
              />
            </div>

            <div className="flex items-center justify-center">
              <button
                type="button"
                onClick={() => {
                  setUsingBackupCode(false)
                  setError(null)
                }}
                className="text-xs font-medium text-primary hover:underline focus:outline-none cursor-pointer"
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
              disabled={!backupCode.trim()}
              onClick={() => void handleVerify()}
            >
              Verify Backup Code
            </Button>
          </div>
        )}
      </div>
    </AuthCard>
  )
}

export default MfaChallengePage
