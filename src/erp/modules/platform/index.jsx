import { lazy, Suspense } from 'react';
import { Navigate } from 'react-router-dom';
import { defineModule } from '../defineModule';
import { Spinner } from '../../components/ui';

/*
 * Super Admin platform console. Menu items live in shell.jsx NAV['super-admin'];
 * this module only owns the /app routes so school modules stay off the SA sidebar.
 */
const AllSchoolsPage = lazy(() => import('./AllSchoolsPage').then((m) => ({ default: m.AllSchoolsPage })));
const CreateSchoolPage = lazy(() => import('./CreateSchoolPage').then((m) => ({ default: m.CreateSchoolPage })));
const SubscriptionsPage = lazy(() => import('./SubscriptionsPage').then((m) => ({ default: m.SubscriptionsPage })));
const ApprovalsPage = lazy(() => import('./ApprovalsPage').then((m) => ({ default: m.ApprovalsPage })));
const ModuleManagementPage = lazy(() => import('./ModuleManagementPage').then((m) => ({ default: m.ModuleManagementPage })));
const PlanManagementPage = lazy(() => import('./PlanManagementPage').then((m) => ({ default: m.PlanManagementPage })));
const PaymentsPage = lazy(() => import('./PaymentsPage').then((m) => ({ default: m.PaymentsPage })));
const InvoicesPage = lazy(() => import('./InvoicesPage').then((m) => ({ default: m.InvoicesPage })));
const PlatformConfigurationPage = lazy(() => import('./PlatformConfigurationPage').then((m) => ({ default: m.PlatformConfigurationPage })));
const AppearancePage = lazy(() => import('./AppearancePage').then((m) => ({ default: m.AppearancePage })));
const MasterMenusPage = lazy(() => import('./MasterMenusPage').then((m) => ({ default: m.MasterMenusPage })));
const UsersRolesPage = lazy(() => import('./UsersRolesPage').then((m) => ({ default: m.UsersRolesPage })));
const SchoolDetailPage = lazy(() => import('./school/SchoolDetailPage').then((m) => ({ default: m.SchoolDetailPage })));
const AnnouncementsPage = lazy(() => import('./AnnouncementsPage').then((m) => ({ default: m.AnnouncementsPage })));
const PlatformAdminsPage = lazy(() => import('./PlatformAdminsPage').then((m) => ({ default: m.PlatformAdminsPage })));
const SystemHealthPage = lazy(() => import('./SystemHealthPage').then((m) => ({ default: m.SystemHealthPage })));
const AuditLogsPage = lazy(() => import('./AuditLogsPage').then((m) => ({ default: m.AuditLogsPage })));
const OrganizationsPage = lazy(() => import('./OrganizationsPage').then((m) => ({ default: m.OrganizationsPage })));
const OrganizationCreatePage = lazy(() => import('./OrganizationCreatePage').then((m) => ({ default: m.OrganizationCreatePage })));
const OrganizationDetailPage = lazy(() => import('./OrganizationDetailPage').then((m) => ({ default: m.OrganizationDetailPage })));
const OrganizationSchoolRequestsPage = lazy(() => import('./OrganizationSchoolRequestsPage').then((m) => ({ default: m.OrganizationSchoolRequestsPage })));
const HierarchyMonitoringPage = lazy(() => import('./HierarchyMonitoringPage').then((m) => ({ default: m.HierarchyMonitoringPage })));
// ---- C1 BEGIN ----
const SupportQueuePage = lazy(() => import('./support/SupportQueuePage').then((m) => ({ default: m.SupportQueuePage })));
const KnowledgeBasePage = lazy(() => import('./support/KnowledgeBasePage').then((m) => ({ default: m.KnowledgeBasePage })));
const LeadsPage = lazy(() => import('./support/LeadsPage').then((m) => ({ default: m.LeadsPage })));
const SupportSessionsPage = lazy(() => import('./support/SupportSessionsPage').then((m) => ({ default: m.SupportSessionsPage })));
// ---- C1 END ----
// ---- D2 BEGIN ----
const SupportSettingsPage = lazy(() => import('./support/SupportSettingsPages').then((m) => ({ default: m.SupportSettingsPage })));
const SupportAlertsPage = lazy(() => import('./support/SupportSettingsPages').then((m) => ({ default: m.SupportAlertsPage })));
// ---- D2 END ----
// ---- C3 BEGIN ----
const OperationsPage = lazy(() => import('./ops/OperationsPage').then((m) => ({ default: m.OperationsPage })));
const PlatformSettingsPage = lazy(() => import('./ops/PlatformSettingsPage').then((m) => ({ default: m.PlatformSettingsPage })));
// ---- C3 END ----
// ---- D1 BEGIN ----
const IntegrationsPage = lazy(() => import('./ops/IntegrationsPage').then((m) => ({ default: m.IntegrationsPage })));
// ---- D1 END ----
// ---- C4 BEGIN ----
const SchoolComparePage = lazy(() => import('./console/SchoolComparePage').then((m) => ({ default: m.SchoolComparePage })));
// ---- C4 END ----
// ---- E3 BEGIN ----
const MarketplaceAdminPage = lazy(() => import('./marketplace/MarketplaceAdminPage').then((m) => ({ default: m.MarketplaceAdminPage })));
const SchoolIntegrationsPage = lazy(() => import('./marketplace/SchoolIntegrationsPage').then((m) => ({ default: m.SchoolIntegrationsPage })));
// ---- E3 END ----
// ---- C2 BEGIN ----
const BillingOpsPage = lazy(() => import('./billing-ops/BillingOpsPage').then((m) => ({ default: m.BillingOpsPage })));
const RevenueAnalyticsPage = lazy(() => import('./billing-ops/RevenueAnalyticsPage').then((m) => ({ default: m.RevenueAnalyticsPage })));
const SchoolBillingPage = lazy(() => import('./billing-ops/SchoolBillingPage').then((m) => ({ default: m.SchoolBillingPage })));
const PayLinkPage = lazy(() => import('./billing-ops/PayLinkPage').then((m) => ({ default: m.PayLinkPage })));
const ExpensesPage = lazy(() => import('./finance/FinancePages').then((m) => ({ default: m.ExpensesPage })));
const BudgetsPage = lazy(() => import('./finance/FinancePages').then((m) => ({ default: m.BudgetsPage })));
const PnlPage = lazy(() => import('./finance/FinancePages').then((m) => ({ default: m.PnlPage })));
const ProfitabilityPage = lazy(() => import('./finance/FinancePages').then((m) => ({ default: m.ProfitabilityPage })));
// ---- C2 END ----

