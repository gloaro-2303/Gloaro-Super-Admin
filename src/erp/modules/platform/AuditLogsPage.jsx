import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ScrollText } from 'lucide-react';
import { api } from '../../api';
import {
  Badge, DataTable, FilterBar, FilterInput, FilterSelect, useFilters, useServerTable,
} from '../../components/ui';
import { ConsoleHeader } from './ui';
import { formatWhen } from './lib';
import { GroupFilterBar, useGlobalGroupFilter } from './data-hub/GroupFilterBar'; // FINAL4 global group filter
import { SchoolPicker } from './SchoolPicker';

/** Super Admin's own log vs the per-school logs (scope sent to GET /platform/audit-logs). */
const SCOPES = [
  { value: 'platform', label: 'Super Admin log' },
  { value: 'school', label: 'School logs' },
  { value: '', label: 'All activity' },
];

const ROLE_OPTIONS = [
  { value: 'super-admin', label: 'Super Admin' },
  { value: 'admin', label: 'Admin' },
  { value: 'teacher', label: 'Teacher' },
  { value: 'parent', label: 'Parent' },
];

const RESULT_OPTIONS = [
  { value: 'success', label: 'Success' },
  { value: 'failed', label: 'Failed' },
];

const ENTITY_OPTIONS = ['School', 'Plan', 'Subscription', 'Invoice', 'Payment', 'Module', 'SchoolLimit', 'CommunicationSetting', 'Announcement', 'PlatformUser', 'PlatformRole', 'User']
  .map((value) => ({ value, label: value }));

const show = (v) => (v === null || v === undefined ? '∅' : typeof v === 'object' ? JSON.stringify(v) : String(v));

/** Changed keys between previousValue and newValue (§11), as { key, before, after }. */
export function auditChanges(row) {
  const prev = row?.previousValue && typeof row.previousValue === 'object' ? row.previousValue : {};
  const next = row?.newValue && typeof row.newValue === 'object' ? row.newValue : {};
  const keys = [...new Set([...Object.keys(prev), ...Object.keys(next)])];
  return keys.filter((k) => show(prev[k]) !== show(next[k])).map((k) => ({ key: k, before: show(prev[k]), after: show(next[k]) }));
}

/** Expandable before → after list for one audit row. */
export function AuditDiff({ row }) {
  const [open, setOpen] = useState(false);
  const changes = auditChanges(row);
  if (!changes.length) return null;
  return (
    <div className="mt-1">
      <button type="button" className="text-xs font-medium text-primary hover:underline" onClick={(e) => { e.stopPropagation(); setOpen((v) => !v); }} aria-expanded={open}>
        {open ? 'Hide' : 'Show'} {changes.length} change(s)
      </button>
      {open && (
        <ul className="mt-1 space-y-0.5 rounded-lg bg-surface-subtle p-2 font-mono text-[11px]">
          {changes.map((c) => (
            <li key={c.key} className="break-all"><strong>{c.key}</strong>: <span className="text-danger-700">{c.before}</span> → <span className="text-success-700">{c.after}</span></li>
          ))}
        </ul>
      )}
    </div>
  );
}

