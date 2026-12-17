import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Building2, Plus } from 'lucide-react';
import { api } from '../../api';
import {
  Badge, Button, DataTable, FilterBar, FilterSelect, Modal, StatusPill, useFilters, useServerTable,
} from '../../components/ui';
import { ConsoleHeader, SchoolCell, consoleBtn } from './ui';
import {
  BOARDS, PLATFORM, STATUS_MAP, TENANT_STATUSES, formatDate, statusLabel, usePlatformAccess, usePlatformQuery,
} from './lib';
import {
  Field, PrivilegedActionDialog, UtilizationBar, inputCls, privileged, usePlatformMutation,
} from './components';
// ---- C4 BEGIN: bulk actions, CSV export, saved views, compare ----
import { BulkActionsBar, ExportCsvButton, SavedViews, selectionColumn } from './console/schoolsBulk';
// ---- C4 END ----
// ---- F2 BEGIN: global group / region / tag filter ----
import { GroupFilterBar, useGlobalGroupFilter } from './data-hub/GroupFilterBar';
// ---- F2 END ----

/*
 * All schools (§2): server-side search, filters and pagination over GET /platform/schools (B1).
 * Row click opens the school detail page; quick actions cover suspend / reactivate / remind.
 */

const NEAR_LIMIT = [
  { value: 'student', label: 'Near student limit' },
  { value: 'staff', label: 'Near staff limit' },
];

function ReminderModal({ school, onClose }) {
  const [form, setForm] = useState({ title: school ? `Reminder for ${school.name}` : '', body: '', audience: 'admins' });
  const send = usePlatformMutation(
    () => api.post(`/platform/schools/${school.id}/reminders`, form),
    { success: (res) => `Reminder sent to ${res?.data?.recipientCount ?? 0} recipient(s)`, onSuccess: onClose, invalidate: false },
  );
  return (
    <Modal
      open={Boolean(school)}
      title={`Send reminder to ${school?.name || ''}`}
      onClose={onClose}
      footer={(
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={() => send.mutate()} loading={send.isPending} disabled={!form.title.trim() || !form.body.trim()}>Send</Button>
        </>
      )}
    >
      <div className="space-y-3">
        <Field label="Recipients">
          <select className={inputCls} value={form.audience} onChange={(e) => setForm({ ...form, audience: e.target.value })}>
            <option value="admins">School admins</option>
            <option value="staff">Admins & teachers</option>
            <option value="all">Admins, teachers & parents</option>
          </select>
        </Field>
        <Field label="Title" required><input className={inputCls} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} /></Field>
        <Field label="Message" required><textarea className={inputCls} rows={3} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}

