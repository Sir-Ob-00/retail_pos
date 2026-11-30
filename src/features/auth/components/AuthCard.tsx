import React from 'react'

export interface AuthCardProps {
  title: string
  subtitle?: string
  badge?: string
  topAction?: React.ReactNode
  children: React.ReactNode
  footer?: React.ReactNode
  className?: string
}

export function AuthCard({
  title,
  subtitle,
  badge,
  topAction,
  children,
  footer,
  className = '',
}: AuthCardProps) {
  return (
    <div
      className={`w-full max-w-lg rounded-2xl border border-divider bg-surface p-7 shadow-xs sm:p-10 ${className}`}
    >
      <div className="mb-6 flex items-start justify-between gap-4">
        <div>
          {badge && (
            <p className="mb-2 inline-flex items-center rounded-full bg-selected px-2.5 py-0.5 text-xs font-semibold uppercase tracking-wider text-primary">
              {badge}
            </p>
          )}
          <h1 className="font-heading text-2xl font-bold tracking-tight text-ink sm:text-3xl">
            {title}
          </h1>
          {subtitle && <p className="mt-2 text-sm text-ink-muted">{subtitle}</p>}
        </div>
        {topAction && <div className="shrink-0 text-sm">{topAction}</div>}
      </div>

      <div>{children}</div>

      {footer && (
        <div className="mt-8 border-t border-divider pt-6 text-center text-xs text-ink-muted">
          {footer}
        </div>
      )}
    </div>
  )
}
