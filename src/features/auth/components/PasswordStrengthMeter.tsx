import { CheckIcon } from '../../../shared/ui/icons'

export interface PasswordStrengthMeterProps {
  password: string
}

export function PasswordStrengthMeter({ password }: PasswordStrengthMeterProps) {
  const rules = [
    { label: 'At least 8 characters', valid: password.length >= 8 },
    { label: 'Contains a number (0-9)', valid: /\d/.test(password) },
    { label: 'Contains an uppercase letter', valid: /[A-Z]/.test(password) },
    { label: 'Contains a special symbol', valid: /[^A-Za-z0-9]/.test(password) },
  ]

  const passedCount = rules.filter((r) => r.valid).length

  const scoreMap = [
    { label: 'Very Weak', color: 'bg-danger-ink', width: 'w-1/4' },
    { label: 'Weak', color: 'bg-warning-ink', width: 'w-2/4' },
    { label: 'Good', color: 'bg-primary', width: 'w-3/4' },
    { label: 'Strong', color: 'bg-emerald-600', width: 'w-full' },
  ]

  const activeLevel = password.length > 0 ? scoreMap[Math.max(0, passedCount - 1)] : null

  return (
    <div className="mt-2 space-y-2">
      {/* Progress Bar */}
      <div className="h-1.5 w-full overflow-hidden rounded-full bg-divider">
        {activeLevel && (
          <div
            className={`h-full transition-all duration-300 ${activeLevel.color} ${activeLevel.width}`}
          />
        )}
      </div>

      {activeLevel && (
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-ink-muted">Password Strength:</span>
          <span className="font-semibold text-ink">{activeLevel.label}</span>
        </div>
      )}

      {/* Rules checklist */}
      <div className="grid grid-cols-2 gap-1.5 pt-1 text-[11px]">
        {rules.map((rule) => (
          <div
            key={rule.label}
            className={`flex items-center gap-1.5 transition-colors ${
              rule.valid ? 'text-emerald-700 font-medium' : 'text-ink-muted/70'
            }`}
          >
            <span
              className={`flex h-3.5 w-3.5 items-center justify-center rounded-full border ${
                rule.valid
                  ? 'border-emerald-600 bg-emerald-100 text-emerald-800'
                  : 'border-divider bg-app text-transparent'
              }`}
            >
              <CheckIcon className="h-2.5 w-2.5" />
            </span>
            <span>{rule.label}</span>
          </div>
        ))}
      </div>
    </div>
  )
}
