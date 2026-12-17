import { useState } from 'react';
import { Download, HardDrive, RefreshCw, Trash2 } from 'lucide-react';
import { api } from '../../../api';
import {
  Badge, Card, EmptyState, ErrorState, KpiTile, Spinner,
} from '../../../components/ui';
import {
  DateRangeFilter, Field, PrivilegedActionDialog, UtilizationBar, inputCls, privileged, usePlatformMutation,
} from '../components';
import {
  formatWhen, listOf, rangeParams, usePlatformAccess, usePlatformQuery,
} from '../lib';
import { MaintenanceForm } from './OperationsPage';
import {
  LevelBadge, StatusBadge, bytes, canAny, num, openExportLink,
} from './opsShared';

/*
 * School detail → Operations (C3): storage & API usage, active users, maintenance window,
 * white-label (app name, colours, domain), SMS sender ID / DLT templates, data export and purge.
 */

function Loaded({ query, children }) {
  if (query.isLoading) return <Spinner />;
  if (query.error) return <ErrorState error={query.error} onRetry={() => query.refetch()} />;
  return children(query.data);
}

// ---- E1 BEGIN: shared old uploads ("shared with N schools") ----
const SHARED_POLICY_LABEL = { equal: 'split equally', 'first-owner': 'charged to the oldest school', 'count-full': 'counted in full for each school' };
export function SharedLegacyNote({ schoolId }) {
  const [open, setOpen] = useState(false);
  const query = usePlatformQuery(['ops', 'legacy-shared', schoolId], `/platform/ops/schools/${schoolId}/storage/legacy-shared`);
  const d = query.data;
  if (!d || !d.files) return null;
  return (
    <div className="mt-2 rounded-lg border border-line p-2 text-xs">
      <button type="button" className="font-medium text-primary hover:underline" onClick={() => setOpen(!open)} aria-expanded={open}>
        {num(d.files)} old upload{d.files === 1 ? '' : 's'} shared with other schools · {bytes(d.chargedBytes)} charged of {bytes(d.fullBytes)} ({SHARED_POLICY_LABEL[d.policy] || d.policy})
      </button>
      {open && (
        <ul className="mt-2 divide-y divide-line">
          {d.items.map((i) => (
            <li key={i.path} className="flex flex-wrap justify-between gap-2 py-1">
              <span className="break-all font-mono">{i.path}</span>
              <span className="text-ink-muted">{bytes(i.charged)} of {bytes(i.bytes)} · shared with {i.sharedWith} school{i.sharedWith === 1 ? '' : 's'}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
// ---- E1 END ----

function UsageCard({ schoolId }) {
  const [range, setRange] = useState({ range: '30d' });
  const query = usePlatformQuery(['ops', 'school-usage', schoolId], `/platform/ops/schools/${schoolId}/usage`, rangeParams(range));
  const { can } = usePlatformAccess();
  const recompute = usePlatformMutation(() => api.post(`/platform/ops/schools/${schoolId}/storage/recompute`), { success: 'Storage usage recomputed' });
  return (
    <Card
      title="Usage & activity"
      actions={canAny(can, 'ops.manage', 'system') && <button type="button" className="inline-flex items-center gap-1 rounded-btn border border-line px-3 py-1.5 text-xs font-semibold" disabled={recompute.isPending} onClick={() => recompute.mutate()}><RefreshCw size={14} className={recompute.isPending ? 'animate-spin' : ''} /> Rescan storage</button>}
    >
      <DateRangeFilter value={range} onChange={setRange} className="mb-3" />
      <Loaded query={query}>
        {(u) => (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
              <KpiTile label="API requests" value={num(u.api.requests)} />
              <KpiTile label="Web / Mobile" value={`${num(u.api.web)} / ${num(u.api.mobile)}`} />
              <KpiTile label="Server errors" value={num(u.errors.count)} tone={u.errors.count ? 'text-[#B42318]' : 'text-[#067647]'} />
              <KpiTile label="DAU / MAU" value={`${u.activity.dau} / ${u.activity.mau}`} />
              <KpiTile label="Avg response" value={u.api.avgMs != null ? `${u.api.avgMs} ms` : '—'} />
            </div>
            <div>
              <div className="mb-1 flex items-center justify-between text-sm"><span className="inline-flex items-center gap-1 font-medium"><HardDrive size={14} /> Storage</span><span className="flex items-center gap-2 text-xs text-ink-muted">{bytes(u.storage.usedBytes)}{u.storage.limitGb ? ` of ${u.storage.limitGb} GB` : ' (no plan limit)'} · {u.storage.mode} limit <LevelBadge level={u.storage.level} /></span></div>
              {u.storage.limitGb ? <UtilizationBar label="Storage" used={Math.round(u.storage.usedBytes / 1024 ** 2)} limit={u.storage.limitGb * 1024} compact /> : null}
              <p className="mt-1 text-xs text-ink-muted">{num(u.storage.files)} files · {num(u.storage.dbRows)} database rows · scanned {formatWhen(u.storage.computedAt)}</p>
              {Object.keys(u.storage.byCategory || {}).length > 0 && (
                <p className="mt-1 text-xs text-ink-muted">{Object.entries(u.storage.byCategory).map(([k, v]) => `${k}: ${bytes(v?.bytes ?? v)}`).join(' · ')}</p>
              )}
              {/* E1: old uploads this school shares with others */}
              {u.storage.byCategory?.['legacy-uploads']?.sharedFiles > 0 && <SharedLegacyNote schoolId={schoolId} />}
            </div>
            <div className="grid gap-4 lg:grid-cols-2">
              <div>
                <h3 className="mb-1 text-sm font-semibold">Requests by module</h3>
                {u.api.byModule.length === 0 ? <p className="text-xs text-ink-muted">No requests in this period.</p> : (
                  <ul className="divide-y divide-line text-sm">{u.api.byModule.slice(0, 10).map((m) => <li key={m.key} className="flex justify-between py-1"><span>{m.key}</span><span>{num(m.count)}</span></li>)}</ul>
                )}
              </div>
              <div>
                <h3 className="mb-1 text-sm font-semibold">Active users by role</h3>
                {u.activity.byRole.length === 0 ? <p className="text-xs text-ink-muted">No sign-ins recorded.</p> : (
                  <ul className="divide-y divide-line text-sm">{u.activity.byRole.map((r) => <li key={r.role} className="flex justify-between py-1"><span className="capitalize">{r.role}</span><span className="text-xs text-ink-muted">{r.users} users · last {formatWhen(r.lastSeenAt)}</span></li>)}</ul>
                )}
                {u.activity.channels.length > 0 && <p className="mt-2 text-xs text-ink-muted">{u.activity.channels.map((c) => `${c.channel}: ${c.users} users`).join(' · ')}</p>}
              </div>
            </div>
            {u.api.topEndpoints.length > 0 && (
              <details className="text-sm"><summary className="cursor-pointer font-semibold">Top endpoints</summary>
                <ul className="mt-1 divide-y divide-line">{u.api.topEndpoints.map((e) => <li key={e.key} className="flex justify-between gap-2 py-1"><code className="truncate text-xs">{e.key}</code><span>{num(e.count)}</span></li>)}</ul>
              </details>
            )}
          </div>
        )}
      </Loaded>
    </Card>
  );
}

function MaintenanceCard({ schoolId }) {
  const query = usePlatformQuery(['ops', 'maintenance'], '/platform/ops/maintenance');
  const { can } = usePlatformAccess();
  const save = usePlatformMutation((body) => api.put(`/platform/ops/maintenance/schools/${schoolId}`, body), { success: 'School maintenance updated' });
  return (
    <Card title="Maintenance window" subtitle="Users of this school get a banner and 503 MAINTENANCE while it is active; Super Admin keeps access.">
      <Loaded query={query}>
        {(m) => {
          const w = m.schools.find((s) => s.schoolId === schoolId) || null;
          if (!canAny(can, 'ops.manage', 'system')) return <p className="text-sm">{w?.isActive ? `Active: ${w.message || ''}` : 'No maintenance window.'}</p>;
          return (
            <>
              {m.global?.isActive && <p className="mb-2 rounded-lg bg-warning-50 p-2 text-xs text-warning-700">Global maintenance is active and applies to this school too.</p>}
              {w?.isActive && <Badge tone="red" className="mb-2">LIVE</Badge>}
              <MaintenanceForm key={w?.updatedAt || 'none'} initial={w} scopeLabel="this school" busy={save.isPending} onSave={(body) => save.mutate(body)} />
            </>
          );
        }}
      </Loaded>
    </Card>
  );
}

function WhiteLabelCard({ schoolId }) {
  const query = usePlatformQuery(['school-branding', schoolId], `/platform/schools/${schoolId}/branding`);
  const { can } = usePlatformAccess();
  const readOnly = !canAny(can, 'schools.manage', 'settings.manage');
  return (
    <Card title="White-label" subtitle="App name, brand colours and a custom domain or subdomain for this school">
      <Loaded query={query}>{(b) => <WhiteLabelForm key={b.updatedAt || 'wl'} schoolId={schoolId} initial={b} readOnly={readOnly} />}</Loaded>
    </Card>
  );
}

function WhiteLabelForm({ schoolId, initial, readOnly }) {
  const [form, setForm] = useState(() => ({
    appName: initial.appName || '', primaryColor: initial.primaryColor || '', secondaryColor: initial.secondaryColor || '', customDomain: initial.customDomain || '', subdomain: initial.subdomain || '', domainVerified: Boolean(initial.domainVerified),
  }));
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
  const save = usePlatformMutation((body) => api.put(`/platform/schools/${schoolId}/branding`, body), { success: 'White-label settings saved' });
  const colour = (k, label) => (
    <Field label={label} hint="Hex, e.g. #1e40af">
      <span className="flex gap-2">
        <input type="color" aria-label={`${label} picker`} className="h-10 w-12 rounded border border-line" value={form[k] || '#1e40af'} disabled={readOnly} onChange={set(k)} />
        <input className={inputCls} value={form[k]} disabled={readOnly} onChange={set(k)} placeholder="#1e40af" />
      </span>
    </Field>
  );
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate({
          appName: form.appName || null, primaryColor: form.primaryColor || null, secondaryColor: form.secondaryColor || null,
          customDomain: form.customDomain || null, subdomain: form.subdomain || null, domainVerified: form.domainVerified,
        });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="App name" className="sm:col-span-2"><input className={inputCls} value={form.appName} disabled={readOnly} onChange={set('appName')} maxLength={80} /></Field>
        {colour('primaryColor', 'Primary colour')}
        {colour('secondaryColor', 'Secondary colour')}
        <Field label="Custom domain" hint="e.g. erp.myschool.edu.in (point a CNAME at the platform host)"><input className={inputCls} value={form.customDomain} disabled={readOnly} onChange={set('customDomain')} /></Field>
        <Field label="Subdomain" hint="e.g. greenvalley → greenvalley.<platform domain>"><input className={inputCls} value={form.subdomain} disabled={readOnly} onChange={set('subdomain')} /></Field>
      </div>
      <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.domainVerified} disabled={readOnly || !form.customDomain} onChange={set('domainVerified')} /> DNS for the custom domain is verified</label>
      {!readOnly && <button type="submit" className="rounded-btn bg-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-60" disabled={save.isPending}>Save</button>}
    </form>
  );
}

function MessagingCard({ schoolId }) {
  const query = usePlatformQuery(['school-messaging', schoolId], `/platform/schools/${schoolId}/messaging`);
  const { can } = usePlatformAccess();
  const readOnly = !canAny(can, 'communication.manage', 'providers.manage', 'system');
  return (
    <Card title="SMS sender & DLT" subtitle="Per-school sender ID and DLT registration used by the platform SMS provider">
      <Loaded query={query}>{(m) => <MessagingForm key={m.updatedAt || 'm'} schoolId={schoolId} initial={m} readOnly={readOnly} />}</Loaded>
    </Card>
  );
}

const templatesToText = (t) => Object.entries(t || {}).map(([k, v]) => `${k}=${v}`).join('\n');
const textToTemplates = (s) => Object.fromEntries(String(s || '').split(/\n+/).map((line) => line.split('=').map((x) => x.trim())).filter(([k, v]) => k && v));

function MessagingForm({ schoolId, initial, readOnly }) {
  const [form, setForm] = useState(() => ({
    smsSenderId: initial.smsSenderId || '', dltEntityId: initial.dltEntityId || '', whatsappSenderNumber: initial.whatsappSenderNumber || '', templates: templatesToText(initial.dltTemplates),
  }));
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const save = usePlatformMutation((body) => api.put(`/platform/schools/${schoolId}/messaging`, body), { success: 'Messaging settings saved' });
  return (
    <form
      className="space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate({ smsSenderId: form.smsSenderId || null, dltEntityId: form.dltEntityId || null, whatsappSenderNumber: form.whatsappSenderNumber || null, dltTemplates: textToTemplates(form.templates) });
      }}
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="SMS sender ID" hint="6 characters, e.g. GVSCHL"><input className={inputCls} value={form.smsSenderId} disabled={readOnly} onChange={set('smsSenderId')} maxLength={20} /></Field>
        <Field label="DLT principal entity ID" hint="10-25 digits"><input className={inputCls} value={form.dltEntityId} disabled={readOnly} onChange={set('dltEntityId')} maxLength={30} /></Field>
        <Field label="WhatsApp sender number"><input className={inputCls} value={form.whatsappSenderNumber} disabled={readOnly} onChange={set('whatsappSenderNumber')} maxLength={20} /></Field>
      </div>
      <Field label="DLT templates" hint="One per line: purpose=templateId (e.g. attendance=1207161234567890123, default=…)">
        <textarea className={`${inputCls} font-mono`} rows={3} value={form.templates} disabled={readOnly} onChange={set('templates')} />
      </Field>
      {!readOnly && <button type="submit" className="rounded-btn bg-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-60" disabled={save.isPending}>Save</button>}
    </form>
  );
}

function ExportCard({ school }) {
  const schoolId = school.id;
  const query = usePlatformQuery(['exports', schoolId], '/platform/exports', { schoolId });
  const { can } = usePlatformAccess();
  const [busy, setBusy] = useState(null);
  const [purging, setPurging] = useState(false);
  const [result, setResult] = useState(null);
  const request = usePlatformMutation(() => api.post(`/platform/schools/${schoolId}/exports`, {}), { success: 'Export started. It appears here when ready.' });
  const purge = usePlatformMutation(({ reason, mfaCode, typed }) => privileged(`/platform/schools/${schoolId}/purge`, { confirmCode: typed || school.code })({ reason, mfaCode }), {
    success: 'School data purged', onSuccess: (d) => setResult(d?.data), onError: () => true,
  });
  const canExport = canAny(can, 'exports.manage', 'schools.manage');
  return (
    <Card
      title="Data export & purge"
      subtitle="A ZIP of every record of this school (JSON + CSV), without passwords or secrets. Download links last 15 minutes."
      actions={canExport && <button type="button" className="inline-flex items-center gap-1 rounded-btn bg-primary px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-60" disabled={request.isPending} onClick={() => request.mutate()}><Download size={14} /> Export all data</button>}
    >
      <Loaded query={query}>
        {(data) => {
          const rows = listOf(data);
          if (!rows.length) return <EmptyState title="No exports for this school" className="py-4" />;
          return (
            <ul className="divide-y divide-line text-sm">
              {rows.map((e) => (
                <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                  <span><StatusBadge status={e.status} /> <span className="text-xs text-ink-muted">{formatWhen(e.createdAt)} · {e.requestedByRole}{e.sizeBytes ? ` · ${bytes(e.sizeBytes)}` : ''}{e.error ? ` · ${e.error}` : ''}</span></span>
                  {e.status === 'ready' && canExport && <button type="button" className="text-xs font-semibold text-primary" disabled={busy === e.id} onClick={async () => { setBusy(e.id); try { await openExportLink(`/platform/exports/${e.id}/link`); } finally { setBusy(null); } }}>Download</button>}
                </li>
              ))}
            </ul>
          );
        }}
      </Loaded>
      {can('schools.delete') && school.deletedAt && (
        <div className="mt-4 rounded-lg border border-danger/30 bg-danger-50 p-3 text-sm">
          <p className="font-semibold text-danger-700">Permanently purge this deleted school</p>
          <p className="text-xs text-danger-700">Deletes every student, staff, fee and academic record. Audit logs and billing history are kept. Allowed only after the retention period.</p>
          <button type="button" className="mt-2 inline-flex items-center gap-1 rounded-btn bg-danger px-3 py-1.5 text-xs font-semibold text-white" onClick={() => setPurging(true)}><Trash2 size={14} /> Purge data</button>
          {result && <p className="mt-2 text-xs">Deleted {num(Object.values(result.deleted || {}).reduce((t, v) => t + v, 0))} rows.{Object.keys(result.remaining || {}).length ? ` Remaining: ${Object.entries(result.remaining).map(([k, v]) => `${k} ${v}`).join(', ')}` : ''}</p>}
        </div>
      )}
      <PrivilegedActionDialog
        open={purging}
        title={`Purge ${school.name}`}
        message="This cannot be undone. Type the school code to confirm."
        confirmLabel="Purge permanently"
        typeToConfirm={school.code}
        onClose={() => setPurging(false)}
        onConfirm={(vars) => purge.mutateAsync(vars)}
      />
    </Card>
  );
}

export function SchoolOpsTab({ school }) {
  return (
    <div className="space-y-4">
      <UsageCard schoolId={school.id} />
      <div className="grid gap-4 xl:grid-cols-2">
        <MaintenanceCard schoolId={school.id} />
        <WhiteLabelCard schoolId={school.id} />
        <MessagingCard schoolId={school.id} />
        <ExportCard school={school} />
      </div>
    </div>
  );
}
