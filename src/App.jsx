import { lazy, Suspense, useEffect } from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './erp/auth';
import { Spinner } from './erp/components/ui';
import { LoginPage } from './LoginPage';
import { Shell } from './Shell';

const named = (loader, name) => lazy(() => loader().then((mod) => ({ default: mod[name] })));

const PlatformDashboard = named(() => import('./erp/modules/platform/PlatformDashboard'), 'PlatformDashboard');
const HierarchyMonitoringPage = named(() => import('./erp/modules/platform/HierarchyMonitoringPage'), 'HierarchyMonitoringPage');
const AllSchoolsPage = named(() => import('./erp/modules/platform/AllSchoolsPage'), 'AllSchoolsPage');
const CreateSchoolPage = named(() => import('./erp/modules/platform/CreateSchoolPage'), 'CreateSchoolPage');
const SubscriptionsPage = named(() => import('./erp/modules/platform/SubscriptionsPage'), 'SubscriptionsPage');
const ApprovalsPage = named(() => import('./erp/modules/platform/ApprovalsPage'), 'ApprovalsPage');
const ModuleManagementPage = named(() => import('./erp/modules/platform/ModuleManagementPage'), 'ModuleManagementPage');
const PlanManagementPage = named(() => import('./erp/modules/platform/PlanManagementPage'), 'PlanManagementPage');
const PaymentsPage = named(() => import('./erp/modules/platform/PaymentsPage'), 'PaymentsPage');
const InvoicesPage = named(() => import('./erp/modules/platform/InvoicesPage'), 'InvoicesPage');
const PlatformConfigurationPage = named(() => import('./erp/modules/platform/PlatformConfigurationPage'), 'PlatformConfigurationPage');
const AppearancePage = named(() => import('./erp/modules/platform/AppearancePage'), 'AppearancePage');
const MasterMenusPage = named(() => import('./erp/modules/platform/MasterMenusPage'), 'MasterMenusPage');
const UsersRolesPage = named(() => import('./erp/modules/platform/UsersRolesPage'), 'UsersRolesPage');
const SchoolDetailPage = named(() => import('./erp/modules/platform/school/SchoolDetailPage'), 'SchoolDetailPage');
const AnnouncementsPage = named(() => import('./erp/modules/platform/AnnouncementsPage'), 'AnnouncementsPage');
const PlatformAdminsPage = named(() => import('./erp/modules/platform/PlatformAdminsPage'), 'PlatformAdminsPage');
const SystemHealthPage = named(() => import('./erp/modules/platform/SystemHealthPage'), 'SystemHealthPage');
const AuditLogsPage = named(() => import('./erp/modules/platform/AuditLogsPage'), 'AuditLogsPage');
const OrganizationsPage = named(() => import('./erp/modules/platform/OrganizationsPage'), 'OrganizationsPage');
const OrganizationCreatePage = named(() => import('./erp/modules/platform/OrganizationCreatePage'), 'OrganizationCreatePage');
const OrganizationDetailPage = named(() => import('./erp/modules/platform/OrganizationDetailPage'), 'OrganizationDetailPage');
const OrganizationSchoolRequestsPage = named(() => import('./erp/modules/platform/OrganizationSchoolRequestsPage'), 'OrganizationSchoolRequestsPage');
const SupportQueuePage = named(() => import('./erp/modules/platform/support/SupportQueuePage'), 'SupportQueuePage');
const KnowledgeBasePage = named(() => import('./erp/modules/platform/support/KnowledgeBasePage'), 'KnowledgeBasePage');
const LeadsPage = named(() => import('./erp/modules/platform/support/LeadsPage'), 'LeadsPage');
const SupportSessionsPage = named(() => import('./erp/modules/platform/support/SupportSessionsPage'), 'SupportSessionsPage');
const SupportSettingsPage = named(() => import('./erp/modules/platform/support/SupportSettingsPages'), 'SupportSettingsPage');
const SupportAlertsPage = named(() => import('./erp/modules/platform/support/SupportSettingsPages'), 'SupportAlertsPage');
const OperationsPage = named(() => import('./erp/modules/platform/ops/OperationsPage'), 'OperationsPage');
const PlatformSettingsPage = named(() => import('./erp/modules/platform/ops/PlatformSettingsPage'), 'PlatformSettingsPage');
const IntegrationsPage = named(() => import('./erp/modules/platform/ops/IntegrationsPage'), 'IntegrationsPage');
const SchoolComparePage = named(() => import('./erp/modules/platform/console/SchoolComparePage'), 'SchoolComparePage');
const MarketplaceAdminPage = named(() => import('./erp/modules/platform/marketplace/MarketplaceAdminPage'), 'MarketplaceAdminPage');
const DataHubPage = named(() => import('./erp/modules/platform/data-hub/DataHubPage'), 'DataHubPage');
const BillingOpsPage = named(() => import('./erp/modules/platform/billing-ops/BillingOpsPage'), 'BillingOpsPage');
const RevenueAnalyticsPage = named(() => import('./erp/modules/platform/billing-ops/RevenueAnalyticsPage'), 'RevenueAnalyticsPage');
const ExpensesPage = named(() => import('./erp/modules/platform/finance/FinancePages'), 'ExpensesPage');
const BudgetsPage = named(() => import('./erp/modules/platform/finance/FinancePages'), 'BudgetsPage');
const PnlPage = named(() => import('./erp/modules/platform/finance/FinancePages'), 'PnlPage');
const ProfitabilityPage = named(() => import('./erp/modules/platform/finance/FinancePages'), 'ProfitabilityPage');
const SettingsPage = named(() => import('./erp/settings'), 'SettingsPage');
const ProfilePage = named(() => import('./erp/settings'), 'ProfilePage');
const NotificationsPage = named(() => import('./erp/pages'), 'NotificationsPage');
const HelpPage = named(() => import('./erp/pages'), 'HelpPage');