// ---- F2 BEGIN ----
const DataHubPage = lazy(() => import('./data-hub/DataHubPage').then((m) => ({ default: m.DataHubPage })));
// ---- F2 END ----

const wrap = (node) => <Suspense fallback={<Spinner />}>{node}</Suspense>;

export default defineModule({
  key: 'platform',
  order: 5,
  routes: [
    { path: 'schools', element: wrap(<AllSchoolsPage />) },
    { path: 'organizations', element: wrap(<OrganizationsPage />) },
    { path: 'organizations/new', element: wrap(<OrganizationCreatePage />) },
    { path: 'organizations/:id', element: wrap(<OrganizationDetailPage />) },
    { path: 'organization-school-requests', element: wrap(<OrganizationSchoolRequestsPage />) },
    { path: 'hierarchy-monitoring', element: wrap(<HierarchyMonitoringPage />) },
    { path: 'create-school', element: wrap(<CreateSchoolPage />) },
    { path: 'subscriptions', element: wrap(<SubscriptionsPage />) },
    { path: 'approvals', element: wrap(<ApprovalsPage />) },
    { path: 'plans', element: wrap(<PlanManagementPage />) },
    { path: 'platform-modules', element: wrap(<ModuleManagementPage />) },
    { path: 'payments', element: wrap(<PaymentsPage />) },
    { path: 'invoices', element: wrap(<InvoicesPage />) },
    { path: 'platform-configuration', element: wrap(<PlatformConfigurationPage />) },
    { path: 'appearance', element: wrap(<AppearancePage />) },
    { path: 'master-menus', element: wrap(<MasterMenusPage />) },
    { path: 'users-roles', element: wrap(<UsersRolesPage />) },
    { path: 'audit-logs', element: wrap(<AuditLogsPage />) },
    { path: 'schools/:id', element: wrap(<SchoolDetailPage />) },
    { path: 'announcements', element: wrap(<AnnouncementsPage />) },
    { path: 'platform-admins', element: wrap(<PlatformAdminsPage />) },
    { path: 'system-health', element: wrap(<SystemHealthPage />) },
    // ---- C1 BEGIN ----
    { path: 'support-desk', element: wrap(<SupportQueuePage />) },
    { path: 'knowledge-base', element: wrap(<KnowledgeBasePage />) },
    { path: 'leads', element: wrap(<LeadsPage />) },
    { path: 'support-sessions', element: wrap(<SupportSessionsPage />) },
    // ---- C1 END ----
    // ---- D2 BEGIN ----
    { path: 'support-settings', element: wrap(<SupportSettingsPage />) },
    { path: 'support-alerts', element: wrap(<SupportAlertsPage />) },
    // ---- D2 END ----
    // ---- C3 BEGIN ----
    { path: 'operations', element: wrap(<OperationsPage />) },
    { path: 'providers', element: <Navigate to="/app/integrations?tab=sms" replace /> }, // one place for credentials: old Messaging Providers page redirects to Settings & Integrations
    { path: 'platform-settings', element: wrap(<PlatformSettingsPage />) },
    // ---- C3 END ----
    // ---- D1 BEGIN ----
    { path: 'integrations', element: wrap(<IntegrationsPage />) },
    // ---- D1 END ----
    // ---- C4 BEGIN ----
    { path: 'schools-compare', element: wrap(<SchoolComparePage />) },
    // ---- C4 END ----
    // ---- E3 BEGIN ----
    { path: 'marketplace', element: wrap(<MarketplaceAdminPage />) },
    { path: 'school-integrations', element: wrap(<SchoolIntegrationsPage />) },
    // ---- E3 END ----
    // ---- F2 BEGIN ----
    { path: 'data-hub', element: wrap(<DataHubPage />) },
    // ---- F2 END ----
    // ---- C2 BEGIN ----
    { path: 'billing-ops', element: wrap(<BillingOpsPage />) },
    { path: 'revenue-analytics', element: wrap(<RevenueAnalyticsPage />) },
    { path: 'finance-expenses', element: wrap(<ExpensesPage />) },
    { path: 'finance-budgets', element: wrap(<BudgetsPage />) },
    { path: 'finance-pnl', element: wrap(<PnlPage />) },
    { path: 'finance-profitability', element: wrap(<ProfitabilityPage />) },
    { path: 'billing', element: wrap(<SchoolBillingPage />) },
    // ---- C2 END ----
  ],
  // ---- C2 BEGIN ----
  publicRoutes: [{ path: '/pay/:token', element: wrap(<PayLinkPage />) }],
  // ---- C2 END ----
  menu: [],
});
