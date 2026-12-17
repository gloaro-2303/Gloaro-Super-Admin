import { useState } from 'react';
import { Card, DataTable, useServerTable } from '../../../components/ui';
import { PLATFORM, formatWhen } from '../lib';
import { AuditDiff } from '../AuditLogsPage';
import { inputCls } from '../components';

/** Activity log for one school (platform and school-level audit rows). */
export function ActivityTab({ schoolId }) {
  const [range, setRange] = useState({ from: '', to: '' });
  const table = useServerTable({
    key: [PLATFORM, 'school-activity', schoolId],
    url: `/platform/schools/${schoolId}/activity`,
    params: Object.fromEntries(Object.entries(range).filter(([, v]) => v)),
  });
  return (
    <Card title="Activity history">
      <DataTable
        {...table.tableProps}
        searchable={false}
        toolbar={(
          <div className="flex flex-wrap gap-2">
            <input type="date" className={`${inputCls} w-auto py-1.5`} value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} aria-label="From date" />
            <input type="date" className={`${inputCls} w-auto py-1.5`} value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} aria-label="To date" />
          </div>
        )}
        columns={[
          { key: 'createdAt', header: 'When', render: (r) => formatWhen(r.createdAt) },
          { key: 'actor', header: 'Actor', render: (r) => r.actorName || r.actor?.email || r.actorRole || '—' },
          { key: 'action', header: 'Action' },
          { key: 'summary', header: 'Details', render: (r) => <div><p>{r.summary}</p>{r.reason && <p className="text-xs text-ink-muted">Reason: {r.reason}</p>}<AuditDiff row={r} /></div> },
        ]}
        label="events"
        emptyTitle="No activity recorded"
      />
    </Card>
  );
}
