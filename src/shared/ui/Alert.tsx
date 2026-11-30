import React from 'react'
import { AlertCircleIcon, AlertTriangleIcon, CheckCircleIcon, InfoIcon } from './icons'

export interface AlertProps {
  variant?: 'danger' | 'warning' | 'info' | 'success'
  title?: string
  children: React.ReactNode
  onDismiss?: () => void
  className?: string
}

export function Alert({
  variant = 'info',
  title,
  children,
  onDismiss,
  className = '',
}: AlertProps) {
  const config = {
    danger: {
      container: 'bg-danger-surface border-danger-ink/20 text-danger-ink',
      icon: <AlertCircleIcon className="h-5 w-5 shrink-0 text-danger-ink" />,
    },
    warning: {
      container: 'bg-warning-surface border-warning-ink/20 text-warning-ink',
      icon: <AlertTriangleIcon className="h-5 w-5 shrink-0 text-warning-ink" />,
    },
    info: {
      container: 'bg-selected border-primary/20 text-primary',
      icon: <InfoIcon className="h-5 w-5 shrink-0 text-primary" />,
    },
    success: {
      container: 'bg-emerald-50 border-emerald-200 text-emerald-900',
      icon: <CheckCircleIcon className="h-5 w-5 shrink-0 text-emerald-700" />,
    },
  }[variant]

  return (
    <div
      role="alert"
      className={`relative flex items-start gap-3 rounded-xl border p-4 text-sm ${config.container} ${className}`}
    >
      {config.icon}
      <div className="flex-1">
        {title && <p className="mb-1 font-semibold">{title}</p>}
        <div className="text-xs leading-relaxed opacity-90">{children}</div>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="ml-auto inline-flex -mr-1 -mt-1 p-1.5 opacity-70 hover:opacity-100 focus:outline-none"
          aria-label="Dismiss alert"
        >
          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
          </svg>
        </button>
      )}
    </div>
  )
}
