import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../../api';
import { Button, Card, DataTable, StatusPill, inputClasses } from '../../components/ui';
import { usePlatformAccess, usePlatformQuery } from './lib';
import { OneTimeSecret, usePlatformMutation } from './components';

const field = inputClasses(false);

const emptySchool = {
  name: '', code: '', adminFirstName: '', adminEmail: '',
};

export function OrganizationManagementPanel({ organizationId, members = [], schools = [] }) {
  const { can } = usePlatformAccess();
  const manage = can('schools.manage');
  const profile = usePlatformQuery(['organization-profile', organizationId], `/platform/organizations/${organizationId}/profile`, undefined, Boolean(organizationId));
  const organizations = usePlatformQuery(['organizations', {}], '/platform/organizations', {});
  const [school, setSchool] = useState(emptySchool);
  const [move, setMove] = useState({ schoolId: '', confirm: false });
  const [invite, setInvite] = useState({ firstName: '', lastName: '', email: '' });
  const [campus, setCampus] = useState({ schoolId: '', name: '', code: '' });
  const [secret, setSecret] = useState('');
  const [notice, setNotice] = useState('');

  const onboard = usePlatformMutation(
    () => api.post(`/platform/organizations/${organizationId}/schools/onboard`, {
      name: school.name.trim(),
      ...(school.code.trim() ? { code: school.code.trim() } : {}),
      admin: { firstName: school.adminFirstName.trim(), email: school.adminEmail.trim() },
    }),
    { success: 'School onboarded into this organization', onSuccess: () => setSchool(emptySchool) },
  );
  const moveSchool = usePlatformMutation(
    () => api.post(`/platform/organizations/${organizationId}/schools/move`, { schoolId: move.schoolId.trim(), confirm: move.confirm === true }),
    { success: 'School organization association updated', onSuccess: () => setMove({ schoolId: '', confirm: false }) },
  );
  const suspend = usePlatformMutation(
    () => api.post(`/platform/organizations/${organizationId}/suspend`, { reason: 'Suspended from platform console' }),
    { success: 'Organization suspended' },
  );
  const reactivate = usePlatformMutation(
    () => api.post(`/platform/organizations/${organizationId}/reactivate`, { reason: 'Reactivated from platform console' }),
    { success: 'Organization reactivated' },
  );
  const inviteAdmin = usePlatformMutation(
    () => api.post(`/platform/organizations/${organizationId}/admins/invite`, {
      firstName: invite.firstName.trim(),
      lastName: invite.lastName.trim() || undefined,
      email: invite.email.trim(),
    }),
    {
      success: (data) => data?.message || 'School Super Admin invited',
      onSuccess: (data) => {
        setSecret(data?.data?.temporaryPassword || '');
        setNotice(data?.data?.notification?.email === 'not_configured' ? 'Invite email was not sent because delivery is not configured.' : '');
        setInvite({ firstName: '', lastName: '', email: '' });
      },
    },
  );
  const createCampus = usePlatformMutation(
    () => api.post(`/platform/schools/${campus.schoolId}/campuses`, { name: campus.name.trim(), code: campus.code.trim() }),
    { success: 'Campus created', onSuccess: () => setCampus({ schoolId: campus.schoolId, name: '', code: '' }) },
  );

  const profileSchools = Array.isArray(profile.data?.schools) ? profile.data.schools : schools;
  const subscriptions = Array.isArray(profile.data?.subscriptions) ? profile.data.subscriptions : [];
  const orgOptions = Array.isArray(organizations.data) ? organizations.data : [];

  async function adminAction(userId, action, body) {
    const path = `/platform/organizations/${organizationId}/admins/${userId}/${action}`;
    const response = action === 'scope'
      ? await api.patch(path, body)
      : await api.post(path, body || {});
    return response;
  }

  const activate = usePlatformMutation((userId) => adminAction(userId, 'activate'), { success: 'School Super Admin activated' });
  const deactivate = usePlatformMutation((userId) => adminAction(userId, 'deactivate'), { success: 'School Super Admin deactivated' });
  const revoke = usePlatformMutation((userId) => adminAction(userId, 'revoke-sessions'), { success: 'Sessions revoked' });
  const reset = usePlatformMutation((userId) => adminAction(userId, 'reset-password'), {
    success: 'Password reset initiated',
    onSuccess: (data) => setSecret(data?.data?.temporaryPassword || ''),
  });
  const assign = usePlatformMutation(({ userId, organizationId: target }) => adminAction(userId, 'scope', { organizationId: target }), { success: 'Organization scope assigned' });

  return (
    <div className="space-y-4">
      {manage && (
        <Card title="Organization status">
          <div className="flex flex-wrap gap-2">
            <Button variant="danger" loading={suspend.isPending} onClick={() => { if (window.confirm('Suspend this organization?')) suspend.mutate(); }}>Suspend organization</Button>
            <Button variant="secondary" loading={reactivate.isPending} onClick={() => reactivate.mutate()}>Reactivate organization</Button>
          </div>
        </Card>
      )}
      {manage && (
        <Card title="Onboard a school" subtitle="Creates the school with the existing school service and attaches it to this organization.">
          <form className="grid gap-3 sm:grid-cols-2" onSubmit={(event) => { event.preventDefault(); onboard.mutate(); }}>
            <label className="block text-sm"><span className="mb-1 block font-medium">School name</span><input className={field} required minLength={2} value={school.name} onChange={(event) => setSchool({ ...school, name: event.target.value })} /></label>
            <label className="block text-sm"><span className="mb-1 block font-medium">School code</span><input className={field} value={school.code} onChange={(event) => setSchool({ ...school, code: event.target.value })} /></label>
            <label className="block text-sm"><span className="mb-1 block font-medium">School Admin first name</span><input className={field} required value={school.adminFirstName} onChange={(event) => setSchool({ ...school, adminFirstName: event.target.value })} /></label>
            <label className="block text-sm"><span className="mb-1 block font-medium">School Admin email</span><input className={field} type="email" required value={school.adminEmail} onChange={(event) => setSchool({ ...school, adminEmail: event.target.value })} /></label>
            <div><Button type="submit" loading={onboard.isPending}>Onboard school</Button></div>
          </form>
        </Card>
      )}
      {manage && (
        <Card title="Move an eligible school" subtitle="A move requires confirmation. Schools that already have members or sibling schools cannot be moved. The operational school id is not rewritten.">
          <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => { event.preventDefault(); if (!move.confirm) return; moveSchool.mutate(); }}>
            <label className="block text-sm"><span className="mb-1 block font-medium">School id</span><input className={field} required value={move.schoolId} onChange={(event) => setMove({ ...move, schoolId: event.target.value })} /></label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={move.confirm} onChange={(event) => setMove({ ...move, confirm: event.target.checked })} /> Confirm move</label>
            <Button type="submit" loading={moveSchool.isPending} disabled={!move.confirm || !move.schoolId.trim()}>Move school</Button>
          </form>
        </Card>
      )}
      <Card title="School subscriptions" subtitle="Organization entitlements are the school subscriptions that belong to this organization. Existing school subscriptions remain the billing source.">
        <DataTable
          mode="client"
          loading={profile.isLoading}
          rows={subscriptions.map((row) => ({ id: row.schoolId, ...row }))}
          emptyTitle="No school subscriptions"
          columns={[
            { key: 'schoolName', header: 'School' },
            { key: 'plan', header: 'Plan', render: (row) => row.subscription?.plan?.name || '—' },
            { key: 'status', header: 'Status', render: (row) => <StatusPill status={row.subscription?.status} /> },
            { key: 'amount', header: 'Amount', render: (row) => row.subscription?.amount ?? '—' },
          ]}
        />
      </Card>
      <Card title="Campuses / branches" subtitle="A branch is a campus inside one school. maxBranches limits campuses of that school.">
        <DataTable
          mode="client"
          rows={profileSchools.flatMap((row) => (row.campuses || []).map((campusRow) => ({ ...campusRow, schoolName: row.name, id: campusRow.id })))}
          emptyTitle="No campuses"
          columns={[
            { key: 'schoolName', header: 'School' },
            { key: 'name', header: 'Campus' },
            { key: 'code', header: 'Code' },
            { key: 'isPrimary', header: 'Primary', render: (row) => (row.isPrimary ? 'Yes' : 'No') },
          ]}
        />
        {manage && (
          <form className="mt-3 grid gap-3 sm:grid-cols-3" onSubmit={(event) => { event.preventDefault(); createCampus.mutate(); }}>
            <label className="block text-sm">
              <span className="mb-1 block font-medium">School</span>
              <select className={field} required value={campus.schoolId} onChange={(event) => setCampus({ ...campus, schoolId: event.target.value })}>
                <option value="">Select school</option>
                {profileSchools.map((row) => <option key={row.id} value={row.id}>{row.name}</option>)}
              </select>
            </label>
            <label className="block text-sm"><span className="mb-1 block font-medium">Campus name</span><input className={field} required value={campus.name} onChange={(event) => setCampus({ ...campus, name: event.target.value })} /></label>
            <label className="block text-sm"><span className="mb-1 block font-medium">Campus code</span><input className={field} required value={campus.code} onChange={(event) => setCampus({ ...campus, code: event.target.value })} /></label>
            <div><Button type="submit" loading={createCampus.isPending}>Add campus</Button></div>
          </form>
        )}
      </Card>
      <Card title="School Super Admin accounts">
        {notice && <p className="mb-2 text-sm text-ink-muted">{notice}</p>}
        {secret && <div className="mb-3"><OneTimeSecret value={secret} note="Copy this temporary password now. The current password is never returned." /></div>}
        <DataTable
          mode="client"
          rows={members}
          emptyTitle="No organization administrators"
          columns={[
            { key: 'name', header: 'Name', render: (row) => [row.user?.firstName, row.user?.lastName].filter(Boolean).join(' ') || '—' },
            { key: 'email', header: 'Email', render: (row) => row.user?.email || '—' },
            { key: 'status', header: 'Account', render: (row) => <StatusPill status={row.user?.status || row.status} /> },
            {
              key: 'actions',
              header: 'Actions',
              render: (row) => (manage ? (
                <div className="flex flex-wrap gap-1">
                  <Button size="sm" variant="secondary" onClick={() => activate.mutate(row.userId)}>Activate</Button>
                  <Button size="sm" variant="secondary" onClick={() => deactivate.mutate(row.userId)}>Deactivate</Button>
                  <Button size="sm" variant="secondary" onClick={() => reset.mutate(row.userId)}>Reset password</Button>
                  <Button size="sm" variant="secondary" onClick={() => revoke.mutate(row.userId)}>Revoke sessions</Button>
                  <select
                    className={field}
                    aria-label="Assign organization scope"
                    defaultValue=""
                    onChange={(event) => {
                      if (event.target.value) assign.mutate({ userId: row.userId, organizationId: event.target.value });
                    }}
                  >
                    <option value="">Assign scope</option>
                    {orgOptions.filter((org) => org.id !== organizationId).map((org) => <option key={org.id} value={org.id}>{org.name}</option>)}
                  </select>
                </div>
              ) : '—'),
            },
          ]}
        />
        <p className="mt-2 text-xs text-ink-muted">Managed schools stay on this organization. Open a school from the schools table.</p>
        <ul className="mt-1 text-sm">
          {schools.map((row) => <li key={row.id}><Link className="text-primary" to={`/app/schools/${row.id}`}>{row.name}</Link></li>)}
        </ul>
        {manage && (
          <form className="mt-3 grid gap-3 sm:grid-cols-3" onSubmit={(event) => { event.preventDefault(); inviteAdmin.mutate(); }}>
            <label className="block text-sm"><span className="mb-1 block font-medium">First name</span><input className={field} required value={invite.firstName} onChange={(event) => setInvite({ ...invite, firstName: event.target.value })} /></label>
            <label className="block text-sm"><span className="mb-1 block font-medium">Last name</span><input className={field} value={invite.lastName} onChange={(event) => setInvite({ ...invite, lastName: event.target.value })} /></label>
            <label className="block text-sm"><span className="mb-1 block font-medium">Email</span><input className={field} type="email" required value={invite.email} onChange={(event) => setInvite({ ...invite, email: event.target.value })} /></label>
            <div><Button type="submit" loading={inviteAdmin.isPending}>Invite School Super Admin</Button></div>
          </form>
        )}
      </Card>
    </div>
  );
}
