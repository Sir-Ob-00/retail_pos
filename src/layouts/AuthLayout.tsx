import React from 'react'
import { Link } from 'react-router'
import { AuthBrandPanel } from '../features/auth/components/AuthBrandPanel'
import { StoreIcon } from '../shared/ui/icons'

export interface AuthLayoutProps {
  children: React.ReactNode
}

export function AuthLayout({ children }: AuthLayoutProps) {
  return (
    <div className="flex min-h-screen w-full bg-app">
      {/* Brand Hero Panel (Desktop) */}
      <AuthBrandPanel />

      {/* Main Content Area */}
      <main className="flex flex-1 flex-col justify-between overflow-y-auto px-4 py-8 sm:px-8 lg:px-12 xl:px-16">
        {/* Mobile Header (Hidden on desktop) */}
        <div className="flex items-center justify-between lg:hidden mb-6">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-white shadow-xs">
              <StoreIcon className="h-5 w-5" />
            </div>
            <span className="font-heading text-base font-bold tracking-tight text-ink">
              Retail POS &amp; Inventory
            </span>
          </Link>
          <span className="text-xs font-semibold text-primary">SaaS Portal</span>
        </div>

        {/* Form Container (Vertically centered) */}
        <div className="flex flex-1 items-center justify-center py-6">
          {children}
        </div>

        {/* Global Auth Footer */}
        <footer className="mt-8 flex flex-col items-center justify-between gap-3 border-t border-divider/60 pt-6 text-xs text-ink-muted sm:flex-row">
          <p>&copy; {new Date().getFullYear()} Retail POS &amp; Inventory Management Platform.</p>
          <div className="flex items-center gap-4">
            <a href="#privacy" className="hover:text-ink transition-colors">Privacy Policy</a>
            <span>&middot;</span>
            <a href="#terms" className="hover:text-ink transition-colors">Terms of Service</a>
            <span>&middot;</span>
            <a href="#support" className="hover:text-ink transition-colors">Platform Support</a>
          </div>
        </footer>
      </main>
    </div>
  )
}

export default AuthLayout
