# Console routes and API references

These route declarations come from src/App.jsx. They match the original after import relocation.

~~~jsx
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
<Route path="*" element={<Navigate to="/" replace />} />
~~~

## API references

Literal call sites only. Dynamic paths are resolved by the copied modules. The inventory does not demonstrate successful calls.

~~~
delete /notifications/${id}
delete /platform/data-hub/groups/${deleting.id}
delete /platform/finance/expenses/${id}
delete /platform/flags/${id}
delete /platform/kb/articles/${deleting.id}
delete /platform/master-menus/${id}
delete /platform/me/views/${v.id}
delete /platform/modules/${id}
delete /platform/plans/${plan.id}/modules/${key}
delete /platform/schools/${school.id}
delete /platform/schools/${schoolId}/notes/${n.id}
delete /school/integrations/webhooks/${ep.id}
delete /school/marketplace/${item.key}
get /branding
get /global-search
get /hr/me
get /notifications
get /notifications/unread-count
get /organization/me
get /platform/audit-logs/modules
get /platform/console/feed
get /platform/console/schools/export
get /platform/console/search
get /platform/data-hub/explorer/${target.type}/${target.id}
get /platform/data-hub/explorer/search
get /platform/data-hub/groups
get /platform/data-hub/groups/${group.id}
get /platform/data-hub/me/filter
get /platform/health
get /platform/leads/${leadId}/prefill
get /platform/marketplace/installs
get /platform/me
get /platform/me/notifications
get /platform/me/views
get /platform/schools
get /platform/schools/${id}
get /platform/schools/${id}/modules
get /platform/schools/options
get /public/billing/pay/${token}
get /school-appearance
get /school-modules/me
get /school/billing/${path}
get /school/integrations/tally-export
get /school/limits/me
get /school/ops/me
get /school/status/me
get /support/help
get /support/help/${encodeURIComponent(slug)}
get /support/tickets/${id}
patch /auth/me
patch /notifications/${id}/read
patch /notifications/read-all
patch /platform/admins/${changing.admin.id}
patch /platform/coupons/${c.id}
patch /platform/data-hub/groups/${group.id}
patch /platform/flags/${flag.id}
patch /platform/flags/${id}
patch /platform/kb/articles/${id}
patch /platform/leads/${id}
patch /platform/marketplace/catalogue/${entry.key}
patch /platform/me/views/${v.id}
patch /platform/modules/${initial.id}
patch /platform/modules/${m.id}
patch /platform/organizations/${id}
patch /platform/plans/${plan.id}
patch /platform/quotations/${id}/status
patch /platform/roles/${role.id}
patch /platform/roles/${roleId}/access
patch /platform/schools/${school.id}
patch /platform/schools/${schoolId}/communication
patch /platform/schools/${schoolId}/limits
patch /platform/schools/${schoolId}/modules
patch /platform/schools/${schoolId}/notes/${n.id}
patch /platform/support/tickets/${id}
patch /school/integrations/webhooks/${ep.id}
post /auth/change-password
post /auth/login
post /auth/logout
post /auth/mfa/verify
post /examinations/${id}/publish
post /fees/payments
post /live/ticket
post /platform/admins
post /platform/announcements
post /platform/announcements/${cancelling.id}/cancel
post /platform/billing/credit-notes/${creditNote.id}/refund
post /platform/billing/credit-notes/${creditNote.id}/refund/manual
post /platform/billing/dunning/run
post /platform/billing/invoices/${invoice.id}/credit-notes
post /platform/billing/invoices/${invoice.id}/pay-link
post /platform/billing/refunds/${row.id}/sync
post /platform/billing/renewals/run
post /platform/billing/requests/${request.id}/approve
post /platform/billing/requests/${request.id}/reject
post /platform/console/schools/bulk
post /platform/coupons
post /platform/data-hub/bulk/apply
post /platform/data-hub/bulk/preview
post /platform/data-hub/groups
post /platform/data-hub/metrics/refresh
post /platform/finance/expenses
post /platform/finance/expenses/${expense.id}/receipt
post /platform/finance/expenses/${id}/decision
post /platform/flags
post /platform/impersonations/${ending.id}/end
post /platform/invoices
post /platform/invoices/${invoiceId}/void
post /platform/kb/articles
post /platform/kb/images
post /platform/leads
post /platform/leads/${id}/notes
post /platform/leads/${leadId}/convert
post /platform/marketplace/catalogue
post /platform/marketplace/catalogue/${key}/global-disable
post /platform/marketplace/installs/${id}/force-disable
post /platform/master-menus
post /platform/me/mfa/disable
post /platform/me/mfa/enable
post /platform/me/mfa/setup
post /platform/me/notifications/read
post /platform/me/views
post /platform/me/views/import
post /platform/modules
post /platform/modules/sync
post /platform/ops/queue/retry-failed
post /platform/ops/schools/${schoolId}/storage/recompute
post /platform/ops/storage/recompute-all
post /platform/organization-school-requests/${id}/${action}
post /platform/organizations
post /platform/organizations/${id}/admins
post /platform/organizations/${id}/schools
post /platform/organizations/${organizationId}/admins/invite
post /platform/organizations/${organizationId}/reactivate
post /platform/organizations/${organizationId}/schools/move
post /platform/organizations/${organizationId}/schools/onboard
post /platform/organizations/${organizationId}/suspend
post /platform/payments
post /platform/plans
post /platform/plans/${duplicating.id}/duplicate
post /platform/plans/${form.planId}/assign
post /platform/plans/${plan.id}/apply-version
post /platform/plans/${plan.id}/status
post /platform/providers/${p.provider}/test
post /platform/quotations
post /platform/quotes/estimate
post /platform/roles
post /platform/schools
post /platform/schools/${campus.schoolId}/campuses
post /platform/schools/${reminder.schoolId}/reminders
post /platform/schools/${school.id}/impersonate
post /platform/schools/${school.id}/logo
post /platform/schools/${school.id}/reminders
post /platform/schools/${school.id}/subscription/extend
post /platform/schools/${school.id}/subscription/renew
post /platform/schools/${schoolId}/exports
post /platform/schools/${schoolId}/modules/reset
post /platform/schools/${schoolId}/notes
post /platform/settings/branding/logo
post /platform/settings/payments/webhook-secret/rotate
post /platform/settings/registry/${group}/test
post /platform/settings/registry/infrastructure/test
post /platform/settings/security-key/rotate
post /platform/subscription-requests/${id}/${action}
post /platform/support/sla/run
post /platform/support/tickets/${id}/replies
post /public/billing/pay/${token}/order
post /public/billing/pay/${token}/verify
post /school/billing/invoices/${invoiceId}/pay-order
post /school/billing/payments/verify
post /school/billing/requests
post /school/billing/requests/${id}/cancel
post /school/integrations/api-keys
post /school/integrations/api-keys/${k.id}/revoke
post /school/integrations/calendar-feed/rotate
post /school/integrations/webhook-deliveries/${d.id}/redeliver
post /school/integrations/webhooks
post /school/integrations/webhooks/${ep.id}/rotate-secret
post /school/integrations/webhooks/${ep.id}/test
post /school/marketplace/${item.key}/disable
post /school/marketplace/${item.key}/enable
post /school/marketplace/${item.key}/install
post /school/marketplace/${item.key}/test
post /schools
post /support/help/${a.id}/feedback
post /support/impersonation/end
post /support/tickets
post /support/tickets/${id}/replies
post /support/tickets/${ticket.id}/rate
put /platform/appearance
put /platform/billing-ops/settings
put /platform/data-hub/groups/${group.id}/members
put /platform/data-hub/me/filter
put /platform/finance/budgets
put /platform/marketplace/catalogue/${entry.key}/plan-rules
put /platform/me/notification-preferences
put /platform/ops/maintenance/global
put /platform/ops/maintenance/schools/${id}
put /platform/ops/maintenance/schools/${schoolId}
put /platform/plans/${plan.id}/modules/${key}
put /platform/providers/${p.provider}
put /platform/schools/${schoolId}/branding
put /platform/schools/${schoolId}/messaging
put /platform/schools/${schoolId}/onboarding/${key}
put /platform/settings/billing
put /platform/settings/branding
put /platform/settings/registry/${group}
put /platform/settings/retention
put /platform/settings/security
put /platform/settings/storage-policy
put /platform/support/calendar
put /platform/support/sla
put /school/billing/profile
put /school/marketplace/${item.key}/config
~~~
