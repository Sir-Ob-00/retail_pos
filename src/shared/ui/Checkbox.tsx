import React from 'react'

export interface CheckboxProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, 'type'> {
  label: React.ReactNode
  description?: string
  error?: string
}

export const Checkbox = React.forwardRef<HTMLInputElement, CheckboxProps>(
  ({ label, description, error, id, className = '', disabled, ...props }, ref) => {
    const generatedId = React.useId()
    const checkboxId = id || generatedId

    return (
      <div className={`flex items-start gap-3 ${className}`}>
        <div className="relative flex h-5 items-center">
          <input
            ref={ref}
            id={checkboxId}
            type="checkbox"
            disabled={disabled}
            className="peer h-4 w-4 cursor-pointer appearance-none rounded-md border border-divider bg-surface transition-all duration-150 checked:border-primary checked:bg-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40 focus-visible:ring-offset-1 disabled:cursor-not-allowed disabled:opacity-50"
            {...props}
          />
          <svg
            className="pointer-events-none absolute left-0.5 top-1 h-3 w-3 stroke-white stroke-[2.5] opacity-0 transition-opacity duration-150 peer-checked:opacity-100"
            fill="none"
            viewBox="0 0 24 24"
            aria-hidden="true"
          >
            <path strokeLinecap="round" strokeLinejoin="round" d="m4.5 12.75 6 6 9-13.5" />
          </svg>
        </div>
        <div className="text-sm">
          <label
            htmlFor={checkboxId}
            className={`cursor-pointer font-medium select-none text-ink ${
              disabled ? 'cursor-not-allowed opacity-50' : ''
            }`}
          >
            {label}
          </label>
          {description && <p className="text-xs text-ink-muted">{description}</p>}
          {error && <p className="mt-1 text-xs font-medium text-danger-ink">{error}</p>}
        </div>
      </div>
    )
  },
)

Checkbox.displayName = 'Checkbox'
