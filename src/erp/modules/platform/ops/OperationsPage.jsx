import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  Activity, AlertTriangle, Database, Download, Flag, Gauge, HardDrive, Plus, RefreshCw, Server, Smartphone, Trash2, Users, Wrench,
} from 'lucide-react';
import { api } from '../../../api';
import {
  Badge, Card, EmptyState, ErrorState, KpiTile, Modal, Pagination, Spinner, Tabs,
} from '../../../components/ui';
import { ConsoleHeader, consoleBtn } from '../ui';
import { DateRangeFilter, Field, inputCls, usePlatformMutation } from '../components';
import {
  formatWhen, listOf, rangeParams, usePlatformAccess, usePlatformQuery,
} from '../lib';
import {
  LevelBadge, StatusBadge, bytes, canAny, fromLocalInput, num, openExportLink, toLocalInput,
} from './opsShared';

/*
 * Operations console (C3): usage & activity, error log, maintenance, feature flags, jobs & queue,
 * performance, data exports & retention. Every number comes from /platform/ops/* (real rollups).
 */

export const OPS_TABS = [
  { key: 'usage', label: 'Usage & Activity' },
  { key: 'errors', label: 'Errors' },
  { key: 'maintenance', label: 'Maintenance' },
  { key: 'flags', label: 'Feature flags' },
  { key: 'jobs', label: 'Jobs & Queue' },
  { key: 'performance', label: 'Performance' },
  { key: 'exports', label: 'Exports & Retention' },
];

export function OperationsPage() {
  const [search, setSearch] = useSearchParams();
  const tab = OPS_TABS.some((t) => t.key === search.get('tab')) ? search.get('tab') : 'usage';
  return (
    <div>
      <ConsoleHeader
        theme="cyan"
        icon={Wrench}
        title="Operations"
        subtitle="Tracking, monitoring, maintenance windows, feature flags, background jobs and data exports"
        crumbs={[{ label: 'Home', to: '/app' }, { label: 'Operations' }]}
      />
      <Tabs tabs={OPS_TABS} value={tab} onChange={(key) => setSearch({ tab: key }, { replace: true })} className="mb-4">
        {(active) => (
          <>
            {active === 'usage' && <UsageTab />}
            {active === 'errors' && <ErrorsTab />}
            {active === 'maintenance' && <MaintenanceTab />}
            {active === 'flags' && <FlagsTab />}
            {active === 'jobs' && <JobsTab />}
            {active === 'performance' && <PerformanceTab />}
            {active === 'exports' && <ExportsTab />}
          </>
        )}
      </Tabs>
    </div>
  );
}

function Loading({ query, children }) {
  if (query.isLoading) return <Spinner />;
  if (query.error) return <ErrorState error={query.error} onRetry={() => query.refetch()} />;
  return children(query.data);
}

/* ------------------------------------------------------------------ usage */