export function AllSchoolsPage() {
  const { can } = usePlatformAccess();
  const navigate = useNavigate();
  const { filters, setFilter, setFilters, reset, isDirty } = useFilters('platform.schools.v2', {
    status: '', planId: '', board: '', nearLimit: '',
  });
  const { params: groupScope } = useGlobalGroupFilter(); // F2
  const params = { ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v)), ...groupScope };
  const table = useServerTable({ key: [PLATFORM, 'schools-table'], url: '/platform/schools', params });
  const plans = usePlatformQuery('plans', '/platform/plans');
  const dashboard = usePlatformQuery('dashboard', '/platform/dashboard', { range: '30d' });
  const [action, setAction] = useState(null); // { kind: 'suspend'|'reactivate', school }
  const [remind, setRemind] = useState(null);
  // ---- C4 BEGIN ----
  const [selected, setSelected] = useState(() => new Set());
  // ---- C4 END ----

  const runAction = usePlatformMutation(
    ({ kind, school, reason, mfaCode }) => privileged(`/platform/schools/${school.id}/${kind}`)({ reason, mfaCode }),
    { success: (_d, v) => `${v.school.name} ${v.kind === 'suspend' ? 'suspended — all sessions signed out' : 'reactivated'}`, onError: () => true },
  );

  const planOptions = (Array.isArray(plans.data) ? plans.data : []).map((p) => ({ value: p.id, label: p.name }));
  const counts = dashboard.data?.schools || {};

  const columns = [
    selectionColumn(table.rows || [], selected, setSelected), // C4
    { key: 'name', header: 'School', sortable: true, render: (row) => <SchoolCell name={row.name} code={row.code} /> },
    { key: 'board', header: 'Board', sortable: true },
    { key: 'city', header: 'Location', render: (row) => [row.city, row.state].filter(Boolean).join(', ') || '—' },
    {
      key: 'plan',
      header: 'Plan',
      exportValue: (row) => row.plan?.name || '',
      render: (row) => (row.plan ? <Badge tone="blue">{row.plan.name}</Badge> : <span className="text-xs text-ink-muted">No plan</span>),
    },
    {
      key: 'subscription',
      header: 'Subscription',
      exportValue: (row) => row.subscription?.endDate || '',
      render: (row) => (row.subscription ? (
        <div className="text-xs">
          <StatusPill status={row.subscription.status} map={STATUS_MAP} label={statusLabel(row.subscription.status)} />
          <p className="mt-0.5 text-ink-muted">until {formatDate(row.subscription.endDate)}</p>
        </div>
      ) : '—'),
    },
    {
      key: 'usage',
      header: 'Students / Staff',
      exportValue: (row) => `${row.usage?.student?.used ?? 0}/${row.usage?.student?.limit ?? '∞'} · ${row.usage?.staff?.used ?? 0}/${row.usage?.staff?.limit ?? '∞'}`,
      render: (row) => (
        <div className="w-40 space-y-1.5">
          <UtilizationBar used={row.usage?.student?.used} limit={row.usage?.student?.limit} level={row.usage?.student?.level} compact />
          <UtilizationBar used={row.usage?.staff?.used} limit={row.usage?.staff?.limit} level={row.usage?.staff?.level} compact />
        </div>
      ),
    },
    { key: 'adminEmail', header: 'Admin' },
    { key: 'status', header: 'Status', render: (row) => <StatusPill status={row.status} map={STATUS_MAP} label={statusLabel(row.status)} /> },
    { key: 'createdAt', header: 'Created', sortable: true, render: (row) => formatDate(row.createdAt) },
  ];

  const isDenied = (status) => ['suspended', 'blocked', 'expired'].includes(status);

  return (
    <div>
      <ConsoleHeader
        theme="indigo"
        icon={Building2}
        title="All Schools"
        subtitle="Every school tenant on the platform"
        crumbs={[{ label: 'Home', to: '/app' }, { label: 'All Schools' }]}
        loading={dashboard.isLoading}
        stats={[
          { label: 'Schools', value: counts.total ?? '—' },
          { label: 'Active', value: counts.active ?? '—' },
          { label: 'Trial', value: counts.trial ?? '—' },
          { label: 'Suspended', value: counts.suspended ?? '—' },
          { label: 'Expired', value: counts.expired ?? '—' },
        ]}
        actions={(
          <>
            {/* C4: server-side CSV of every school matching the filters (not just this page) */}
            {can('schools.view') && <ExportCsvButton params={{ ...params, ...(table.state?.search ? { q: table.state.search } : {}) }} className={consoleBtn.ghost} />}
            {can('schools.manage') && <Link to="/app/create-school" className={consoleBtn.solid}><Plus size={16} /> Add school</Link>}
          </>
        )}
      />
      <GroupFilterBar /> {/* F2 */}
      <FilterBar onReset={reset} resetDisabled={!isDirty}>
        <FilterSelect label="Status" value={filters.status} onChange={(v) => setFilter('status', v)} options={TENANT_STATUSES} />
        <FilterSelect label="Plan" value={filters.planId} onChange={(v) => setFilter('planId', v)} options={planOptions} />
        <FilterSelect label="Board" value={filters.board} onChange={(v) => setFilter('board', v)} options={BOARDS.map((b) => ({ value: b, label: b }))} />
        <FilterSelect label="Capacity" value={filters.nearLimit} onChange={(v) => setFilter('nearLimit', v)} options={NEAR_LIMIT} />
      </FilterBar>
      {/* ---- C4 BEGIN ---- */}
      <SavedViews filters={filters} onApply={(saved) => setFilters({ status: '', planId: '', board: '', nearLimit: '', ...saved })} />
      <BulkActionsBar selected={selected} onClear={() => setSelected(new Set())} plans={Array.isArray(plans.data) ? plans.data : []} can={can} />
      {/* ---- C4 END ---- */}

      <DataTable
        {...table.tableProps}
        columns={columns}
        searchPlaceholder="Search name, code, city, admin email…"
        exportable
        exportFilename="schools.csv"
        label="schools"
        emptyTitle="No schools found"
        emptyDescription="Adjust the filters or add a school."
        emptyAction={<Link to="/app/create-school"><Button size="sm"><Plus size={14} /> Add school</Button></Link>}
        onRowClick={(row) => navigate(`/app/schools/${row.id}`)}
        rowActions={(row) => [
          { label: 'Open', onClick: () => navigate(`/app/schools/${row.id}`) },
          ...(can('schools.suspend') ? [
          isDenied(row.status)
            ? { label: 'Reactivate', onClick: () => setAction({ kind: 'reactivate', school: row }) }
            : { label: 'Suspend', onClick: () => setAction({ kind: 'suspend', school: row }) },
          ] : []),
          { label: 'Send reminder', onClick: () => setRemind(row) },
        ]}
      />

      <PrivilegedActionDialog
        open={Boolean(action)}
        title={action?.kind === 'suspend' ? `Suspend ${action?.school.name}?` : `Reactivate ${action?.school.name}?`}
        message={action?.kind === 'suspend'
          ? 'Every user of this school is signed out immediately on web and mobile, and new sign-ins are blocked until you reactivate it.'
          : 'Users can sign in again. Sessions from before the suspension stay invalid.'}
        confirmLabel={action?.kind === 'suspend' ? 'Suspend school' : 'Reactivate'}
        tone={action?.kind === 'suspend' ? 'danger' : 'primary'}
        typeToConfirm={action?.kind === 'suspend' ? action?.school.code : undefined}
        onClose={() => setAction(null)}
        onConfirm={({ reason, mfaCode }) => runAction.mutateAsync({ ...action, reason, mfaCode })}
      />
      {remind && <ReminderModal school={remind} onClose={() => setRemind(null)} />}
    </div>
  );
}