export function AuditLogsPage() {
  const { filters, setFilter, reset, isDirty } = useFilters('platform.audit-logs', {
    scope: 'platform', schoolId: '', role: '', module: '', activity: '', status: '', action: '', entityType: '', from: '', to: '',
  });
  const selectScope = (scope) => {
    setFilter('scope', scope);
    if (scope === 'platform') setFilter('schoolId', '');
  };
  const { params: groupScope } = useGlobalGroupFilter(); // FINAL4
  const params = { ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v)), ...groupScope };
  const table = useServerTable({ key: 'platform-audit-logs', url: '/platform/audit-logs', params, pageSize: 20 });
  const modules = useQuery({
    queryKey: ['platform', 'audit-modules'],
    queryFn: async () => (await api.get('/platform/audit-logs/modules')).data.data,
  });
  const moduleOptions = (modules.data || []).map((value) => ({ value, label: value }));

  const columns = [
    { key: 'logId', header: 'Log ID', sortable: false },
    { key: 'activity', header: 'Activity', sortable: true, render: (row) => <span className="font-medium text-ink">{row.activity || row.action}</span> },
    {
      key: 'user',
      header: 'User',
      render: (row) => (
        <div>
          <p className="font-medium text-ink">{row.user}</p>
          {row.userEmail && <p className="text-xs text-ink-muted">{row.userEmail}</p>}
        </div>
      ),
    },
    { key: 'role', header: 'Role', render: (row) => <Badge tone="primary">{row.role || row.actorRole}</Badge> },
    { key: 'school', header: 'School' },
    { key: 'module', header: 'Module', render: (row) => <Badge>{row.module}</Badge> },
    {
      key: 'details',
      header: 'Details',
      exportValue: (row) => [row.summary, row.reason && `Reason: ${row.reason}`, row.ip].filter(Boolean).join(' | '),
      render: (row) => (
        <div className="max-w-xs text-xs">
          {row.summary && <p className="text-ink-body">{row.summary}</p>}
          {row.reason && <p className="text-ink-muted">Reason: {row.reason}</p>}
          {(row.entityType || row.ip) && (
            <p className="text-ink-faint">
              {[row.entityType && `${row.entityType}${row.entityId ? ` #${String(row.entityId).slice(0, 8)}` : ''}`, row.ip].filter(Boolean).join(' · ')}
            </p>
          )}
          <AuditDiff row={row} />
        </div>
      ),
    },
    {
      key: 'createdAt',
      header: 'Date & Time',
      sortable: true,
      exportValue: (row) => formatWhen(row.createdAt),
      render: (row) => <span className="whitespace-nowrap text-sm">{formatWhen(row.createdAt)}</span>,
    },
    {
      key: 'result',
      header: 'Result',
      render: (row) => <Badge tone={row.result === 'Failed' ? 'red' : 'green'}>{row.result || 'Success'}</Badge>,
    },
  ];

  return (
    <div>
      <ConsoleHeader
        theme="rose"
        icon={ScrollText}
        title="Audit Logs"
        subtitle="Immutable platform activity log"
        crumbs={[{ label: 'Home', to: '/app' }, { label: 'Audit Logs' }]}
        loading={table.isLoading}
        stats={[
          { label: 'Entries matching filters', value: Number(table.total || 0).toLocaleString('en-IN') },
          { label: 'Shown on this page', value: table.rows.length },
        ]}
      />
      <div className="mb-3 flex flex-wrap items-center gap-2" role="tablist" aria-label="Audit log">
        {SCOPES.map((s) => (
          <button
            key={s.value || 'all'}
            type="button"
            role="tab"
            aria-selected={filters.scope === s.value}
            onClick={() => selectScope(s.value)}
            className={`rounded-full border px-3.5 py-1.5 text-sm font-semibold transition ${filters.scope === s.value ? 'border-primary bg-primary text-white' : 'border-line bg-white text-ink-body hover:border-primary-200'}`}
          >
            {s.label}
          </button>
        ))}
        {filters.scope !== 'platform' && (
          <SchoolPicker className="min-w-[260px] flex-1 sm:max-w-sm" value={filters.schoolId} onChange={(id) => setFilter('schoolId', id || '')} placeholder="All schools â€” search to pick one" aria-label="School" />
        )}
      </div>
      <GroupFilterBar /> {/* FINAL4 */}
      <FilterBar onReset={reset} resetDisabled={!isDirty}>
        <FilterSelect label="Role" value={filters.role} onChange={(v) => setFilter('role', v)} options={ROLE_OPTIONS} />
        <FilterSelect label="Module" value={filters.module} onChange={(v) => setFilter('module', v)} options={moduleOptions} />
        <FilterInput label="Activity" value={filters.activity} onChange={(v) => setFilter('activity', v)} placeholder="login, create…" />
        <FilterInput label="Action" value={filters.action} onChange={(v) => setFilter('action', v)} placeholder="school.status.suspended" />
        <FilterSelect label="Entity" value={filters.entityType} onChange={(v) => setFilter('entityType', v)} options={ENTITY_OPTIONS} />
        <FilterSelect label="Result" value={filters.status} onChange={(v) => setFilter('status', v)} options={RESULT_OPTIONS} />
        <FilterInput label="From" type="date" value={filters.from} onChange={(v) => setFilter('from', v)} />
        <FilterInput label="To" type="date" value={filters.to} onChange={(v) => setFilter('to', v)} />
      </FilterBar>
      <DataTable
        columns={columns}
        {...table.tableProps}
        searchPlaceholder="Search summary, action, module, role…"
        label="audit logs"
        exportable
        exportFilename="platform-audit-logs.csv"
        emptyTitle="No audit entries"
      />
      <p className="mt-2 text-xs text-ink-faint">Entries are append-only and cannot be edited or deleted by any administrator.</p>
    </div>
  );
}