function UsageTab() {
  const [range, setRange] = useState({ range: '30d' });
  const params = rangeParams(range);
  const usage = usePlatformQuery(['ops', 'usage'], '/platform/ops/usage', params);
  const activity = usePlatformQuery(['ops', 'activity'], '/platform/ops/activity', params);
  const { can } = usePlatformAccess();
  const recompute = usePlatformMutation(() => api.post('/platform/ops/storage/recompute-all'), { success: (d) => `Storage recomputed for ${d?.data?.computed ?? 0} school(s)` });
  const [q, setQ] = useState('');
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <DateRangeFilter value={range} onChange={setRange} />
        {canAny(can, 'ops.manage', 'system') && (
          <button type="button" className="inline-flex items-center gap-2 rounded-btn border border-line bg-white px-3 py-2 text-sm font-semibold" disabled={recompute.isPending} onClick={() => recompute.mutate()}>
            <HardDrive size={16} /> {recompute.isPending ? 'Scanning…' : 'Recompute storage'}
          </button>
        )}
      </div>
      <Loading query={usage}>
        {(u) => (
          <>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-7">
              <KpiTile label="API requests" value={num(u.totals.requests)} icon={Activity} />
              <KpiTile label="Web / Mobile" value={`${num(u.totals.web)} / ${num(u.totals.mobile)}`} icon={Smartphone} />
              <KpiTile label="5xx errors" value={num(u.totals.errors)} icon={AlertTriangle} tone={u.totals.errors ? 'text-[#B42318]' : 'text-[#067647]'} />
              <KpiTile label="DAU (today)" value={num(activity.data?.dau ?? u.totals.dau)} icon={Users} />
              <KpiTile label="MAU (30 days)" value={num(activity.data?.mau ?? u.totals.mau)} icon={Users} />
              <KpiTile label="Storage used" value={bytes(u.totals.storageBytes)} icon={HardDrive} />
              <KpiTile label="Near storage limit" value={num(u.totals.nearStorageLimit)} icon={Database} tone={u.totals.nearStorageLimit ? 'text-[#B54708]' : 'text-primary'} />
            </div>
            {activity.data && (
              <div className="grid gap-4 lg:grid-cols-2">
                <Card title="Active users by role (30 days)">
                  {activity.data.byRole.length === 0 ? <EmptyState title="No activity recorded yet" className="py-4" /> : (
                    <ul className="divide-y divide-line text-sm">
                      {activity.data.byRole.map((r) => <li key={r.role} className="flex justify-between py-2"><span className="capitalize">{r.role}</span><span className="text-ink-muted">{num(r.users)} users · last {formatWhen(r.lastSeenAt)}</span></li>)}
                    </ul>
                  )}
                </Card>
                <Card title="Web vs mobile users" subtitle={activity.data.stickiness != null ? `Stickiness (DAU/MAU): ${activity.data.stickiness}%` : undefined}>
                  {activity.data.channels.length === 0 ? <EmptyState title="No activity recorded yet" className="py-4" /> : (
                    <ul className="divide-y divide-line text-sm">
                      {activity.data.channels.map((c) => <li key={c.channel} className="flex justify-between py-2"><span className="capitalize">{c.channel}</span><span>{num(c.users)} users</span></li>)}
                    </ul>
                  )}
                </Card>
              </div>
            )}
            <Card title="Per-school usage" actions={<input className={inputCls} placeholder="Search school…" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search school" />}>
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead className="text-left text-xs uppercase text-ink-muted">
                    <tr><th className="py-2 pr-3">School</th><th className="pr-3">Requests</th><th className="pr-3">Web / Mobile</th><th className="pr-3">Errors</th><th className="pr-3">Avg ms</th><th className="pr-3">DAU / MAU</th><th className="pr-3">Storage</th><th className="pr-3">Last active</th></tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {u.schools.filter((s) => !q || `${s.name} ${s.code}`.toLowerCase().includes(q.toLowerCase())).map((s) => (
                      <tr key={s.id}>
                        <td className="py-2 pr-3"><Link className="font-medium text-primary hover:underline" to={`/app/schools/${s.id}?tab=operations`}>{s.name}</Link><div className="text-xs text-ink-muted">{s.code} · {s.plan || 'No plan'}</div></td>
                        <td className="pr-3">{num(s.api.requests)}</td>
                        <td className="pr-3">{num(s.api.web)} / {num(s.api.mobile)}</td>
                        <td className="pr-3">{num(s.api.errors)}</td>
                        <td className="pr-3">{s.api.avgMs ?? '—'}</td>
                        <td className="pr-3">{s.dau} / {s.mau}</td>
                        <td className="pr-3"><span className="mr-2">{bytes(s.storage.usedBytes)}{s.storage.limitGb ? ` / ${s.storage.limitGb} GB` : ''}</span><LevelBadge level={s.storage.level} /></td>
                        <td className="pr-3 text-xs text-ink-muted">{formatWhen(s.lastActiveAt)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                {u.schools.length === 0 && <EmptyState title="No schools yet" className="py-4" />}
              </div>
            </Card>
          </>
        )}
      </Loading>
    </div>
  );
}

/* ------------------------------------------------------------------ errors */

function ErrorsTab() {
  const [page, setPage] = useState(1);
  const [range, setRange] = useState({ range: '7d' });
  const params = { ...rangeParams(range), page, limit: 25 };
  const summary = usePlatformQuery(['ops', 'errors-summary'], '/platform/ops/errors/summary', rangeParams(range));
  const list = usePlatformQuery(['ops', 'errors'], '/platform/ops/errors', params);
  return (
    <div className="space-y-4">
      <DateRangeFilter value={range} onChange={(v) => { setRange(v); setPage(1); }} />
      <Loading query={summary}>
        {(s) => (
          <div className="grid gap-4 lg:grid-cols-2">
            <Card title={`Errors by school (${num(s.total)} total)`}>
              {s.bySchool.length === 0 ? <EmptyState title="No server errors in this period" className="py-4" /> : (
                <ul className="divide-y divide-line text-sm">{s.bySchool.map((x) => <li key={x.schoolId || 'platform'} className="flex justify-between py-2"><span>{x.name || 'Unknown school'}</span><Badge tone="red">{x.count}</Badge></li>)}</ul>
              )}
            </Card>
            <Card title="Top failing routes">
              {s.byRoute.length === 0 ? <EmptyState title="No failing routes" className="py-4" /> : (
                <ul className="divide-y divide-line text-sm">{s.byRoute.map((x) => <li key={`${x.route}${x.status}`} className="flex justify-between gap-2 py-2"><code className="truncate text-xs">{x.route}</code><span className="whitespace-nowrap text-ink-muted">{x.status} · {x.count}</span></li>)}</ul>
              )}
            </Card>
          </div>
        )}
      </Loading>
      <Card title="Error log" subtitle="Sanitised: no request bodies, emails, phone numbers or tokens are stored.">
        <Loading query={list}>
          {(d) => (d.rows.length === 0 ? <EmptyState title="No errors recorded" className="py-4" /> : (
            <>
              <div className="overflow-x-auto">
                <table className="min-w-full text-sm">
                  <thead className="text-left text-xs uppercase text-ink-muted"><tr><th className="py-2 pr-3">When</th><th className="pr-3">School</th><th className="pr-3">Route</th><th className="pr-3">Status</th><th className="pr-3">Message</th><th className="pr-3">Request ID</th></tr></thead>
                  <tbody className="divide-y divide-line">
                    {d.rows.map((e) => (
                      <tr key={e.id}>
                        <td className="whitespace-nowrap py-2 pr-3 text-xs">{formatWhen(e.createdAt)}</td>
                        <td className="pr-3">{e.school?.name || e.school || '—'}<div className="text-xs text-ink-muted">{e.userRole || ''} {e.channel ? `· ${e.channel}` : ''}</div></td>
                        <td className="pr-3"><code className="text-xs">{e.method} {e.route}</code></td>
                        <td className="pr-3"><Badge tone="red">{e.status}</Badge> <span className="text-xs text-ink-muted">{e.code}</span></td>
                        <td className="max-w-xs truncate pr-3 text-xs" title={e.message}>{e.message}</td>
                        <td className="pr-3"><code className="text-xs">{e.requestId}</code></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <Pagination page={d.page} pageSize={d.limit} total={d.total} onPageChange={setPage} />
            </>
          ))}
        </Loading>
      </Card>
    </div>
  );
}

/* ------------------------------------------------------------------ maintenance */

export function MaintenanceForm({ initial, onSave, busy, scopeLabel }) {
  const [form, setForm] = useState(() => ({
    active: Boolean(initial?.active), message: initial?.message || '', startsAt: toLocalInput(initial?.startsAt), endsAt: toLocalInput(initial?.endsAt),
  }));
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        onSave({ active: form.active, message: form.message || null, startsAt: fromLocalInput(form.startsAt), endsAt: fromLocalInput(form.endsAt) });
      }}
    >
      <label className="flex items-center gap-2 text-sm font-medium">
        <input type="checkbox" checked={form.active} onChange={set('active')} /> Maintenance mode on for {scopeLabel}
      </label>
      <Field label="Message shown to users" hint="Users see this on a banner; API calls get 503 MAINTENANCE with this message.">
        <textarea className={inputCls} rows={2} maxLength={500} value={form.message} onChange={set('message')} />
      </Field>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Starts (optional)" hint="Leave empty to start now. A future time shows an advance notice."><input type="datetime-local" className={inputCls} value={form.startsAt} onChange={set('startsAt')} /></Field>
        <Field label="Ends / ETA (optional)" hint="Access returns automatically after this time."><input type="datetime-local" className={inputCls} value={form.endsAt} onChange={set('endsAt')} /></Field>
      </div>
      <div className="flex gap-2">
        <button type="submit" className="rounded-btn bg-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-60" disabled={busy}>Save</button>
        <button type="button" className="rounded-btn border border-line px-4 py-2 text-sm font-semibold" disabled={busy} onClick={() => onSave({ clear: true })}>Clear</button>
      </div>
    </form>
  );
}

function windowText(w) {
  if (!w || (!w.active && !w.startsAt)) return 'Off';
  if (w.isActive) return `Active${w.endsAt ? ` until ${formatWhen(w.endsAt)}` : ''}`;
  if (w.startsAt) return `Scheduled ${formatWhen(w.startsAt)}`;
  return 'Off';
}

function MaintenanceTab() {
  const query = usePlatformQuery(['ops', 'maintenance'], '/platform/ops/maintenance');
  const { can } = usePlatformAccess();
  const manage = canAny(can, 'ops.manage', 'system');
  const save = usePlatformMutation((body) => api.put('/platform/ops/maintenance/global', body), { success: 'Maintenance updated' });
  const clearSchool = usePlatformMutation((id) => api.put(`/platform/ops/maintenance/schools/${id}`, { clear: true }), { success: 'School maintenance cleared' });
  return (
    <Loading query={query}>
      {(m) => (
        <div className="grid gap-4 lg:grid-cols-2">
          <Card title="Global maintenance" subtitle={windowText(m.global)} actions={m.global?.isActive ? <Badge tone="red">LIVE</Badge> : null}>
            {manage ? <MaintenanceForm key={m.global?.updatedAt || 'g'} initial={m.global} scopeLabel="every school" busy={save.isPending} onSave={(body) => save.mutate(body)} /> : <p className="text-sm">{m.global?.message || 'No maintenance scheduled.'}</p>}
            <p className="mt-3 text-xs text-ink-muted">Super Admin console stays available during maintenance.</p>
          </Card>
          <Card title="Per-school maintenance" subtitle="Set from a school's Operations tab">
            {m.schools.length === 0 ? <EmptyState title="No school-level maintenance windows" className="py-4" /> : (
              <ul className="divide-y divide-line text-sm">
                {m.schools.map((s) => (
                  <li key={s.schoolId} className="flex items-center justify-between gap-2 py-2">
                    <span><Link className="font-medium text-primary hover:underline" to={`/app/schools/${s.schoolId}?tab=operations`}>{s.school?.name || s.schoolId}</Link><span className="block text-xs text-ink-muted">{windowText(s)}{s.message ? ` · ${s.message}` : ''}</span></span>
                    {manage && <button type="button" className="text-xs font-semibold text-danger" onClick={() => clearSchool.mutate(s.schoolId)}>Clear</button>}
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}
    </Loading>
  );
}

/* ------------------------------------------------------------------ feature flags */

const listText = (arr) => (arr || []).join(', ');
const textList = (s) => String(s || '').split(/[\s,]+/).map((x) => x.trim()).filter(Boolean);

function FlagDialog({ flag, onClose }) {
  const editing = Boolean(flag?.id);
  const [form, setForm] = useState(() => ({
    key: flag?.key || '', name: flag?.name || '', description: flag?.description || '', enabled: Boolean(flag?.enabled),
    rolloutPercent: flag?.rolloutPercent ?? 100, planCodes: listText(flag?.planCodes), schoolIdsOn: listText(flag?.schoolIdsOn), schoolIdsOff: listText(flag?.schoolIdsOff),
  }));
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  const save = usePlatformMutation(
    (body) => (editing ? api.patch(`/platform/flags/${flag.id}`, body) : api.post('/platform/flags', body)),
    { success: editing ? 'Feature flag updated' : 'Feature flag created', onSuccess: onClose },
  );
  return (
    <Modal open onClose={onClose} title={editing ? `Edit flag ${flag.key}` : 'New feature flag'}>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          save.mutate({
            ...(editing ? {} : { key: form.key.trim() }), name: form.name || undefined, description: form.description || null, enabled: form.enabled,
            rolloutPercent: Number(form.rolloutPercent), planCodes: textList(form.planCodes), schoolIdsOn: textList(form.schoolIdsOn), schoolIdsOff: textList(form.schoolIdsOff),
          });
        }}
      >
        {!editing && <Field label="Key" required hint="lowercase, e.g. new-fee-ui"><input className={inputCls} value={form.key} onChange={set('key')} required /></Field>}
        <Field label="Name"><input className={inputCls} value={form.name} onChange={set('name')} /></Field>
        <Field label="Description"><textarea className={inputCls} rows={2} value={form.description} onChange={set('description')} /></Field>
        <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={form.enabled} onChange={set('enabled')} /> Enabled (master switch)</label>
        <Field label={`Rollout: ${form.rolloutPercent}% of schools`} hint="Stable per school: the same school stays in or out as you raise the percentage.">
          <input type="range" min={0} max={100} value={form.rolloutPercent} onChange={set('rolloutPercent')} className="w-full" />
        </Field>
        <Field label="Only these plan codes (optional)" hint="Comma-separated, e.g. GOLD, DIAMOND"><input className={inputCls} value={form.planCodes} onChange={set('planCodes')} /></Field>
        <Field label="Always on for school IDs" hint="Overrides the master switch and rollout"><input className={inputCls} value={form.schoolIdsOn} onChange={set('schoolIdsOn')} /></Field>
        <Field label="Always off for school IDs" hint="Wins over everything"><input className={inputCls} value={form.schoolIdsOff} onChange={set('schoolIdsOff')} /></Field>
        <div className="flex justify-end gap-2">
          <button type="button" className="rounded-btn border border-line px-4 py-2 text-sm" onClick={onClose}>Cancel</button>
          <button type="submit" className="rounded-btn bg-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-60" disabled={save.isPending}>Save</button>
        </div>
      </form>
    </Modal>
  );
}

function FlagsTab() {
  const query = usePlatformQuery(['flags'], '/platform/flags');
  const { can } = usePlatformAccess();
  const manage = canAny(can, 'ops.manage', 'system');
  const [editing, setEditing] = useState(null);
  const remove = usePlatformMutation((id) => api.delete(`/platform/flags/${id}`), { success: 'Feature flag deleted' });
  const toggle = usePlatformMutation(({ id, enabled }) => api.patch(`/platform/flags/${id}`, { enabled }), { success: 'Feature flag updated' });
  return (
    <Card title="Feature flags" subtitle="Order: school off-list → school on-list → master switch → plan filter → rollout %" actions={manage && <button type="button" className="inline-flex items-center gap-1 rounded-btn bg-primary px-3 py-2 text-sm font-semibold text-white" onClick={() => setEditing({})}><Plus size={16} /> New flag</button>}>
      <Loading query={query}>
        {(data) => {
          const flags = listOf(data);
          if (!flags.length) return <EmptyState icon={Flag} title="No feature flags yet" description="Create a flag to roll a feature out gradually, per plan or per school." />;
          return (
            <ul className="divide-y divide-line">
              {flags.map((f) => (
                <li key={f.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2"><code className="text-sm font-semibold">{f.key}</code><Badge tone={f.enabled ? 'green' : 'gray'}>{f.enabled ? 'on' : 'off'}</Badge><span className="text-xs text-ink-muted">{f.rolloutPercent}% rollout</span></div>
                    <p className="text-xs text-ink-muted">{f.name}{f.description ? ` — ${f.description}` : ''}</p>
                    <p className="text-xs text-ink-faint">{f.planCodes?.length ? `Plans: ${f.planCodes.join(', ')} · ` : ''}{f.schoolIdsOn?.length ? `${f.schoolIdsOn.length} forced on · ` : ''}{f.schoolIdsOff?.length ? `${f.schoolIdsOff.length} forced off` : ''}</p>
                  </div>
                  {manage && (
                    <div className="flex items-center gap-2">
                      <button type="button" className="rounded-btn border border-line px-3 py-1.5 text-xs font-semibold" onClick={() => toggle.mutate({ id: f.id, enabled: !f.enabled })}>{f.enabled ? 'Turn off' : 'Turn on'}</button>
                      <button type="button" className="rounded-btn border border-line px-3 py-1.5 text-xs font-semibold" onClick={() => setEditing(f)}>Edit</button>
                      <button type="button" aria-label={`Delete ${f.key}`} className="rounded-btn border border-line p-1.5 text-danger" onClick={() => { if (window.confirm(`Delete flag ${f.key}?`)) remove.mutate(f.id); }}><Trash2 size={14} /></button>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          );
        }}
      </Loading>
      {editing && <FlagDialog flag={editing} onClose={() => setEditing(null)} />}
    </Card>
  );
}

/* ------------------------------------------------------------------ jobs */

function JobsTab() {
  const query = usePlatformQuery(['ops', 'jobs'], '/platform/ops/jobs');
  const { can } = usePlatformAccess();
  const retry = usePlatformMutation((body) => api.post('/platform/ops/queue/retry-failed', body), { success: (d) => d?.message || 'Failed deliveries queued for retry' });
  return (
    <Loading query={query}>
      {(j) => (
        <div className="space-y-4">
          <Card title="Background workers" actions={<button type="button" className="inline-flex items-center gap-1 text-sm" onClick={() => query.refetch()}><RefreshCw size={14} /> Refresh</button>}>
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead className="text-left text-xs uppercase text-ink-muted"><tr><th className="py-2 pr-3">Worker</th><th className="pr-3">Status</th><th className="pr-3">Last run</th><th className="pr-3">Next run</th><th className="pr-3">Duration</th><th className="pr-3">Last error</th></tr></thead>
                <tbody className="divide-y divide-line">
                  {j.workers.map((w) => (
                    <tr key={w.name}>
                      <td className="py-2 pr-3"><span className="font-medium">{w.label}</span><div className="text-xs text-ink-muted">{w.name} · every {Math.round(w.intervalMs / 1000)} s</div></td>
                      <td className="pr-3"><StatusBadge status={w.status} /></td>
                      <td className="pr-3 text-xs">{formatWhen(w.lastRunAt)}</td>
                      <td className="pr-3 text-xs">{formatWhen(w.nextRunAt)}</td>
                      <td className="pr-3 text-xs">{w.durationMs != null ? `${w.durationMs} ms` : '—'}</td>
                      <td className="max-w-xs truncate pr-3 text-xs text-danger-700" title={w.error || ''}>{w.error || ''}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
          <div className="grid gap-4 lg:grid-cols-2">
            <Card
              title="Notification queue"
              subtitle={`Failed in last 24 h: ${j.queue.failed24h} · oldest pending ${formatWhen(j.queue.oldestPendingAt)}`}
              actions={canAny(can, 'ops.manage', 'system') && <button type="button" className="rounded-btn bg-primary px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60" disabled={retry.isPending} onClick={() => retry.mutate({ sinceHours: 72 })}>Retry failed (72 h)</button>}
            >
              <p className="mb-2 text-xs text-ink-muted">Outbox: {Object.entries(j.queue.outbox).map(([k, v]) => `${k} ${v}`).join(' · ') || 'empty'}</p>
              {j.queue.deliveries.length === 0 ? <EmptyState title="No deliveries yet" className="py-4" /> : (
                <table className="min-w-full text-sm"><thead className="text-left text-xs uppercase text-ink-muted"><tr><th className="py-1">Channel</th><th>Status</th><th className="text-right">Count</th></tr></thead>
                  <tbody className="divide-y divide-line">{j.queue.deliveries.map((d) => <tr key={`${d.channel}${d.status}`}><td className="py-1">{d.channel}</td><td><StatusBadge status={d.status} /></td><td className="text-right">{num(d.count)}</td></tr>)}</tbody>
                </table>
              )}
            </Card>
            <Card title="Data export jobs">
              {Object.keys(j.exports).length === 0 ? <EmptyState title="No exports requested" className="py-4" /> : (
                <ul className="divide-y divide-line text-sm">{Object.entries(j.exports).map(([k, v]) => <li key={k} className="flex justify-between py-2"><StatusBadge status={k} /><span>{v}</span></li>)}</ul>
              )}
            </Card>
          </div>
          <p className="text-xs text-ink-faint">Checked {formatWhen(j.checkedAt)}</p>
        </div>
      )}
    </Loading>
  );
}

/* ------------------------------------------------------------------ performance */

function Sparkline({ points, field, label }) {
  const values = points.map((p) => p[field]).filter((v) => v != null);
  if (values.length < 2) return <p className="text-xs text-ink-muted">Not enough samples for {label} yet.</p>;
  const max = Math.max(...values, 1);
  const w = 600;
  const h = 80;
  const step = w / (points.length - 1);
  const d = points.map((p, i) => `${i ? 'L' : 'M'}${(i * step).toFixed(1)},${p[field] == null ? h : (h - (p[field] / max) * (h - 4)).toFixed(1)}`).join(' ');
  return (
    <figure>
      <svg viewBox={`0 0 ${w} ${h}`} className="h-20 w-full" role="img" aria-label={`${label} latency, max ${max} ms`}>
        <path d={d} fill="none" stroke="currentColor" strokeWidth="2" className="text-primary" />
      </svg>
      <figcaption className="text-xs text-ink-muted">{label}: peak {Math.round(max)} ms</figcaption>
    </figure>
  );
}

function PerformanceTab() {
  const [hours, setHours] = useState(24);
  const query = usePlatformQuery(['ops', 'performance'], '/platform/ops/performance', { hours });
  return (
    <div className="space-y-4">
      <label className="text-xs"><span className="mb-1 block font-medium text-ink-muted">Window</span>
        <select className={inputCls} value={hours} onChange={(e) => setHours(Number(e.target.value))}>
          {[1, 6, 24, 72, 168].map((h) => <option key={h} value={h}>Last {h < 24 ? `${h} h` : `${h / 24} day(s)`}</option>)}
        </select>
      </label>
      <Loading query={query}>
        {(p) => (
          <>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <KpiTile label="Requests" value={num(p.requests)} icon={Activity} />
              <KpiTile label="Error rate" value={`${p.errorRate}%`} icon={AlertTriangle} tone={p.errorRate > 2 ? 'text-[#B42318]' : 'text-[#067647]'} />
              <KpiTile label="DB avg latency" value={p.infra.dbAvgMs != null ? `${p.infra.dbAvgMs} ms` : '—'} icon={Database} />
              <KpiTile label="Redis avg latency" value={p.infra.redisAvgMs != null ? `${p.infra.redisAvgMs} ms` : `down ${p.infra.redisDownSamples}×`} icon={Server} />
            </div>
            <Card title="Database and Redis latency">
              <div className="grid gap-4 md:grid-cols-2">
                <Sparkline points={p.infra.series} field="dbMs" label="Database" />
                <Sparkline points={p.infra.series} field="redisMs" label="Redis" />
              </div>
            </Card>
            <Card title="Slowest endpoints (p95)">
              {p.slowEndpoints.length === 0 ? <EmptyState icon={Gauge} title="No route samples yet" description="Samples are written every minute by the ops worker." className="py-4" /> : (
                <div className="overflow-x-auto">
                  <table className="min-w-full text-sm">
                    <thead className="text-left text-xs uppercase text-ink-muted"><tr><th className="py-2 pr-3">Route</th><th className="pr-3 text-right">Requests</th><th className="pr-3 text-right">Errors</th><th className="pr-3 text-right">p50</th><th className="pr-3 text-right">p95</th><th className="text-right">Max</th></tr></thead>
                    <tbody className="divide-y divide-line">
                      {p.slowEndpoints.map((r) => (
                        <tr key={r.route}><td className="py-2 pr-3"><code className="text-xs">{r.route}</code></td><td className="pr-3 text-right">{num(r.count)}</td><td className="pr-3 text-right">{num(r.errors)}</td><td className="pr-3 text-right">{r.p50Ms ?? '—'} ms</td><td className="pr-3 text-right font-semibold">{r.p95Ms ?? '—'} ms</td><td className="text-right">{r.maxMs ?? '—'} ms</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          </>
        )}
      </Loading>
    </div>
  );
}

/* ------------------------------------------------------------------ exports + retention */

function ExportsTab() {
  const list = usePlatformQuery(['exports'], '/platform/exports');
  const retention = usePlatformQuery(['settings', 'retention'], '/platform/settings/retention');
  const { can } = usePlatformAccess();
  const [busy, setBusy] = useState(null);
  return (
    <div className="space-y-4">
      <Card title="School data exports" subtitle="Request an export from a school's Operations tab. Links are signed and expire in 15 minutes." actions={<button type="button" className="inline-flex items-center gap-1 text-sm" onClick={() => list.refetch()}><RefreshCw size={14} /> Refresh</button>}>
        <Loading query={list}>
          {(data) => {
            const rows = listOf(data);
            if (!rows.length) return <EmptyState icon={Download} title="No exports yet" className="py-4" />;
            return (
              <ul className="divide-y divide-line text-sm">
                {rows.map((e) => (
                  <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span><span className="font-medium">{e.school || e.schoolId}</span> <StatusBadge status={e.status} /><span className="block text-xs text-ink-muted">Requested {formatWhen(e.createdAt)} by {e.requestedByRole || '—'}{e.sizeBytes ? ` · ${bytes(e.sizeBytes)}` : ''}{e.expiresAt ? ` · expires ${formatWhen(e.expiresAt)}` : ''}{e.error ? ` · ${e.error}` : ''}</span></span>
                    {e.status === 'ready' && canAny(can, 'exports.manage', 'schools.manage') && (
                      <button type="button" className="inline-flex items-center gap-1 rounded-btn border border-line px-3 py-1.5 text-xs font-semibold" disabled={busy === e.id} onClick={async () => { setBusy(e.id); try { await openExportLink(`/platform/exports/${e.id}/link`); } finally { setBusy(null); } }}>
                        <Download size={14} /> Download
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            );
          }}
        </Loading>
      </Card>
      <Card title="Retention" subtitle={<span>Edit in <Link className="text-primary hover:underline" to="/app/platform-settings?tab=retention">Platform Settings → Retention</Link></span>}>
        <Loading query={retention}>
          {(r) => (
            <dl className="grid grid-cols-2 gap-3 text-sm md:grid-cols-5">
              <div><dt className="text-xs text-ink-muted">Purge deleted schools after</dt><dd className="font-semibold">{r.purgeDeletedSchoolsAfterDays} days</dd></div>
              <div><dt className="text-xs text-ink-muted">Export files kept</dt><dd className="font-semibold">{r.exportRetentionDays} days</dd></div>
              <div><dt className="text-xs text-ink-muted">Error log</dt><dd className="font-semibold">{r.errorLogRetentionDays} days</dd></div>
              <div><dt className="text-xs text-ink-muted">Metrics</dt><dd className="font-semibold">{r.metricsRetentionDays} days</dd></div>
              <div><dt className="text-xs text-ink-muted">Activity</dt><dd className="font-semibold">{r.activityRetentionDays} days</dd></div>
            </dl>
          )}
        </Loading>
      </Card>
    </div>
  );
}
