import { SessionLock } from '../features/auth/components/SessionLock'
import { useState } from 'react'
import { RequireAccess } from '../features/auth/components/RequireAccess'
import DashboardHeader from './components/DashboardHeader'
import DashboardSidebar from './components/DashboardSidebar'
import { MaintenanceBanner } from './components/MaintenanceBanner'

export interface DashboardLayoutProps {
  children: React.ReactNode
}

export function DashboardLayout({ children }: DashboardLayoutProps) {
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = useState(false)
  const [isCollapsed, setIsCollapsed] = useState(false)

  return (
    <SessionLock><div className="flex h-dvh w-full overflow-hidden bg-app">
      {/* Sidebar (Persistent on desktop, Drawer on mobile/tablet) */}
      <DashboardSidebar
        isMobileOpen={isMobileSidebarOpen}
        onCloseMobile={() => setIsMobileSidebarOpen(false)}
        isCollapsed={isCollapsed}
        onToggleCollapse={() => setIsCollapsed((prev) => !prev)}
      />

      {/* Main Content Area */}
      <div className="flex flex-1 flex-col overflow-hidden min-w-0">
        {/* Top Header */}
        <DashboardHeader
          onToggleMobileSidebar={() => setIsMobileSidebarOpen(true)}
        />

        {/* Scrollable Page Body */}
        <MaintenanceBanner />
        <main className="flex-1 overflow-y-auto overflow-x-hidden px-3 py-4 sm:px-6 sm:py-5 lg:px-8 lg:py-6">
          <div className="mx-auto max-w-7xl min-w-0">
            <RequireAccess>{children}</RequireAccess>
          </div>
        </main>
      </div>
    </div></SessionLock>
  )
}

export default DashboardLayout
