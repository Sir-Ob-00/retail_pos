import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { AuthProvider } from '../features/auth/context/AuthContext'
import { useAuth } from '../features/auth/context/useAuth'
import { landingPath } from '../features/auth/lib/permissions'
import ForgotPasswordPage from '../features/auth/pages/ForgotPasswordPage'
import ForceChangePasswordPage from '../features/auth/pages/ForceChangePasswordPage'
import LoginPage from '../features/auth/pages/LoginPage'
import ProfilePage from '../features/auth/pages/ProfilePage'
import RegisterPage from '../features/auth/pages/RegisterPage'
import ResetPasswordPage from '../features/auth/pages/ResetPasswordPage'
import TenantSelectPage from '../features/auth/pages/TenantSelectPage'
import VerifyEmailChangePage from '../features/auth/pages/VerifyEmailChangePage'
import VerifyEmailCodePage from '../features/auth/pages/VerifyEmailCodePage'
import AuditHistoryPage from '../features/audit/pages/AuditHistoryPage'
import BranchDetailPage from '../features/branches/pages/BranchDetailPage'
import BranchFormPage from '../features/branches/pages/BranchFormPage'
import BranchesPage from '../features/branches/pages/BranchesPage'
import CatalogueImportPage from '../features/catalogue/pages/CatalogueImportPage'
import CategoriesPage from '../features/catalogue/pages/CategoriesPage'
import CategoryDetailPage from '../features/catalogue/pages/CategoryDetailPage'
import CategoryFormPage from '../features/catalogue/pages/CategoryFormPage'
import CataloguePage from '../features/catalogue/pages/CataloguePage'
import CatalogueOptionsPage from '../features/catalogue/pages/CatalogueOptionsPage'
import ProductDetailPage from '../features/catalogue/pages/ProductDetailPage'
import ProductFormPage from '../features/catalogue/pages/ProductFormPage'
import CustomerDetailPage from '../features/customers/pages/CustomerDetailPage'
import CustomerFormPage from '../features/customers/pages/CustomerFormPage'
import CustomersPage from '../features/customers/pages/CustomersPage'
import ExpenseDetailPage from '../features/expenses/pages/ExpenseDetailPage'
import ExpenseFormPage from '../features/expenses/pages/ExpenseFormPage'
import ExpensesPage from '../features/expenses/pages/ExpensesPage'
import HomePage from '../features/home/pages/HomePage'
import DeliveryDetailPage from '../features/inventory/pages/DeliveryDetailPage'
import InventoryPage from '../features/inventory/pages/InventoryPage'
import NewTransferPage from '../features/inventory/pages/NewTransferPage'
import ReceiveDeliveryPage from '../features/inventory/pages/ReceiveDeliveryPage'
import StockBalanceDetailPage from '../features/inventory/pages/StockBalanceDetailPage'
import StockEntryPage from '../features/inventory/pages/StockEntryPage'
import { InventoryProvider } from '../features/inventory/context/InventoryProvider'
import { DemoProvider } from '../features/demo/context/DemoProvider'
import TransferDetailPage from '../features/inventory/pages/TransferDetailPage'
import TransfersPage from '../features/inventory/pages/TransfersPage'
import { StockDocumentsPage } from '../features/inventory/pages/StockDocumentsPage'
import { LiveStockDocumentDetailView } from '../features/inventory/components/LiveStockDocumentDetailView'
import { LiveApprovalsView } from '../features/inventory/components/LiveApprovalsView'
import { LiveTillsView } from '../features/pos/components/LiveTillsView'
import { LiveShiftsView } from '../features/pos/components/LiveShiftsView'
import NotificationsPage from '../features/notifications/pages/NotificationsPage'
import EditPlatformPlanPage from '../features/platform/pages/EditPlatformPlanPage'
import IssuePlatformInvoicePage from '../features/platform/pages/IssuePlatformInvoicePage'
import NewAnnouncementPage from '../features/platform/pages/NewAnnouncementPage'
import NewApiKeyPage from '../features/platform/pages/NewApiKeyPage'
import NewCouponPage from '../features/platform/pages/NewCouponPage'
import OnboardBusinessPage from '../features/platform/pages/OnboardBusinessPage'
import PlatformAdminFormPage from '../features/platform/pages/PlatformAdminFormPage'
import PlatformAnnouncementsPage from '../features/platform/pages/PlatformAnnouncementsPage'
import PlatformBusinessDetailPage from '../features/platform/pages/PlatformBusinessDetailPage'
import PlatformCompaniesPage from '../features/platform/pages/PlatformCompaniesPage'
import PlatformConsolePage from '../features/platform/pages/PlatformConsolePage'
import PlatformIntegrationsPage from '../features/platform/pages/PlatformIntegrationsPage'
import PlatformPlansPage from '../features/platform/pages/PlatformPlansPage'
import PlatformReportsPage from '../features/platform/pages/PlatformReportsPage'
import PlatformSecurityPage from '../features/platform/pages/PlatformSecurityPage'
import PlatformSubscriptionsPage from '../features/platform/pages/PlatformSubscriptionsPage'
import PlatformSupportPage from '../features/platform/pages/PlatformSupportPage'
import PlatformSystemPage from '../features/platform/pages/PlatformSystemPage'
import PlatformTerminalsPage from '../features/platform/pages/PlatformTerminalsPage'
import PlatformTransactionsPage from '../features/platform/pages/PlatformTransactionsPage'
import PlatformUsersPage from '../features/platform/pages/PlatformUsersPage'
import ReportsPage from '../features/reports/pages/ReportsPage'
import { PosPage, SalesPage, SalesProvider } from '../features/sales'
import { SettingsPage, SettingsProvider, ThemeProvider } from '../features/settings'
import StaffDetailPage from '../features/staff/pages/StaffDetailPage'
import StaffFormPage from '../features/staff/pages/StaffFormPage'
import StaffPage from '../features/staff/pages/StaffPage'
import SubscriptionsPage from '../features/subscriptions/pages/SubscriptionsPage'
import UpgradePlanPage from '../features/subscriptions/pages/UpgradePlanPage'
import SupplierDetailPage from '../features/suppliers/pages/SupplierDetailPage'
import SupplierFormPage from '../features/suppliers/pages/SupplierFormPage'
import SuppliersPage from '../features/suppliers/pages/SuppliersPage'
import AuthLayout from '../layouts/AuthLayout'
import DashboardLayout from '../layouts/DashboardLayout'
import { WorkspaceDataProvider } from './context/WorkspaceDataProvider'