function Page({ children }) {
  return <Suspense fallback={<Spinner />}>{children}</Suspense>;
}

function Guard({ children }) {
  const { user, logout } = useAuth();
  useEffect(() => {
    if (user && user.role !== 'super-admin') logout();
  }, [user, logout]);
  if (!user) return <Navigate to="/" replace />;
  if (user.role !== 'super-admin') return <Navigate to="/" replace />;
  return children;
}

export default function App() {
  const { user } = useAuth();
  const allowed = user?.role === 'super-admin';
  return (
    <Routes>
      <Route path="/" element={allowed ? <Navigate to="/app" replace /> : <LoginPage />} />
      <Route path="/app" element={<Guard><Shell /></Guard>}>
        <Route index element={<Page><PlatformDashboard /></Page>} />
        <Route path="hierarchy-monitoring" element={<Page><HierarchyMonitoringPage /></Page>} />
        <Route path="schools" element={<Page><AllSchoolsPage /></Page>} />
        <Route path="schools/:id" element={<Page><SchoolDetailPage /></Page>} />
        <Route path="organizations" element={<Page><OrganizationsPage /></Page>} />
        <Route path="organizations/new" element={<Page><OrganizationCreatePage /></Page>} />
        <Route path="organizations/:id" element={<Page><OrganizationDetailPage /></Page>} />
        <Route path="organization-school-requests" element={<Page><OrganizationSchoolRequestsPage /></Page>} />
        <Route path="create-school" element={<Page><CreateSchoolPage /></Page>} />
        <Route path="subscriptions" element={<Page><SubscriptionsPage /></Page>} />
        <Route path="approvals" element={<Page><ApprovalsPage /></Page>} />
        <Route path="plans" element={<Page><PlanManagementPage /></Page>} />
        <Route path="platform-modules" element={<Page><ModuleManagementPage /></Page>} />
        <Route path="payments" element={<Page><PaymentsPage /></Page>} />
        <Route path="invoices" element={<Page><InvoicesPage /></Page>} />
        <Route path="platform-configuration" element={<Page><PlatformConfigurationPage /></Page>} />
        <Route path="appearance" element={<Page><AppearancePage /></Page>} />
        <Route path="master-menus" element={<Page><MasterMenusPage /></Page>} />
        <Route path="users-roles" element={<Page><UsersRolesPage /></Page>} />
        <Route path="audit-logs" element={<Page><AuditLogsPage /></Page>} />
        <Route path="announcements" element={<Page><AnnouncementsPage /></Page>} />
        <Route path="platform-admins" element={<Page><PlatformAdminsPage /></Page>} />
        <Route path="system-health" element={<Page><SystemHealthPage /></Page>} />
        <Route path="support-desk" element={<Page><SupportQueuePage /></Page>} />
        <Route path="knowledge-base" element={<Page><KnowledgeBasePage /></Page>} />
        <Route path="leads" element={<Page><LeadsPage /></Page>} />
        <Route path="support-sessions" element={<Page><SupportSessionsPage /></Page>} />
        <Route path="support-settings" element={<Page><SupportSettingsPage /></Page>} />
        <Route path="support-alerts" element={<Page><SupportAlertsPage /></Page>} />
        <Route path="operations" element={<Page><OperationsPage /></Page>} />
        <Route path="providers" element={<Navigate to="/app/integrations?tab=sms" replace />} />
        <Route path="platform-settings" element={<Page><PlatformSettingsPage /></Page>} />
        <Route path="integrations" element={<Page><IntegrationsPage /></Page>} />
        <Route path="schools-compare" element={<Page><SchoolComparePage /></Page>} />
        <Route path="marketplace" element={<Page><MarketplaceAdminPage /></Page>} />
        <Route path="data-hub" element={<Page><DataHubPage /></Page>} />
        <Route path="billing-ops" element={<Page><BillingOpsPage /></Page>} />
        <Route path="revenue-analytics" element={<Page><RevenueAnalyticsPage /></Page>} />
        <Route path="finance-expenses" element={<Page><ExpensesPage /></Page>} />
        <Route path="finance-budgets" element={<Page><BudgetsPage /></Page>} />
        <Route path="finance-pnl" element={<Page><PnlPage /></Page>} />
        <Route path="finance-profitability" element={<Page><ProfitabilityPage /></Page>} />
        <Route path="settings" element={<Page><SettingsPage /></Page>} />
        <Route path="profile" element={<Page><ProfilePage /></Page>} />
        <Route path="notifications" element={<Page><NotificationsPage /></Page>} />
        <Route path="help" element={<Page><HelpPage /></Page>} />
        <Route path="*" element={<Navigate to="/app" replace />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
