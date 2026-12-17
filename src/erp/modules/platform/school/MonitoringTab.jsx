import { useState } from 'react';
import {
  Activity, CalendarCheck, FileText, IndianRupee, LogIn, Users,
} from 'lucide-react';
import {
  Badge, Card, EmptyState, ErrorState, KpiTile, Spinner,
} from '../../../components/ui';
import {
  formatDate, formatWhen, money, rangeParams, usePlatformQuery,
} from '../lib';
import { DateRangeFilter, UtilizationBar } from '../components';

/** Per-school monitoring (§9): aggregates only — never individual student or staff records. */
export function MonitoringTab({ schoolId }) {
  const [period, setPeriod] = useState({ range: '30d' });
  const query = usePlatformQuery(['school-monitoring', schoolId], `/platform/schools/${schoolId}/monitoring`, rangeParams(period));
  const d = query.data;

  return (
    <div className="space-y-4">
      <DateRangeFilter value={period} onChange={setPeriod} />
      {query.isLoading ? <Spinner /> : query.error ? <ErrorState error={query.error} onRetry={() => query.refetch()} /> : (
        <>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            <KpiTile label="Active users (24h)" value={d.activeUsers?.last24h ?? 0} icon={Users} />
            <KpiTile label="Active users (7d)" value={d.activeUsers?.last7d ?? 0} icon={Users} />
            <KpiTile label="Attendance days" value={d.attendance?.daysMarked ?? 0} icon={CalendarCheck} />
            <KpiTile label="Fees collected" value={money(d.fees?.collected)} icon={IndianRupee} tone="text-[#067647]" />
            <KpiTile label="Fees pending" value={money(d.fees?.pending)} icon={IndianRupee} tone="text-[#B54708]" />
            <KpiTile label="Exams" value={d.exams?.count ?? 0} icon={FileText} />
          </div>
          <div className="grid gap-4 lg:grid-cols-3">
            <Card title="Subscription & capacity">
              <p className="mb-3 text-sm">
                <Badge tone="blue">{d.subscription?.plan || 'No plan'}</Badge>
                {d.subscription?.version ? ` v${d.subscription.version}` : ''} · expires {formatDate(d.subscription?.endDate)}
              </p>
              <div className="space-y-3">
                <UtilizationBar label="Students" used={d.usage?.student?.used} limit={d.usage?.student?.limit} level={d.usage?.student?.level} />
                <UtilizationBar label="Staff" used={d.usage?.staff?.used} limit={d.usage?.staff?.limit} level={d.usage?.staff?.level} />
                {d.storage && <UtilizationBar label="Storage (MB)" used={d.storage.usedMb} limit={d.storage.limitGb ? d.storage.limitGb * 1024 : null} />}
              </div>
            </Card>
            <Card title="Activity">
              <ul className="space-y-2 text-sm">
                <li className="flex items-center gap-2"><LogIn size={14} className="text-ink-muted" /> Last login: {d.lastLogin?.at ? `${formatWhen(d.lastLogin.at)}${d.lastLogin.userName ? ` (${d.lastLogin.userName})` : ''}` : '—'}</li>
                <li className="flex items-center gap-2"><CalendarCheck size={14} className="text-ink-muted" /> Attendance last marked: {formatDate(d.attendance?.lastMarkedOn)}</li>
                <li className="flex items-center gap-2"><FileText size={14} className="text-ink-muted" /> Last exam: {formatDate(d.exams?.lastAt)}</li>
                <li className="flex items-center gap-2"><Activity size={14} className="text-ink-muted" /> API: {d.api ? `${d.api.requests} requests · ${d.api.errors} errors` : 'not tracked'}</li>
              </ul>
            </Card>
            <Card title="Communication">
              {(d.communication?.byChannel || []).length === 0 ? <p className="text-sm text-ink-muted">No messages in this period.</p> : (
                <table className="w-full text-sm">
                  <thead><tr className="text-left text-xs text-ink-muted"><th>Channel</th><th>Sent</th><th>Failed</th><th>Blocked</th></tr></thead>
                  <tbody>{d.communication.byChannel.map((c) => <tr key={c.channel}><td className="py-1 capitalize">{c.channel}</td><td>{c.sent}</td><td>{c.failed}</td><td>{c.blocked}</td></tr>)}</tbody>
                </table>
              )}
            </Card>
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card title="Modules">
              <p className="mb-1 text-xs text-ink-muted">Enabled</p>
              <div className="mb-3 flex flex-wrap gap-1">{(d.modules?.enabled || []).map((m) => { const k = typeof m === 'string' ? m : m.key; return <Badge key={k} tone="green">{typeof m === 'string' ? m : m.name || m.key}</Badge>; })}</div>
              <p className="mb-1 text-xs text-ink-muted">Disabled</p>
              <div className="flex flex-wrap gap-1">{(d.modules?.disabled || []).map((m) => { const k = typeof m === 'string' ? m : m.key; return <Badge key={k} tone="gray">{typeof m === 'string' ? m : m.name || m.key}</Badge>; })}</div>
            </Card>
            <Card title="Errors">
              {(d.errors || []).length === 0 ? <EmptyState title="No errors recorded" className="py-4" /> : (
                <ul className="divide-y divide-line text-sm">{d.errors.map((e, i) => <li key={e.id || i} className="py-2"><p>{e.message || e.summary}</p><p className="text-xs text-ink-muted">{formatWhen(e.at || e.createdAt)}</p></li>)}</ul>
              )}
            </Card>
          </div>
          <Card title="Recent administrative actions">
            {(d.adminActions || []).length === 0 ? <EmptyState title="No admin actions in this period" className="py-4" /> : (
              <ul className="divide-y divide-line text-sm">
                {d.adminActions.map((a) => <li key={a.id} className="flex justify-between gap-2 py-2"><span>{a.summary || a.action}</span><span className="text-xs text-ink-muted">{formatWhen(a.createdAt)}</span></li>)}
              </ul>
            )}
          </Card>
        </>
      )}
    </div>
  );
}
