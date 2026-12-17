import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Network } from 'lucide-react';
import { Card, DataTable, ErrorState, KpiTile, Spinner, StatusPill } from '../../components/ui';
import { ConsoleHeader } from './ui';
import { formatWhen, money, usePlatformQuery } from './lib';
import { PlatformOnly } from '../school-organization/guards';

export function HierarchyMonitoringPage() {
  return (
    <PlatformOnly>
      <HierarchyBody />
    </PlatformOnly>
  );
}

function HierarchyBody() {
  const query = usePlatformQuery(['hierarchy'], '/platform/monitoring/hierarchy');
  const [organizationId, setOrganizationId] = useState('');
  const [schoolId, setSchoolId] = useState('');
  const organization = usePlatformQuery(['hierarchy-org', organizationId], `/platform/monitoring/hierarchy/organizations/${organizationId}`, undefined, Boolean(organizationId));
  const school = usePlatformQuery(['hierarchy-school', schoolId], `/platform/monitoring/hierarchy/schools/${schoolId}`, undefined, Boolean(schoolId));
  const data = query.data;
  const totals = data?.totals || {};

  if (query.isLoading) return <Spinner />;
  if (query.isError) return <ErrorState error={query.error} title="Could not load platform hierarchy" onRetry={() => query.refetch()} />;

  return (
    <section className="min-w-0 space-y-4">
      <ConsoleHeader
        icon={Network}
        title="Hierarchy monitoring"
        subtitle="Platform, organization, school, and campus aggregates. Student records are not listed here."
        crumbs={[{ label: 'Dashboard', to: '/app' }, { label: 'Hierarchy monitoring' }]}
      />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-6">
        <KpiTile label="Organizations" value={totals.organizations ?? 0} />
        <KpiTile label="Schools" value={totals.schools ?? 0} />
        <KpiTile label="Campuses" value={totals.campuses ?? 0} />
        <KpiTile label="School Super Admins" value={totals.activeSchoolSuperAdmins ?? 0} />
        <KpiTile label="School Admins" value={totals.activeSchoolAdmins ?? 0} />
        <KpiTile label="Students" value={totals.students ?? 0} />
        <KpiTile label="Staff" value={totals.staff ?? 0} />
        <KpiTile label="Suspended organizations" value={totals.suspendedOrganizations ?? 0} />
        <KpiTile label="Suspended schools" value={totals.suspendedSchools ?? 0} />
        <KpiTile label="Support tickets" value={totals.supportTickets ?? 0} />
        <KpiTile label="Active support sessions" value={totals.activeSupportSessions ?? 0} />
        <KpiTile label="Collected revenue" value={money(data?.revenue?.collected)} />
      </div>
      <Card title="Plan utilization" subtitle="School subscriptions remain the billing source. Plan names are not renamed.">
        <DataTable
          mode="client"
          rows={data?.planUtilization || []}
          emptyTitle="No plan utilization"
          columns={[
            { key: 'plan', header: 'Plan' },
            { key: 'schools', header: 'Schools' },
          ]}
        />
      </Card>
      <Card title="Subscription status">
        <DataTable
          mode="client"
          rows={Object.entries(data?.subscriptionStatus || {}).map(([status, count]) => ({ id: status, status, count }))}
          emptyTitle="No subscription status"
          columns={[
            { key: 'status', header: 'Status', render: (row) => <StatusPill status={row.status} /> },
            { key: 'count', header: 'Schools' },
          ]}
        />
      </Card>
      <Card title="Organizations" subtitle="Select an organization to drill down. Counts are aggregated.">
        <DataTable
          mode="client"
          rows={data?.organizations || []}
          emptyTitle="No organizations"
          onRowClick={(row) => { setOrganizationId(row.id); setSchoolId(''); }}
          columns={[
            { key: 'name', header: 'Organization', render: (row) => <button type="button" className="font-semibold text-primary" onClick={() => { setOrganizationId(row.id); setSchoolId(''); }}>{row.name}</button> },
            { key: 'code', header: 'Code' },
            { key: 'status', header: 'Status', render: (row) => <StatusPill status={row.status} /> },
            { key: 'schoolCount', header: 'Schools' },
            { key: 'campuses', header: 'Campuses' },
            { key: 'students', header: 'Students' },
            { key: 'staff', header: 'Staff' },
          ]}
        />
      </Card>
      {organizationId && (
        <Card title="Organization drill-down">
          {organization.isLoading && <Spinner />}
          {organization.isError && <ErrorState error={organization.error} title="Could not load organization overview" onRetry={() => organization.refetch()} />}
          {organization.data && (
            <>
              <p className="mb-3 text-sm text-ink-muted">
                {organization.data.organization?.name} · {organization.data.organization?.status}
                {' · '}
                <Link className="font-semibold text-primary" to={`/app/organizations/${organizationId}`}>Open profile</Link>
              </p>
              <DataTable
                mode="client"
                rows={organization.data.schools || []}
                emptyTitle="No schools in this organization"
                onRowClick={(row) => setSchoolId(row.id)}
                columns={[
                  { key: 'name', header: 'School', render: (row) => <Link className="font-semibold text-primary" to={`/app/schools/${row.id}`}>{row.name}</Link> },
                  { key: 'status', header: 'Status', render: (row) => <StatusPill status={row.status} /> },
                  { key: 'campusCount', header: 'Campuses' },
                  { key: 'students', header: 'Students' },
                  { key: 'staff', header: 'Staff' },
                  { key: 'subscription', header: 'Subscription', render: (row) => row.subscription?.status || 'None' },
                ]}
              />
            </>
          )}
        </Card>
      )}
      {schoolId && (
        <Card title="School operational overview" subtitle="Aggregated operational information only.">
          {school.isLoading && <Spinner />}
          {school.isError && <ErrorState error={school.error} title="Could not load school overview" onRetry={() => school.refetch()} />}
          {school.data && (
            <>
              <p className="mb-3 text-sm">
                {school.data.organization?.name || 'Standalone organization'}
                {' → '}
                {school.data.school?.name}
                {' · '}
                Students {school.data.operationalOverview?.students ?? 0}
                {' · '}
                Staff {school.data.operationalOverview?.staff ?? 0}
                {' · '}
                Status {school.data.operationalOverview?.status}
                {school.data.school?.subscription?.endDate ? ` · Ends ${formatWhen(school.data.school.subscription.endDate)}` : ''}
              </p>
              <DataTable
                mode="client"
                rows={school.data.school?.campuses || []}
                emptyTitle="No campuses"
                columns={[
                  { key: 'name', header: 'Campus / branch' },
                  { key: 'code', header: 'Code' },
                  { key: 'isPrimary', header: 'Primary', render: (row) => (row.isPrimary ? 'Yes' : 'No') },
                  { key: 'admissions', header: 'Admissions' },
                ]}
              />
            </>
          )}
        </Card>
      )}
    </section>
  );
}
