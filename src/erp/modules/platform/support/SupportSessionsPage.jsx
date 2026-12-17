import { useState } from 'react';
import { UserCheck } from 'lucide-react';
import { api } from '../../../api';
import { Badge, DataTable, StatusPill, useServerTable } from '../../../components/ui';
import { ConsoleHeader } from '../ui';
import { PLATFORM, formatWhen, usePlatformAccess } from '../lib';
import { PrivilegedActionDialog, inputCls, usePlatformMutation } from '../components';

/*
 * Support sessions (C1): every "sign in as School Admin" with actor, reason, mode, expiry and the
 * number of requests made. Active sessions can be ended. GET /platform/impersonations.
 */

const SESSION_TONE = { active: 'green', ended: 'gray', expired: 'amber' };

export function SupportSessionsTable({ schoolId }) {
  const { can } = usePlatformAccess();
  const [active, setActive] = useState('');
  const [ending, setEnding] = useState(null);
  const params = Object.fromEntries(Object.entries({ schoolId, active }).filter(([, v]) => v));
  const table = useServerTable({ key: [PLATFORM, 'impersonations'], url: '/platform/impersonations', params });
  const end = usePlatformMutation(({ reason }) => api.post(`/platform/impersonations/${ending.id}/end`, { reason }), { success: 'Support session ended' });
  return (
    <>
      <DataTable
        {...table.tableProps}
        searchable={false}
        toolbar={(
          <select className={`${inputCls} w-auto py-1.5`} value={active} onChange={(e) => setActive(e.target.value)} aria-label="Filter">
            <option value="">All sessions</option><option value="true">Active now</option>
          </select>
        )}
        columns={[
          { key: 'started', header: 'Started', render: (r) => formatWhen(r.startedAt) },
          { key: 'actor', header: 'Support admin', render: (r) => r.actor?.name },
          { key: 'target', header: 'Signed in as', render: (r) => <span>{r.target?.name}<span className="block text-xs text-ink-muted">{r.target?.email}</span></span> },
          { key: 'mode', header: 'Mode', render: (r) => <Badge tone={r.mode === 'write' ? 'red' : 'blue'}>{r.mode === 'write' ? 'Write' : 'Read-only'}</Badge> },
          { key: 'reason', header: 'Reason', render: (r) => <span className="line-clamp-2 max-w-xs">{r.reason}</span> },
          { key: 'requests', header: 'Requests', render: (r) => r.requestCount },
          { key: 'status', header: 'Status', render: (r) => <StatusPill status={r.status} map={SESSION_TONE} label={r.status === 'active' ? `Active until ${formatWhen(r.expiresAt)}` : r.status} /> },
        ]}
        rowActions={can('support.impersonate') ? (r) => (r.active ? [{ label: 'End session', onClick: () => setEnding(r) }] : []) : undefined}
        label="support sessions"
        emptyTitle="No support sessions"
      />
      <PrivilegedActionDialog
        open={Boolean(ending)}
        title="End this support session?"
        message="The support admin's tab is signed out on its next request."
        confirmLabel="End session"
        requireReason={false}
        onClose={() => setEnding(null)}
        onConfirm={({ reason }) => end.mutateAsync({ reason })}
      />
    </>
  );
}

export function SupportSessionsPage() {
  return (
    <div>
      <ConsoleHeader
        theme="slate"
        icon={UserCheck}
        title="Support Sessions"
        subtitle="Audited sign-ins as a School Admin (read-only unless write access is granted)"
        crumbs={[{ label: 'Home', to: '/app' }, { label: 'Support Sessions' }]}
      />
      <SupportSessionsTable />
    </div>
  );
}
