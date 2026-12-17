import { Activity, Database, Gauge, HardDrive, RefreshCw, Server, Smartphone } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { api } from '../../api';
import {
  Badge, Card, EmptyState, ErrorState, KpiTile, Spinner,
} from '../../components/ui';
import { ConsoleHeader, consoleBtn } from './ui';
import { PLATFORM, formatWhen } from './lib';

/** System health (§9): GET /platform/health (B2), refreshed every 30 s. */

const tone = (status) => (['up', 'ok', 'healthy', 'running'].includes(String(status).toLowerCase()) ? 'green' : ['degraded', 'slow', 'idle', 'stale'].includes(String(status).toLowerCase()) ? 'amber' : 'red');

export function SystemHealthPage() {
  const query = useQuery({
    queryKey: [PLATFORM, 'health'],
    queryFn: async () => (await api.get('/platform/health')).data.data,
    refetchInterval: 30_000,
  });
  const h = query.data;
  return (
    <div>
      <ConsoleHeader
        theme="cyan"
        icon={Activity}
        title="System Health"
        subtitle="Backend, database, Redis, workers, notification queue and API latency"
        crumbs={[{ label: 'Home', to: '/app' }, { label: 'System health' }]}
        actions={<button type="button" className={consoleBtn.ghost} onClick={() => query.refetch()} disabled={query.isFetching}><RefreshCw size={16} className={query.isFetching ? 'animate-spin' : ''} /> Refresh</button>}
      />
      {query.isLoading ? <Spinner /> : query.error ? <ErrorState error={query.error} onRetry={() => query.refetch()} /> : (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            <KpiTile label="Backend" value={<Badge tone={tone(h.backend)}>{h.backend}</Badge>} icon={Server} />
            <KpiTile label="Database" value={<span className="flex items-center gap-2"><Badge tone={tone(h.database?.status)}>{h.database?.status}</Badge><span className="text-sm text-ink-muted">{h.database?.latencyMs != null ? `${h.database.latencyMs} ms` : ''}</span></span>} icon={Database} />
            <KpiTile label="Redis" value={<Badge tone={tone(h.redis?.status)}>{h.redis?.status || 'unknown'}</Badge>} icon={HardDrive} />
            <KpiTile label="API p50 / p95" value={h.api ? `${h.api.p50Ms ?? '—'} / ${h.api.p95Ms ?? '—'} ms` : '—'} icon={Gauge} />
            <KpiTile label="API error rate" value={h.api?.errorRate != null ? `${(Number(h.api.errorRate) * 100).toFixed(2)}%` : '—'} icon={Activity} tone={Number(h.api?.errorRate) > 0.02 ? 'text-[#B42318]' : 'text-[#067647]'} />
            <KpiTile label="Mobile API (24h)" value={Number(h.mobileApi?.requests24h || 0).toLocaleString('en-IN')} icon={Smartphone} />
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card title="Background workers">
              {(h.workers || []).length === 0 ? <EmptyState title="No worker heartbeats" className="py-4" /> : (
                <ul className="divide-y divide-line text-sm">
                  {h.workers.map((w) => <li key={w.name} className="flex items-center justify-between py-2"><span>{w.name}</span><span className="flex items-center gap-2 text-xs text-ink-muted">{formatWhen(w.lastRunAt)} <Badge tone={tone(w.status)}>{w.status}</Badge></span></li>)}
                </ul>
              )}
            </Card>
            <Card title="Notification queue">
              <dl className="grid grid-cols-3 gap-3 text-sm">
                <div><dt className="text-xs text-ink-muted">Pending</dt><dd className="text-xl font-bold">{h.notificationQueue?.pending ?? 0}</dd></div>
                <div><dt className="text-xs text-ink-muted">Failed</dt><dd className="text-xl font-bold text-danger-700">{h.notificationQueue?.failed ?? 0}</dd></div>
                <div><dt className="text-xs text-ink-muted">Oldest pending</dt><dd className="text-sm">{formatWhen(h.notificationQueue?.oldestAt)}</dd></div>
              </dl>
            </Card>
          </div>
          <p className="text-xs text-ink-faint">Last checked {formatWhen(new Date(query.dataUpdatedAt).toISOString())}. Refreshes every 30 seconds.</p>
        </div>
      )}
    </div>
  );
}
