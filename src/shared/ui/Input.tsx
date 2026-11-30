import React from 'react'

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string
  error?: string
  helperText?: string
  leftIcon?: React.ReactNode
  rightAction?: React.ReactNode
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, helperText, leftIcon, rightAction, id, className = '', disabled, ...props }, ref) => {
    const generatedId = React.useId()
    const inputId = id || generatedId
    const errorId = `${inputId}-error`
    const helperId = `${inputId}-helper`

    const borderStyle = error
      ? 'border-danger-ink text-ink focus:border-danger-ink focus:ring-danger-ink/20'
      : 'border-divider text-ink focus:border-primary focus:ring-primary/20'

    return (
      <div className="w-full">
        {label && (
          <label
            htmlFor={inputId}
            className="mb-1.5 block text-xs font-semibold tracking-wide text-ink"
          >
            {label}
            {props.required && <span className="ml-0.5 text-danger-ink">*</span>}
          </label>
        )}
        <div className="relative flex items-center">
          {leftIcon && (
            <div className="pointer-events-none absolute left-3.5 flex items-center text-ink-muted">
              {leftIcon}
            </div>
          )}
          <input
            ref={ref}
            id={inputId}
            disabled={disabled}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? errorId : helperText ? helperId : undefined}
            className={`h-11 w-full rounded-xl border bg-surface text-sm transition-colors duration-150 placeholder:text-ink-muted/50 focus:outline-none focus:ring-3 disabled:cursor-not-allowed disabled:bg-divider/30 disabled:text-ink-muted/70 ${
              leftIcon ? 'pl-10' : 'pl-3.5'
            } ${rightAction ? 'pr-11' : 'pr-3.5'} ${borderStyle} ${className}`}
            {...props}
          />
          {rightAction && (
            <div className="absolute right-2.5 flex items-center">{rightAction}</div>
          )}
        </div>
        {error ? (
          <p id={errorId} className="mt-1.5 text-xs font-medium text-danger-ink" role="alert">
            {error}
          </p>
        ) : helperText ? (
          <p id={helperId} className="mt-1.5 text-xs text-ink-muted">
            {helperText}
          </p>
        ) : null}
      </div>
    )
  },
)

Input.displayName = 'Input'