/**
 * Root index route component:
 * When the user is authenticated, navigating to the index ('/') smoothly redirects
 * to their active retail workspace dashboard ('/dashboard').
 * Otherwise, the index screen directly presents the Login screen.
 */
function IndexRoute() {
  const { isAuthenticated, isHydrating, session } = useAuth()

  if (isHydrating) {
    return (
      <AuthLayout>
        <div className="py-12 text-center text-sm text-ink-muted">
          Checking your session...
        </div>
      </AuthLayout>
    )
  }

  if (isAuthenticated) {
    if (session?.user.passwordChangeRequired) {
      return <Navigate to="/auth/change-password" replace />
    }
    return <Navigate to={landingPath(session?.activeBusiness.role)} replace />
  }

  return (
    <AuthLayout>
      <LoginPage />
    </AuthLayout>
  )
}

export default function AppRouter() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <SettingsProvider>
          <DemoProvider>
          <InventoryProvider>
          <WorkspaceDataProvider>
          <SalesProvider>
            <BrowserRouter>
              <Routes>
          {/* Index Route: Direct Login Screen */}
          <Route path="/" element={<IndexRoute />} />

          {/* Authenticated Retail Workspace Dashboard */}
          <Route
            path="/dashboard"
            element={
              <DashboardLayout>
                <HomePage />
              </DashboardLayout>
            }
          />

          {/* Operations Modules */}
          <Route
            path="/pos"
            element={
              <DashboardLayout>
                <PosPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/sales"
            element={
              <DashboardLayout>
                <SalesPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/customers"
            element={
              <DashboardLayout>
                <CustomersPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/customers/new"
            element={
              <DashboardLayout>
                <CustomerFormPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/customers/:id"
            element={
              <DashboardLayout>
                <CustomerDetailPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/customers/:id/edit"
            element={
              <DashboardLayout>
                <CustomerFormPage />
              </DashboardLayout>
            }
          />

          {/* Catalogue & Stock Modules */}
          <Route path="/catalogue/options" element={<DashboardLayout><CatalogueOptionsPage /></DashboardLayout>} />
          <Route path="/catalogue/categories" element={<DashboardLayout><CategoriesPage /></DashboardLayout>} />
          <Route path="/catalogue/categories/new" element={<DashboardLayout><CategoryFormPage /></DashboardLayout>} />
          <Route path="/catalogue/categories/:id" element={<DashboardLayout><CategoryDetailPage /></DashboardLayout>} />
          <Route path="/catalogue/categories/:id/edit" element={<DashboardLayout><CategoryFormPage /></DashboardLayout>} />
          <Route
            path="/catalogue"
            element={
              <DashboardLayout>
                <CataloguePage />
              </DashboardLayout>
            }
          />
          <Route
            path="/catalogue/new"
            element={
              <DashboardLayout>
                <ProductFormPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/catalogue/import"
            element={
              <DashboardLayout>
                <CatalogueImportPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/catalogue/:id"
            element={
              <DashboardLayout>
                <ProductDetailPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/catalogue/:id/edit"
            element={
              <DashboardLayout>
                <ProductFormPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/inventory"
            element={
              <DashboardLayout>
                <InventoryPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/inventory/receive"
            element={
              <DashboardLayout>
                <ReceiveDeliveryPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/inventory/balances/:id"
            element={
              <DashboardLayout>
                <StockBalanceDetailPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/inventory/deliveries/:id"
            element={
              <DashboardLayout>
                <DeliveryDetailPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/inventory/adjust"
            element={
              <DashboardLayout>
                <StockEntryPage mode="adjust" />
              </DashboardLayout>
            }
          />
          <Route
            path="/inventory/transfers"
            element={
              <DashboardLayout>
                <TransfersPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/inventory/transfers/new"
            element={
              <DashboardLayout>
                <NewTransferPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/inventory/transfers/:id"
            element={
              <DashboardLayout>
                <TransferDetailPage />
              </DashboardLayout>
            }
          />
          <Route path="/inventory/counts" element={<DashboardLayout><StockDocumentsPage kind="count" /></DashboardLayout>} />
          <Route path="/inventory/counts/:id" element={<DashboardLayout><LiveStockDocumentDetailView /></DashboardLayout>} />
          <Route path="/approvals" element={<DashboardLayout><LiveApprovalsView /></DashboardLayout>} />
          <Route path="/tills" element={<DashboardLayout><LiveTillsView /></DashboardLayout>} />
          <Route path="/shifts" element={<DashboardLayout><LiveShiftsView /></DashboardLayout>} />
          <Route path="/notifications" element={<DashboardLayout><NotificationsPage /></DashboardLayout>} />
          <Route path="/profile" element={<DashboardLayout><ProfilePage /></DashboardLayout>} />

          {/* Administration & Reports Modules */}
          <Route
            path="/reports"
            element={
              <DashboardLayout>
                <ReportsPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/branches"
            element={
              <DashboardLayout>
                <BranchesPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/branches/new"
            element={
              <DashboardLayout>
                <BranchFormPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/branches/:id"
            element={
              <DashboardLayout>
                <BranchDetailPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/branches/:id/edit"
            element={
              <DashboardLayout>
                <BranchFormPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/staff"
            element={
              <DashboardLayout>
                <StaffPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/staff/new"
            element={
              <DashboardLayout>
                <StaffFormPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/staff/:id"
            element={
              <DashboardLayout>
                <StaffDetailPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/staff/:id/edit"
            element={
              <DashboardLayout>
                <StaffFormPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/audit"
            element={
              <DashboardLayout>
                <AuditHistoryPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/expenses"
            element={
              <DashboardLayout>
                <ExpensesPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/expenses/new"
            element={
              <DashboardLayout>
                <ExpenseFormPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/expenses/:id"
            element={
              <DashboardLayout>
                <ExpenseDetailPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/expenses/:id/edit"
            element={
              <DashboardLayout>
                <ExpenseFormPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/suppliers"
            element={
              <DashboardLayout>
                <SuppliersPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/suppliers/new"
            element={
              <DashboardLayout>
                <SupplierFormPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/suppliers/:id"
            element={
              <DashboardLayout>
                <SupplierDetailPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/suppliers/:id/edit"
            element={
              <DashboardLayout>
                <SupplierFormPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/platform"
            element={
              <DashboardLayout>
                <PlatformConsolePage />
              </DashboardLayout>
            }
          />
          <Route
            path="/platform/companies"
            element={
              <DashboardLayout>
                <PlatformCompaniesPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/platform/reports"
            element={
              <DashboardLayout>
                <PlatformReportsPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/platform/terminals"
            element={
              <DashboardLayout>
                <PlatformTerminalsPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/platform/users"
            element={
              <DashboardLayout>
                <PlatformUsersPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/platform/users/new"
            element={
              <DashboardLayout>
                <PlatformAdminFormPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/platform/users/:id/edit"
            element={
              <DashboardLayout>
                <PlatformAdminFormPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/platform/transactions"
            element={
              <DashboardLayout>
                <PlatformTransactionsPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/platform/subscriptions"
            element={
              <DashboardLayout>
                <PlatformSubscriptionsPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/platform/invoices/new"
            element={
              <DashboardLayout>
                <IssuePlatformInvoicePage />
              </DashboardLayout>
            }
          />
          <Route
            path="/platform/plans"
            element={
              <DashboardLayout>
                <PlatformPlansPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/platform/plans/new"
            element={
              <DashboardLayout>
                <EditPlatformPlanPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/platform/plans/:id/edit"
            element={
              <DashboardLayout>
                <EditPlatformPlanPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/platform/support"
            element={
              <DashboardLayout>
                <PlatformSupportPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/platform/security"
            element={
              <DashboardLayout>
                <PlatformSecurityPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/platform/announcements"
            element={
              <DashboardLayout>
                <PlatformAnnouncementsPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/platform/announcements/new"
            element={
              <DashboardLayout>
                <NewAnnouncementPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/platform/notifications"
            element={
              <DashboardLayout>
                <NotificationsPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/platform/integrations"
            element={
              <DashboardLayout>
                <PlatformIntegrationsPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/platform/integrations/keys/new"
            element={
              <DashboardLayout>
                <NewApiKeyPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/platform/system"
            element={
              <DashboardLayout>
                <PlatformSystemPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/platform/coupons/new"
            element={
              <DashboardLayout>
                <NewCouponPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/platform/businesses/new"
            element={
              <DashboardLayout>
                <OnboardBusinessPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/platform/businesses/:id"
            element={
              <DashboardLayout>
                <PlatformBusinessDetailPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/subscriptions"
            element={
              <DashboardLayout>
                <SubscriptionsPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/subscriptions/upgrade/:planId"
            element={
              <DashboardLayout>
                <UpgradePlanPage />
              </DashboardLayout>
            }
          />
          <Route
            path="/settings"
            element={
              <DashboardLayout>
                <SettingsPage />
              </DashboardLayout>
            }
          />

          {/* Authentication Routes */}
          <Route
            path="/auth/register"
            element={
              <AuthLayout>
                <RegisterPage />
              </AuthLayout>
            }
          />
          <Route
            path="/auth/forgot-password"
            element={
              <AuthLayout>
                <ForgotPasswordPage />
              </AuthLayout>
            }
          />
          <Route
            path="/auth/reset-password"
            element={
              <AuthLayout>
                <ResetPasswordPage />
              </AuthLayout>
            }
          />
          <Route
            path="/auth/verify-code"
            element={
              <AuthLayout>
                <VerifyEmailCodePage />
              </AuthLayout>
            }
          />
          <Route
            path="/auth/change-password"
            element={
              <AuthLayout>
                <ForceChangePasswordPage />
              </AuthLayout>
            }
          />
          <Route
            path="/verify-email"
            element={
              <AuthLayout>
                <VerifyEmailChangePage />
              </AuthLayout>
            }
          />
          <Route
            path="/auth/select-tenant"
            element={
              <AuthLayout>
                <TenantSelectPage />
              </AuthLayout>
            }
          />

          {/* Aliases & Redirects */}
          <Route path="/auth/login" element={<Navigate to="/" replace />} />
          <Route path="/login" element={<Navigate to="/" replace />} />
          <Route path="/register" element={<Navigate to="/auth/register" replace />} />

          {/* Catch-all fallback */}
          <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </BrowserRouter>
          </SalesProvider>
          </WorkspaceDataProvider>
          </InventoryProvider>
          </DemoProvider>
        </SettingsProvider>
      </AuthProvider>
    </ThemeProvider>
  )
}
