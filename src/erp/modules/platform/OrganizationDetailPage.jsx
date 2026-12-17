import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Building2 } from 'lucide-react';
import { api } from '../../api';
import {
  Button, Card, DataTable, ErrorState, Spinner, StatusPill, inputClasses,
} from '../../components/ui';
import { ConsoleHeader } from './ui';
import { formatWhen, usePlatformAccess, usePlatformQuery } from './lib';
import { OneTimeSecret, usePlatformMutation } from './components';
import { PlatformOnly } from '../school-organization/guards';
import { OrganizationManagementPanel } from './OrganizationManagementPanel';

const field = inputClasses(false);

export function OrganizationDetailPage() {
  return (
    <PlatformOnly>
      <DetailBody />
    </PlatformOnly>
  );
}

function DetailBody() {
  const { id } = useParams();
  const { can } = usePlatformAccess();
  const manage = can('schools.manage');
  const query = usePlatformQuery(['organization', id], `/platform/organizations/${id}`, undefined, Boolean(id));
  const [auditPage, setAuditPage] = useState(1);
  const audit = usePlatformQuery(['organization-audit', id, auditPage], `/platform/organizations/${id}/audit`, { page: auditPage, limit: 50 }, Boolean(id));
  const [form, setForm] = useState({ name: '', code: '', status: 'active' });
  const [schoolId, setSchoolId] = useState('');
  const [admin, setAdmin] = useState({ firstName: '', lastName: '', email: '', username: '', phone: '', password: '', mustChangePassword: true });
  const [temporaryPassword, setTemporaryPassword] = useState('');

  const organization = query.data;
  useEffect(() => {
    if (!organization) return;
    setForm({ name: organization.name || '', code: organization.code || '', status: organization.status || 'active' });
  }, [organization]);

  const save = usePlatformMutation(
    () => api.patch(`/platform/organizations/${id}`, {
      name: form.name.trim(),
      code: form.code.trim(),
      status: form.status,
    }),
    { success: 'Organization updated' },
  );
  const attach = usePlatformMutation(
    () => api.post(`/platform/organizations/${id}/schools`, { schoolId: schoolId.trim() }),
    { success: 'School attached', onSuccess: () => setSchoolId('') },
  );
  const createAdmin = usePlatformMutation(
    () => api.post(`/platform/organizations/${id}/admins`, {
      firstName: admin.firstName.trim(),
      lastName: admin.lastName.trim() || undefined,
      email: admin.email.trim(),
      username: admin.username.trim() || undefined,
      phone: admin.phone.trim() || undefined,
      mustChangePassword: Boolean(admin.mustChangePassword),
      ...(admin.password.trim() ? { password: admin.password } : {}),
    }),
    {
      success: (data) => data?.message || 'Organization admin created',
      onSuccess: (data) => {
        setTemporaryPassword(data?.data?.temporaryPassword || '');
        setAdmin({ firstName: '', lastName: '', email: '', username: '', phone: '', password: '', mustChangePassword: true });
      },
    },
  );

  if (query.isLoading) return <Spinner />;
  if (query.isError) return <ErrorState error={query.error} title="Could not load this organization" onRetry={() => query.refetch()} />;

  const schools = Array.isArray(organization?.schools) ? organization.schools : [];
  const members = Array.isArray(organization?.members) ? organization.members : [];
  const auditRows = Array.isArray(audit.data) ? audit.data : [];

  return (
    <section className="min-w-0 space-y-4">
      <ConsoleHeader
        icon={Building2}
        title={organization?.name || 'Organization'}
        subtitle={organization?.code || ''}
        crumbs={[{ label: 'Organizations', to: '/app/organizations' }, { label: organization?.name || 'Organization' }]}
      />
      {manage && (
        <Card title="Name and status">
          <form className="grid gap-3 sm:grid-cols-3" onSubmit={(event) => { event.preventDefault(); save.mutate(); }}>
            <label className="block text-sm"><span className="mb-1 block font-medium">Name</span><input className={field} required minLength={2} value={form.name} onChange={(event) => setForm({ ...form, name: event.target.value })} /></label>
            <label className="block text-sm"><span className="mb-1 block font-medium">Code</span><input className={field} required minLength={2} value={form.code} onChange={(event) => setForm({ ...form, code: event.target.value })} /></label>
            <label className="block text-sm">
              <span className="mb-1 block font-medium">Status</span>
              <select className={field} value={form.status} onChange={(event) => setForm({ ...form, status: event.target.value })}>
                <option value="active">Active</option>
                <option value="disabled">Disabled</option>
              </select>
            </label>
            <div><Button type="submit" loading={save.isPending}>Save changes</Button></div>
          </form>
        </Card>
      )}
      <Card title="Schools">
        <DataTable
          mode="client"
          rows={schools}
          emptyTitle="No schools attached"
          emptyDescription="Attach an eligible existing school by its id."
          columns={[
            { key: 'name', header: 'School', render: (row) => <Link className="font-semibold text-primary" to={`/app/schools/${row.id}`}>{row.name}</Link> },
            { key: 'code', header: 'Code' },
            { key: 'status', header: 'Status', render: (row) => <StatusPill status={row.status} /> },
            { key: 'city', header: 'Location', render: (row) => [row.city, row.state].filter(Boolean).join(', ') || '—' },
          ]}
        />
        {manage && (
          <form className="mt-3 flex flex-wrap items-end gap-2" onSubmit={(event) => { event.preventDefault(); attach.mutate(); }}>
            <label className="block text-sm"><span className="mb-1 block font-medium">School id</span><input className={field} required value={schoolId} onChange={(event) => setSchoolId(event.target.value)} placeholder="Existing school id" /></label>
            <Button type="submit" loading={attach.isPending} disabled={!schoolId.trim()}>Attach school</Button>
          </form>
        )}
      </Card>
      <Card title="School Super Admins">
        <DataTable
          mode="client"
          rows={members}
          emptyTitle="No organization administrators"
          columns={[
            { key: 'name', header: 'Name', render: (row) => [row.user?.firstName, row.user?.lastName].filter(Boolean).join(' ') || '—' },
            { key: 'email', header: 'Email', render: (row) => row.user?.email || '—' },
            { key: 'roleKey', header: 'Role' },
            { key: 'status', header: 'Status', render: (row) => <StatusPill status={row.status} /> },
          ]}
        />
        {temporaryPassword && (
          <div className="mt-3">
            <OneTimeSecret value={temporaryPassword} note="Copy this temporary password now and share it securely. It will not be shown again." />
          </div>
        )}
        {manage && (
          <form className="mt-3 grid gap-3 sm:grid-cols-2" onSubmit={(event) => { event.preventDefault(); createAdmin.mutate(); }}>
            <label className="block text-sm"><span className="mb-1 block font-medium">First name *</span><input className={field} required value={admin.firstName} onChange={(event) => setAdmin({ ...admin, firstName: event.target.value })} /></label>
            <label className="block text-sm"><span className="mb-1 block font-medium">Last name</span><input className={field} value={admin.lastName} onChange={(event) => setAdmin({ ...admin, lastName: event.target.value })} /></label>
            <label className="block text-sm"><span className="mb-1 block font-medium">Email *</span><input className={field} type="email" required value={admin.email} onChange={(event) => setAdmin({ ...admin, email: event.target.value })} /></label>
            <label className="block text-sm"><span className="mb-1 block font-medium">Username</span><input className={field} value={admin.username} onChange={(event) => setAdmin({ ...admin, username: event.target.value })} /></label>
            <label className="block text-sm"><span className="mb-1 block font-medium">Phone</span><input className={field} value={admin.phone} onChange={(event) => setAdmin({ ...admin, phone: event.target.value })} /></label>
            <label className="block text-sm"><span className="mb-1 block font-medium">Password (optional)</span><input className={field} type="password" minLength={8} value={admin.password} onChange={(event) => setAdmin({ ...admin, password: event.target.value })} autoComplete="new-password" /></label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={admin.mustChangePassword} onChange={(event) => setAdmin({ ...admin, mustChangePassword: event.target.checked })} /> Require password change</label>
            <div className="sm:col-span-2"><Button type="submit" loading={createAdmin.isPending}>Create School Super Admin</Button></div>
          </form>
        )}
      </Card>
      <OrganizationManagementPanel organizationId={id} members={members} schools={schools} />
      <Card title="Organization audit">
        {audit.isError && <ErrorState error={audit.error} title="Could not load organization audit" onRetry={() => audit.refetch()} />}
        {!audit.isError && (
          <DataTable
            mode="client"
            loading={audit.isLoading}
            rows={auditRows}
            emptyTitle="No organization audit records"
            columns={[
              { key: 'createdAt', header: 'When', render: (row) => formatWhen(row.createdAt) },
              { key: 'action', header: 'Action' },
              { key: 'summary', header: 'Summary', render: (row) => row.summary || '—' },
              { key: 'actorRole', header: 'Actor', render: (row) => row.actorRole || '—' },
              { key: 'reason', header: 'Reason', render: (row) => row.reason || '—' },
            ]}
          />
        )}
        <div className="mt-3 flex gap-2">
          <Button size="sm" variant="secondary" disabled={auditPage <= 1} onClick={() => setAuditPage((value) => value - 1)}>Previous</Button>
          <Button size="sm" variant="secondary" disabled={auditRows.length < 50} onClick={() => setAuditPage((value) => value + 1)}>Next</Button>
        </div>
      </Card>
    </section>
  );
}
