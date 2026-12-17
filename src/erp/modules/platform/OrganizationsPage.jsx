import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Building2 } from 'lucide-react';
import {
  Button, DataTable, ErrorState, StatusPill, inputClasses,
} from '../../components/ui';
import { ConsoleHeader, consoleBtn } from './ui';
import { formatWhen, usePlatformAccess, usePlatformQuery } from './lib';
import { PlatformOnly } from '../school-organization/guards';

export function OrganizationsPage() {
  return (
    <PlatformOnly>
      <OrganizationsBody />
    </PlatformOnly>
  );
}

function OrganizationsBody() {
  const navigate = useNavigate();
  const { can } = usePlatformAccess();
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const params = { ...(q.trim() ? { q: q.trim() } : {}), ...(status ? { status } : {}) };
  const query = usePlatformQuery(['organizations', params], '/platform/organizations', params);
  const rows = Array.isArray(query.data) ? query.data : [];

  return (
    <section className="min-w-0 space-y-4">
      <ConsoleHeader
        icon={Building2}
        title="Organizations"
        subtitle="Organizations own one or more schools. Campus stays inside a school."
        crumbs={[{ label: 'Organizations' }]}
        actions={can('schools.manage') ? <Link to="/app/organizations/new" className={consoleBtn.solid}>Create organization</Link> : null}
      />
      <div className="flex flex-wrap gap-2">
        <input className={inputClasses(false)} placeholder="Search name or code" value={q} onChange={(event) => setQ(event.target.value)} />
        <select className={inputClasses(false)} value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Status">
          <option value="">All statuses</option>
          <option value="active">Active</option>
          <option value="disabled">Disabled</option>
        </select>
      </div>
      {query.isError && <ErrorState error={query.error} title="Could not load organizations" onRetry={() => query.refetch()} />}
      {!query.isError && (
        <DataTable
          mode="client"
          loading={query.isLoading}
          rows={rows}
          emptyTitle="No organizations"
          emptyDescription="Create an organization to group schools."
          onRowClick={(row) => navigate(`/app/organizations/${row.id}`)}
          columns={[
            { key: 'name', header: 'Organization', sortable: true, render: (row) => <Link className="font-semibold text-primary" to={`/app/organizations/${row.id}`}>{row.name}</Link> },
            { key: 'code', header: 'Code', sortable: true },
            { key: 'status', header: 'Status', render: (row) => <StatusPill status={row.status} /> },
            { key: 'schoolCount', header: 'Schools', render: (row) => row.schoolCount ?? 0 },
            { key: 'memberCount', header: 'Members', render: (row) => row.memberCount ?? 0 },
            { key: 'createdAt', header: 'Created', render: (row) => formatWhen(row.createdAt) },
          ]}
        />
      )}
      {can('schools.manage') && (
        <Button variant="secondary" onClick={() => navigate('/app/organizations/new')}>Create organization</Button>
      )}
    </section>
  );
}
