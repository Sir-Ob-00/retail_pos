import React, { useState } from 'react'
import { Input, type InputProps } from '../../../shared/ui/Input'
import { EyeIcon, EyeOffIcon, LockIcon } from '../../../shared/ui/icons'

export interface PasswordFieldProps extends Omit<InputProps, 'type' | 'rightAction'> {
  showLockIcon?: boolean
}

export const PasswordField = React.forwardRef<HTMLInputElement, PasswordFieldProps>(
  ({ showLockIcon = true, ...props }, ref) => {
    const [showPassword, setShowPassword] = useState(false)

    return (
      <Input
        ref={ref}
        type={showPassword ? 'text' : 'password'}
        leftIcon={showLockIcon ? <LockIcon className="h-4 w-4" /> : undefined}
        rightAction={
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            className="rounded p-1 text-ink-muted hover:text-ink focus:outline-none focus:ring-2 focus:ring-primary/20"
            aria-label={showPassword ? 'Hide password' : 'Show password'}
          >
            {showPassword ? (
              <EyeOffIcon className="h-4 w-4" />
            ) : (
              <EyeIcon className="h-4 w-4" />
            )}
          </button>
        }
        {...props}
      />
    )
  },
)

PasswordField.displayName = 'PasswordField'
