import { useMemo, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Plus, Shield } from 'lucide-react';
import { api, errorMessage } from '../../api';
import {
  Badge, Button, Card, DataTable, FilterBar, FilterSelect, Modal, Tabs, useFilters, useNotify,
} from '../../components/ui';
import { ConsoleHeader } from './ui';
import { accessLabel, nextAccess, usePlatformQuery } from './lib';

const ROLE_FILTER = [
  { value: 'admin', label: 'Admin' },
  { value: 'teacher', label: 'Teacher' },
  { value: 'student', label: 'Student' },
  { value: 'parent', label: 'Parent' },
  { value: 'super-admin', label: 'Platform' },
];

export function UsersRolesPage() {
  const notify = useNotify();
  const queryClient = useQueryClient();
  const [tab, setTab] = useState('directory');
  const { filters, setFilter, reset, isDirty } = useFilters('platform.users', { role: '', status: '' });
  const params = Object.fromEntries(Object.entries(filters).filter(([, v]) => v));
  const users = usePlatformQuery('users', '/platform/users', params);
  const rolesQuery = usePlatformQuery('roles', '/platform/roles');
  const [selectedRoleId, setSelectedRoleId] = useState(null);
  const [creating, setCreating] = useState(false);
  const [roleName, setRoleName] = useState('');

  const roles = rolesQuery.data?.roles || [];
  const modules = rolesQuery.data?.modules || [];
  const activeRole = useMemo(
    () => roles.find((r) => r.id === (selectedRoleId || roles[0]?.id)) || null,
    [roles, selectedRoleId],
  );

  const createRole = useMutation({
    mutationFn: () => api.post('/platform/roles', { name: roleName }),
    onSuccess: (body) => {
      notify.success(body.message || 'Role created');
      setCreating(false);
      setRoleName('');
      setSelectedRoleId(body.data?.id);
      queryClient.invalidateQueries({ queryKey: ['platform', 'roles'] });
    },
    onError: (error) => notify.error(errorMessage(error)),
  });

  const cycle = useMutation({
    mutationFn: ({ roleId, module, access }) => api.patch(`/platform/roles/${roleId}/access`, { module, access }),
    onSuccess: (body) => {
      notify.success(body.message || 'Updated');
      queryClient.setQueryData(['platform', 'roles', {}], (current) => {
        if (!current) return current;
        return {
          ...current,
          roles: (current.roles || []).map((role) => (role.id === body.data.id ? body.data : role)),
        };
      });
      queryClient.invalidateQueries({ queryKey: ['platform', 'roles'] });
    },
    onError: (error) => notify.error(errorMessage(error)),
  });

  const counts = users.data?.counts || {};
  const columns = [
    {
      key: 'name',
      header: 'User',
      sortable: true,
      render: (row) => (
        <div>
          <p className="font-medium text-ink">{row.name}</p>
          <p className="text-xs text-ink-muted">{row.email}</p>
        </div>
      ),
    },
    { key: 'role', header: 'Role', render: (row) => <Badge tone="primary">{row.role}</Badge> },
    { key: 'schoolName', header: 'School' },
    { key: 'status', header: 'Status', render: (row) => <Badge tone={row.status === 'active' ? 'green' : 'amber'}>{row.status}</Badge> },
  ];

  return (
    <div>
      <ConsoleHeader
        theme="blue"
        icon={Shield}
        title="Platform Users & Roles"
        subtitle="Directory across tenants plus platform permission matrix with cycling access badges"
        crumbs={[{ label: 'Home', to: '/app' }, { label: 'Users & Roles' }]}
        loading={users.isLoading}
        stats={[
          { label: 'Admins', value: counts.admin ?? '—' },
          { label: 'Teachers', value: counts.teacher ?? '—' },
          { label: 'Students', value: counts.student ?? '—' },
          { label: 'Parents', value: counts.parent ?? '—' },
          { label: 'Platform', value: counts.platform ?? '—' },
        ]}
      />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { key: 'directory', label: 'Directory' },
          { key: 'roles', label: 'Roles & permissions' },
        ]}
      />

      {tab === 'directory' && (
        <div className="mt-4">
          <FilterBar onReset={reset} resetDisabled={!isDirty}>
            <FilterSelect label="Role" value={filters.role} onChange={(v) => setFilter('role', v)} options={ROLE_FILTER} />
            <FilterSelect label="Status" value={filters.status} onChange={(v) => setFilter('status', v)} options={[{ value: 'active', label: 'Active' }, { value: 'disabled', label: 'Disabled' }]} />
          </FilterBar>
          <DataTable
            mode="client"
            columns={columns}
            rows={users.data?.rows || []}
            loading={users.isLoading}
            error={users.error}
            onRetry={() => users.refetch()}
            searchable
            exportable
            exportFilename="platform-users.csv"
            label="users"
            emptyTitle="No users found"
          />
        </div>
      )}

      {tab === 'roles' && (
        <div className="mt-4 grid gap-4 lg:grid-cols-[240px_1fr]">
          <Card title="Roles" actions={<Button size="sm" variant="outline" onClick={() => setCreating(true)}><Plus size={14} /> Create Role</Button>} padded>
            <ul className="space-y-1">
              {roles.map((role) => (
                <li key={role.id}>
                  <button
                    type="button"
                    onClick={() => setSelectedRoleId(role.id)}
                    className={`w-full rounded-btn px-3 py-2 text-left text-sm ${activeRole?.id === role.id ? 'bg-primary text-white' : 'hover:bg-surface-sunken'}`}
                  >
                    {role.name}
                  </button>
                </li>
              ))}
            </ul>
          </Card>
          {activeRole && (
            <Card title={activeRole.name} subtitle={activeRole.description || 'Click a badge to cycle access: None → Read → Write → Full'} padded>
              <div className="overflow-x-auto rounded-card border border-line">
                <table className="min-w-full text-sm">
                  <thead className="bg-surface-sunken text-xs uppercase tracking-wide text-ink-muted">
                    <tr>
                      <th className="px-4 py-3 text-left">Module</th>
                      <th className="px-4 py-3 text-center">Access</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {modules.map((module) => {
                      const flags = activeRole.permissions?.[module.key] || {};
                      return (
                        <tr key={module.key}>
                          <td className="px-4 py-3 font-medium text-ink">{module.label}</td>
                          <td className="px-4 py-3 text-center">
                            <button
                              type="button"
                              className="rounded-full bg-surface-sunken px-3 py-1 text-xs font-semibold text-ink"
                              onClick={() => cycle.mutate({ roleId: activeRole.id, module: module.key, access: nextAccess(flags) })}
                            >
                              {accessLabel(flags)}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </div>
      )}

      {creating && (
        <Modal open title="Create Role" onClose={() => setCreating(false)}
          footer={(
            <>
              <Button variant="outline" onClick={() => setCreating(false)}>Cancel</Button>
              <Button loading={createRole.isPending} onClick={() => createRole.mutate()}>Create</Button>
            </>
          )}
        >
          <label className="block space-y-1 text-sm">
            Role name
            <input className="w-full rounded-btn border border-line px-3 py-2" value={roleName} onChange={(e) => setRoleName(e.target.value)} />
          </label>
        </Modal>
      )}
    </div>
  );
}
