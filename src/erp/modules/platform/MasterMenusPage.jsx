import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { ListTree, Plus } from 'lucide-react';
import { api, errorMessage } from '../../api';
import {
  Badge, Button, DataTable, Modal, useNotify,
} from '../../components/ui';
import { ConsoleHeader, consoleBtn, countWhere } from './ui';
import { usePlatformQuery } from './lib';

const inputClass = 'w-full rounded-btn border border-line bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20';
const blank = { key: '', label: '', path: '', icon: '', roles: 'super-admin', groupName: 'Platform', sortOrder: 0, notes: '' };

export function MasterMenusPage() {
  const notify = useNotify();
  const queryClient = useQueryClient();
  const query = usePlatformQuery('master-menus', '/platform/master-menus');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(blank);

  const create = useMutation({
    mutationFn: () => api.post('/platform/master-menus', {
      ...form,
      roles: String(form.roles || '').split(',').map((r) => r.trim()).filter(Boolean),
      sortOrder: Number(form.sortOrder) || 0,
    }),
    onSuccess: (body) => {
      notify.success(body.data?.message || body.message || 'Menu recorded');
      setOpen(false);
      setForm(blank);
      queryClient.invalidateQueries({ queryKey: ['platform', 'master-menus'] });
    },
    onError: (error) => notify.error(errorMessage(error)),
  });

  const remove = useMutation({
    mutationFn: (id) => api.delete(`/platform/master-menus/${id}`),
    onSuccess: () => {
      notify.success('Menu item deleted');
      queryClient.invalidateQueries({ queryKey: ['platform', 'master-menus'] });
    },
    onError: (error) => notify.error(errorMessage(error)),
  });

  const columns = [
    { key: 'key', header: 'Key', sortable: true },
    { key: 'label', header: 'Label', sortable: true },
    { key: 'path', header: 'Path' },
    { key: 'groupName', header: 'Group' },
    {
      key: 'roles',
      header: 'Roles',
      render: (row) => (
        <div className="flex flex-wrap gap-1">
          {(row.roles || []).map((role) => <Badge key={role} tone="primary">{role}</Badge>)}
        </div>
      ),
    },
    {
      key: 'isActive',
      header: 'Active',
      render: (row) => <Badge tone={row.isActive ? 'green' : 'gray'}>{row.isActive ? 'Yes' : 'No'}</Badge>,
    },
    { key: 'sortOrder', header: 'Order', sortable: true },
  ];

  return (
    <div>
      <ConsoleHeader
        theme="cyan"
        icon={ListTree}
        title="Master Menus"
        subtitle="Menu registry. Live role navigation is not changed by these records."
        crumbs={[{ label: 'Home', to: '/app' }, { label: 'Platform Configuration', to: '/app/platform-configuration' }, { label: 'Master Menus' }]}
        loading={query.isLoading}
        stats={[
          { label: 'Menu items', value: (query.data || []).length },
          { label: 'Active', value: countWhere(query.data || [], (r) => r.isActive) },
          { label: 'Groups', value: new Set((query.data || []).map((r) => r.groupName)).size },
        ]}
        actions={<button type="button" className={consoleBtn.solid} onClick={() => setOpen(true)}><Plus size={16} /> Add menu item</button>}
      />
      <DataTable
        mode="client"
        columns={columns}
        rows={query.data || []}
        loading={query.isLoading}
        error={query.error}
        onRetry={() => query.refetch()}
        searchable
        exportable
        exportFilename="master-menus.csv"
        label="menu items"
        emptyTitle="No menu records"
        rowActions={(row) => [{ label: 'Delete', onClick: () => remove.mutate(row.id) }]}
      />

      {open && (
        <Modal open title="Add menu item" description="Registry only — does not rewrite the Super Admin sidebar" onClose={() => setOpen(false)}
          footer={(
            <>
              <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button loading={create.isPending} onClick={() => create.mutate()}>Save</Button>
            </>
          )}
        >
          <div className="grid gap-3 md:grid-cols-2">
            <label className="space-y-1 text-sm">Key<input className={inputClass} value={form.key} onChange={(e) => setForm({ ...form, key: e.target.value })} placeholder="schools" /></label>
            <label className="space-y-1 text-sm">Label<input className={inputClass} value={form.label} onChange={(e) => setForm({ ...form, label: e.target.value })} /></label>
            <label className="space-y-1 text-sm">Path<input className={inputClass} value={form.path} onChange={(e) => setForm({ ...form, path: e.target.value })} placeholder="/app/schools" /></label>
            <label className="space-y-1 text-sm">Icon<input className={inputClass} value={form.icon} onChange={(e) => setForm({ ...form, icon: e.target.value })} placeholder="Building2" /></label>
            <label className="space-y-1 text-sm">Roles (comma-separated)<input className={inputClass} value={form.roles} onChange={(e) => setForm({ ...form, roles: e.target.value })} /></label>
            <label className="space-y-1 text-sm">Group<input className={inputClass} value={form.groupName} onChange={(e) => setForm({ ...form, groupName: e.target.value })} /></label>
            <label className="space-y-1 text-sm">Sort order<input className={inputClass} type="number" value={form.sortOrder} onChange={(e) => setForm({ ...form, sortOrder: e.target.value })} /></label>
            <label className="space-y-1 text-sm md:col-span-2">Notes<input className={inputClass} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></label>
          </div>
        </Modal>
      )}
    </div>
  );
}
