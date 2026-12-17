import { useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Copy, FileSpreadsheet, KeyRound, Lock, PlugZap, RefreshCw, Search, Send, Trash2, Webhook,
} from 'lucide-react';
import { API_ORIGIN, api, errorMessage } from '../../../api';
import {
  Badge, Button, Card, EmptyState, ErrorState, Modal, Pagination, Spinner, Tabs, useNotify,
} from '../../../components/ui';
import { ConsoleHeader } from '../ui';
import { Field, OneTimeSecret, inputCls } from '../components';
import { formatWhen } from '../lib';
import {
  DELIVERY_TONE, DynamicFields, StatusBadge, configPayload, initialValues, missingRequired, saveBlob,
} from './shared';

/*
 * E3 — School Admin "Integrations": browse the marketplace (filtered by the school's plan, with an
 * upgrade prompt), install / configure / test / turn on-off / uninstall, and work with the real
 * connectors: outgoing webhooks + delivery log, API keys, calendar feed links and Tally export.
 * Every rule is enforced by the API; the page only mirrors it.
 */

const KEY = ['school-marketplace'];

function useSchoolQuery(key, url, params, enabled = true) {
  return useQuery({ queryKey: [...KEY, key, params || {}], queryFn: async () => (await api.get(url, { params })).data, enabled });
}

function useAction() {
  const notify = useNotify();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(null);
  const run = async (id, fn, success) => {
    setBusy(id);
    try {
      const out = await fn();
      if (success) notify.success(typeof success === 'function' ? success(out) : success);
      await qc.invalidateQueries({ queryKey: KEY });
      return out;
    } catch (error) {
      notify.error(errorMessage(error));
      return null;
    } finally {
      setBusy(null);
    }
  };
  return { busy, run };
}

async function copy(text, notify) {
  try { await navigator.clipboard.writeText(text); notify.success('Copied'); } catch { notify.error('Copy failed — select and copy manually'); }
}

// ------------------------------------------------------------------ marketplace tab

function ConfigureModal({ item, onClose }) {
  const detail = useSchoolQuery(['detail', item.key], `/school/marketplace/${item.key}`);
  const install = detail.data?.data?.install;
  const fields = detail.data?.data?.configSchema || item.configSchema || [];
  const testFields = detail.data?.data?.testInput || [];
  const [values, setValues] = useState(null);
  const [clear, setClear] = useState({});
  const [testValues, setTestValues] = useState({});
  const [result, setResult] = useState(null);
  const { busy, run } = useAction();
  const current = values ?? (install ? initialValues(fields, install.settings) : null);
  const missing = current ? missingRequired(fields, current, install?.secrets, clear) : [];

  const save = () => run('save', () => api.put(`/school/marketplace/${item.key}/config`, configPayload(fields, current, clear)), 'Settings saved').then((out) => { if (out) { setValues(null); setClear({}); } });
  const test = async () => {
    const out = await run('test', () => api.post(`/school/marketplace/${item.key}/test`, configPayload(testFields, testValues)));
    if (out) setResult(out.data.data);
  };

  return (
    <Modal open title={`Configure ${item.name}`} description={item.vendor} onClose={onClose} size="lg"
      footer={(
        <>
          <Button variant="secondary" onClick={onClose}>Close</Button>
          <Button onClick={save} loading={busy === 'save'} disabled={!current || missing.length > 0}>Save settings</Button>
        </>
      )}
    >
      {detail.isLoading && <Spinner />}
      {detail.error && <ErrorState error={detail.error} onRetry={detail.refetch} />}
      {current && (
        <div className="space-y-5">
          {install?.providerStatus && <p className="text-xs text-ink-muted">Provider status: <Badge tone={install.providerVerified ? 'green' : 'amber'}>{install.providerStatus}</Badge></p>}
          <DynamicFields fields={fields} values={current} onChange={setValues} secrets={install?.secrets} clear={clear} onClear={setClear} idPrefix={`cfg-${item.key}`} />
          {missing.length > 0 && <p className="text-xs text-warning-700">Required: {missing.join(', ')}</p>}
          <div className="rounded-xl border border-line p-4">
            <h4 className="mb-3 text-sm font-semibold text-ink-strong">Test connection</h4>
            {testFields.length > 0 && <DynamicFields fields={testFields} values={testValues} onChange={setTestValues} idPrefix={`test-${item.key}`} />}
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <Button variant="outline" size="sm" onClick={test} loading={busy === 'test'}><Send size={14} /> Run test</Button>
              {result && <Badge tone={result.ok ? 'green' : 'red'}>{result.ok ? 'Passed' : 'Failed'}</Badge>}
              {result?.message && <span className="text-sm text-ink-body">{result.message}</span>}
            </div>
            {install?.lastTestAt && !result && <p className="mt-2 text-xs text-ink-muted">Last test {formatWhen(install.lastTestAt)}: {install.lastTestStatus} — {install.lastTestMessage}</p>}
          </div>
          {item.docsUrl && <a className="text-sm text-primary hover:underline" href={item.docsUrl} target="_blank" rel="noreferrer">Documentation</a>}
          {!install && <p className="text-sm text-ink-muted">Not installed.</p>}
        </div>
      )}
    </Modal>
  );
}

function IntegrationCard({ item, onConfigure }) {
  const { busy, run } = useAction();
  const [confirmUninstall, setConfirmUninstall] = useState(false);
  const inst = item.install;
  const elig = item.eligibility || {};
  const comingSoon = elig.code === 'COMING_SOON';
  return (
    <Card className="flex h-full flex-col" bodyClassName="flex h-full flex-col gap-3">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <h3 className="truncate text-base font-semibold text-ink-strong">{item.name}</h3>
          <p className="text-xs text-ink-muted">{item.vendor} · {item.category}</p>
        </div>
        <StatusBadge status={item.status} />
      </div>
      <p className="flex-1 text-sm text-ink-body">{item.description}</p>
      {inst && (
        <div className="flex flex-wrap gap-2">
          <Badge tone={inst.forceDisabled ? 'red' : inst.enabled ? 'green' : 'gray'} dot>
            {inst.forceDisabled ? 'Disabled by platform' : inst.enabled ? 'Installed · on' : 'Installed · off'}
          </Badge>
          {inst.lastTestStatus && <Badge tone={inst.lastTestStatus === 'passed' ? 'green' : 'amber'}>Test {inst.lastTestStatus}</Badge>}
        </div>
      )}
      {inst?.forceDisabled && inst.forceDisabledReason && <p className="text-xs text-danger-700">{inst.forceDisabledReason}</p>}
      {!inst && !comingSoon && !elig.eligible && (
        <p className="flex items-center gap-2 rounded-lg bg-warning-50 px-3 py-2 text-xs text-warning-700">
          <Lock size={13} aria-hidden="true" /> {elig.reason || 'Not available on your plan'}{elig.upgradeTo ? ` — upgrade to ${elig.upgradeTo} to unlock.` : ''}
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {comingSoon && <Badge tone="gray">Coming soon</Badge>}
        {!inst && !comingSoon && elig.eligible && (
          <Button size="sm" loading={busy === 'install'} onClick={() => run('install', () => api.post(`/school/marketplace/${item.key}/install`), `${item.name} installed`).then((out) => { if (out && (item.configSchema || []).length) onConfigure(item); })}>Install</Button>
        )}
        {inst && !inst.forceDisabled && (
          <>
            <Button size="sm" variant="outline" onClick={() => onConfigure(item)}>Configure</Button>
            {inst.enabled
              ? <Button size="sm" variant="secondary" loading={busy === 'off'} onClick={() => run('off', () => api.post(`/school/marketplace/${item.key}/disable`), 'Turned off')}>Turn off</Button>
              : <Button size="sm" variant="secondary" loading={busy === 'on'} onClick={() => run('on', () => api.post(`/school/marketplace/${item.key}/enable`), 'Turned on')}>Turn on</Button>}
          </>
        )}
        {inst && <Button size="sm" variant="ghost" onClick={() => setConfirmUninstall(true)}><Trash2 size={14} /> Uninstall</Button>}
      </div>
      {confirmUninstall && (
        <Modal open title={`Uninstall ${item.name}?`} onClose={() => setConfirmUninstall(false)}
          footer={(
            <>
              <Button variant="secondary" onClick={() => setConfirmUninstall(false)}>Cancel</Button>
              <Button variant="danger" loading={busy === 'uninstall'} onClick={() => run('uninstall', () => api.delete(`/school/marketplace/${item.key}`, { data: { confirm: true } }), (out) => `Uninstalled — wiped ${(out.data.data.wiped || []).join(', ') || 'settings'}`).then(() => setConfirmUninstall(false))}>Uninstall and wipe</Button>
            </>
          )}
        >
          <p className="text-sm text-ink-body">Stored credentials are deleted. Webhook endpoints and their log are removed and API keys are revoked. This cannot be undone.</p>
        </Modal>
      )}
    </Card>
  );
}

function MarketplaceTab() {
  const list = useSchoolQuery('catalogue', '/school/marketplace');
  const [category, setCategory] = useState('');
  const [q, setQ] = useState('');
  const [configuring, setConfiguring] = useState(null);
  const items = list.data?.data?.items || [];
  const categories = useMemo(() => [...new Set(items.map((i) => i.category))], [items]);
  const shown = items.filter((i) => (!category || i.category === category) && (!q || `${i.name} ${i.vendor} ${i.description}`.toLowerCase().includes(q.toLowerCase())));
  if (list.isLoading) return <Spinner />;
  if (list.error) return <ErrorState error={list.error} onRetry={list.refetch} />;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <label className="relative min-w-[200px] flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
          <input className={`${inputCls} pl-9`} placeholder="Search integrations" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search integrations" />
        </label>
        <select className={`${inputCls} w-auto`} value={category} onChange={(e) => setCategory(e.target.value)} aria-label="Category">
          <option value="">All categories</option>
          {categories.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        {list.data?.data?.plan && <Badge tone="primary">Plan: {list.data.data.plan.name}</Badge>}
      </div>
      {shown.length === 0
        ? <EmptyState icon={PlugZap} title="No integrations match" />
        : <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{shown.map((item) => <IntegrationCard key={item.key} item={item} onConfigure={setConfiguring} />)}</div>}
      {configuring && <ConfigureModal item={configuring} onClose={() => setConfiguring(null)} />}
    </div>
  );
}

// ------------------------------------------------------------------ webhooks tab

function WebhooksTab() {
  const notify = useNotify();
  const hooks = useSchoolQuery('webhooks', '/school/integrations/webhooks');
  const [form, setForm] = useState({ url: '', description: '', events: [] });
  const [secret, setSecret] = useState(null);
  const [status, setStatus] = useState('');
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(null);
  const deliveries = useSchoolQuery(['deliveries', status, page], '/school/integrations/webhook-deliveries', { status: status || undefined, page, limit: 20 }, !hooks.error);
  const detail = useSchoolQuery(['delivery', open], `/school/integrations/webhook-deliveries/${open}`, undefined, Boolean(open));
  const { busy, run } = useAction();
  if (hooks.isLoading) return <Spinner />;
  if (hooks.error) return <ErrorState error={hooks.error} title="Install and turn on Outgoing Webhooks in the Marketplace tab first" onRetry={hooks.refetch} />;
  const { events = [], endpoints = [] } = hooks.data.data;
  const toggleEvent = (key) => setForm((f) => ({ ...f, events: f.events.includes(key) ? f.events.filter((e) => e !== key) : [...f.events, key] }));
  const add = async () => {
    const out = await run('add', () => api.post('/school/integrations/webhooks', form), 'Endpoint added');
    if (out) { setSecret(out.data.data.secret); setForm({ url: '', description: '', events: [] }); }
  };
  return (
    <div className="space-y-5">
      <Card title="Add endpoint" subtitle="Each request is signed: header X-EduSphere-Signature: t=<unix>,v1=HMAC-SHA256(secret, `${t}.${body}`)">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="URL" required><input className={inputCls} type="url" placeholder="https://example.com/hooks/school" value={form.url} onChange={(e) => setForm({ ...form, url: e.target.value })} /></Field>
          <Field label="Description"><input className={inputCls} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
        </div>
        <fieldset className="mt-3 flex flex-wrap gap-4">
          <legend className="mb-1 text-sm font-medium text-ink-body">Events</legend>
          {events.map((e) => (
            <label key={e.key} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.events.includes(e.key)} onChange={() => toggleEvent(e.key)} /> {e.label} <code className="text-xs text-ink-muted">{e.key}</code></label>
          ))}
        </fieldset>
        <Button className="mt-4" onClick={add} loading={busy === 'add'} disabled={!form.url || !form.events.length}>Add endpoint</Button>
        {secret && <div className="mt-4"><OneTimeSecret label="Signing secret" value={secret} /></div>}
      </Card>
      <Card title="Endpoints" padded={false}>
        {endpoints.length === 0 ? <EmptyState icon={Webhook} title="No endpoints yet" /> : (
          <ul className="divide-y divide-line">
            {endpoints.map((ep) => (
              <li key={ep.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="truncate font-mono text-sm text-ink-strong">{ep.url}</p>
                  <p className="text-xs text-ink-muted">{ep.events.join(', ')} · secret {ep.secretHint} · {ep.lastDeliveryAt ? `last delivery ${formatWhen(ep.lastDeliveryAt)}` : 'no deliveries yet'}{ep.failureCount ? ` · ${ep.failureCount} failure(s)` : ''}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <Badge tone={ep.active ? 'green' : 'gray'}>{ep.active ? 'Active' : 'Paused'}</Badge>
                  <Button size="sm" variant="outline" loading={busy === `t${ep.id}`} onClick={() => run(`t${ep.id}`, () => api.post(`/school/integrations/webhooks/${ep.id}/test`), (out) => (out.data.data.status === 'succeeded' ? 'Ping delivered' : `Ping failed: ${out.data.data.lastError || out.data.data.status}`))}><Send size={14} /> Send test</Button>
                  <Button size="sm" variant="secondary" onClick={() => run(`a${ep.id}`, () => api.patch(`/school/integrations/webhooks/${ep.id}`, { active: !ep.active }), ep.active ? 'Paused' : 'Resumed')}>{ep.active ? 'Pause' : 'Resume'}</Button>
                  <Button size="sm" variant="secondary" onClick={async () => { const out = await run(`r${ep.id}`, () => api.post(`/school/integrations/webhooks/${ep.id}/rotate-secret`), 'Secret rotated'); if (out) setSecret(out.data.data.secret); }}><RefreshCw size={14} /> Rotate secret</Button>
                  <Button size="sm" variant="ghost" onClick={() => run(`d${ep.id}`, () => api.delete(`/school/integrations/webhooks/${ep.id}`), 'Endpoint deleted')}><Trash2 size={14} /></Button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
      <Card title="Delivery log" actions={(
        <select className={`${inputCls} w-auto`} value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} aria-label="Delivery status">
          <option value="">All statuses</option>
          {['pending', 'succeeded', 'failed', 'dead'].map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      )} padded={false}>
        {deliveries.isLoading ? <Spinner className="p-4" /> : (deliveries.data?.data || []).length === 0 ? <EmptyState title="No deliveries yet" /> : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-surface-subtle text-xs uppercase text-ink-muted"><tr><th className="px-4 py-2">When</th><th className="px-4 py-2">Event</th><th className="px-4 py-2">Status</th><th className="px-4 py-2">Attempts</th><th className="px-4 py-2">Response</th><th className="px-4 py-2" /></tr></thead>
              <tbody className="divide-y divide-line">
                {deliveries.data.data.map((d) => (
                  <tr key={d.id}>
                    <td className="whitespace-nowrap px-4 py-2">{formatWhen(d.createdAt)}</td>
                    <td className="px-4 py-2"><code className="text-xs">{d.event}</code>{d.redeliveryOf && <Badge className="ml-2">redelivery</Badge>}</td>
                    <td className="px-4 py-2"><Badge tone={DELIVERY_TONE[d.status]}>{d.status}</Badge>{d.nextAttemptAt && <span className="ml-2 text-xs text-ink-muted">next {formatWhen(d.nextAttemptAt)}</span>}</td>
                    <td className="px-4 py-2">{d.attempts}</td>
                    <td className="max-w-[240px] truncate px-4 py-2 text-xs text-ink-muted">{d.lastStatusCode ? `HTTP ${d.lastStatusCode}` : ''} {d.lastError || ''}</td>
                    <td className="whitespace-nowrap px-4 py-2 text-right">
                      <Button size="sm" variant="ghost" onClick={() => setOpen(d.id)}>View</Button>
                      <Button size="sm" variant="ghost" loading={busy === `re${d.id}`} onClick={() => run(`re${d.id}`, () => api.post(`/school/integrations/webhook-deliveries/${d.id}/redeliver`), 'Redelivered')}>Redeliver</Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <Pagination className="px-4 py-3" page={page} pageSize={20} total={deliveries.data?.meta?.total || 0} onPageChange={setPage} label="deliveries" />
      </Card>
      {open && (
        <Modal open title="Delivery" onClose={() => setOpen(null)} size="lg">
          {detail.isLoading ? <Spinner /> : (
            <div className="space-y-3 text-sm">
              <p><b>Event id</b> <code>{detail.data?.data?.eventId}</code> <Button size="sm" variant="ghost" onClick={() => copy(detail.data?.data?.eventId, notify)}><Copy size={13} /></Button></p>
              <pre className="max-h-80 overflow-auto rounded-lg bg-surface-sunken p-3 text-xs">{JSON.stringify(detail.data?.data?.payload, null, 2)}</pre>
              {detail.data?.data?.responseSnippet && <pre className="max-h-40 overflow-auto rounded-lg bg-surface-sunken p-3 text-xs">{detail.data.data.responseSnippet}</pre>}
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ API keys tab

function ApiKeysTab() {
  const list = useSchoolQuery('api-keys', '/school/integrations/api-keys');
  const [form, setForm] = useState({ name: '', scopes: [], rateLimitPerMin: '', expiresAt: '' });
  const [created, setCreated] = useState(null);
  const { busy, run } = useAction();
  if (list.isLoading) return <Spinner />;
  if (list.error) return <ErrorState error={list.error} title="Install and turn on School API Keys in the Marketplace tab first" onRetry={list.refetch} />;
  const { scopes = [], keys = [] } = list.data.data;
  const toggle = (key) => setForm((f) => ({ ...f, scopes: f.scopes.includes(key) ? f.scopes.filter((s) => s !== key) : [...f.scopes, key] }));
  const create = async () => {
    const body = { name: form.name, scopes: form.scopes, ...(form.rateLimitPerMin ? { rateLimitPerMin: Number(form.rateLimitPerMin) } : {}), ...(form.expiresAt ? { expiresAt: new Date(`${form.expiresAt}T23:59:59`).toISOString() } : {}) };
    const out = await run('create', () => api.post('/school/integrations/api-keys', body), 'Key created');
    if (out) { setCreated(out.data.data.key); setForm({ name: '', scopes: [], rateLimitPerMin: '', expiresAt: '' }); }
  };
  const base = `${API_ORIGIN || window.location.origin}/api/ext/v1`;
  return (
    <div className="space-y-5">
      <Card title="Create API key" subtitle={`Read-only REST API at ${base} — send Authorization: Bearer <key>. OpenAPI: /api/docs.`}>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Name" required><input className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Library system" /></Field>
          <Field label="Requests per minute" hint="10–600"><input className={inputCls} type="number" min={10} max={600} value={form.rateLimitPerMin} onChange={(e) => setForm({ ...form, rateLimitPerMin: e.target.value })} /></Field>
          <Field label="Expires on" hint="Optional"><input className={inputCls} type="date" value={form.expiresAt} onChange={(e) => setForm({ ...form, expiresAt: e.target.value })} /></Field>
        </div>
        <fieldset className="mt-3 flex flex-wrap gap-4">
          <legend className="mb-1 text-sm font-medium text-ink-body">Scopes</legend>
          {scopes.map((s) => <label key={s.key} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.scopes.includes(s.key)} onChange={() => toggle(s.key)} /> {s.label}</label>)}
        </fieldset>
        <Button className="mt-4" onClick={create} loading={busy === 'create'} disabled={!form.name || !form.scopes.length}><KeyRound size={14} /> Create key</Button>
        {created && <div className="mt-4"><OneTimeSecret label="API key" value={created} note="Shown only once. Only a hash is stored — if it is lost, revoke it and create a new one." /></div>}
      </Card>
      <Card title="Keys" padded={false}>
        {keys.length === 0 ? <EmptyState icon={KeyRound} title="No API keys" /> : (
          <ul className="divide-y divide-line">
            {keys.map((k) => (
              <li key={k.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <p className="text-sm font-semibold text-ink-strong">{k.name} <code className="ml-1 text-xs text-ink-muted">esk_{k.prefix}_…</code></p>
                  <p className="text-xs text-ink-muted">{k.scopes.join(', ')} · {k.rateLimitPerMin}/min · {k.usageCount} call(s){k.lastUsedAt ? ` · last used ${formatWhen(k.lastUsedAt)}` : ''}{k.expiresAt ? ` · expires ${formatWhen(k.expiresAt)}` : ''}</p>
                </div>
                <div className="flex items-center gap-2">
                  <Badge tone={k.state === 'active' ? 'green' : 'gray'}>{k.state}</Badge>
                  {k.state === 'active' && <Button size="sm" variant="ghost" loading={busy === k.id} onClick={() => run(k.id, () => api.post(`/school/integrations/api-keys/${k.id}/revoke`), 'Key revoked')}>Revoke</Button>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}

// ------------------------------------------------------------------ calendar + tally tabs

function CalendarTab() {
  const notify = useNotify();
  const feed = useSchoolQuery('calendar-feed', '/school/integrations/calendar-feed');
  const { busy, run } = useAction();
  if (feed.isLoading) return <Spinner />;
  if (feed.error) return <ErrorState error={feed.error} title="Install and turn on Calendar Feed (ICS) in the Marketplace tab first" onRetry={feed.refetch} />;
  const { school, classes = [] } = feed.data.data;
  const Row = ({ label, link }) => (
    <li className="flex flex-wrap items-center justify-between gap-2 px-4 py-3">
      <span className="text-sm font-medium text-ink-strong">{label}</span>
      <span className="flex flex-wrap gap-2">
        <Button size="sm" variant="secondary" onClick={() => copy(link.url, notify)}><Copy size={13} /> Copy link</Button>
        <a className="inline-flex h-8 items-center rounded-btn border border-primary px-2.5 text-xs text-primary" href={link.webcal}>Subscribe</a>
      </span>
    </li>
  );
  return (
    <Card title="Calendar feed links" subtitle="Paste into Google Calendar (From URL), Outlook or Apple Calendar. Holidays, events and exams; updates every few hours." padded={false}
      actions={<Button size="sm" variant="secondary" loading={busy === 'rot'} onClick={() => run('rot', () => api.post('/school/integrations/calendar-feed/rotate'), 'New links created — old links stopped working')}><RefreshCw size={14} /> Rotate links</Button>}
    >
      <ul className="divide-y divide-line">
        <Row label="Whole school" link={school} />
        {classes.map((c) => <Row key={c.classId} label={c.name} link={c} />)}
      </ul>
    </Card>
  );
}

function TallyTab() {
  const notify = useNotify();
  const today = new Date().toISOString().slice(0, 10);
  const first = `${today.slice(0, 8)}01`;
  const [range, setRange] = useState({ from: first, to: today });
  const [busy, setBusy] = useState(null);
  const download = async (format) => {
    setBusy(format);
    try {
      const res = await api.get('/school/integrations/tally-export', { params: { ...range, format }, responseType: 'blob' });
      const name = format === 'csv' ? `fee-collections-${range.from}-to-${range.to}.csv` : `fee-collections-${range.from}-to-${range.to}-tally.xml`;
      saveBlob(res.data, name, res.headers?.['content-type']);
      notify.success(`Exported ${res.headers?.['x-record-count'] ?? ''} receipt(s)`);
    } catch (error) {
      let message = errorMessage(error);
      if (error?.response?.data instanceof Blob) { try { message = JSON.parse(await error.response.data.text()).message || message; } catch { /* keep */ } }
      notify.error(message);
    } finally {
      setBusy(null);
    }
  };
  return (
    <Card title="Tally / accounting export" subtitle="Fee collections as Tally Receipt vouchers (Gateway of Tally → Import Data → Vouchers) or CSV. Cancelled receipts are excluded. Up to 400 days per file.">
      <div className="flex flex-wrap items-end gap-3">
        <Field label="From"><input className={inputCls} type="date" value={range.from} onChange={(e) => setRange({ ...range, from: e.target.value })} /></Field>
        <Field label="To"><input className={inputCls} type="date" value={range.to} onChange={(e) => setRange({ ...range, to: e.target.value })} /></Field>
        <Button onClick={() => download('xml')} loading={busy === 'xml'}><FileSpreadsheet size={14} /> Tally XML</Button>
        <Button variant="secondary" onClick={() => download('csv')} loading={busy === 'csv'}>CSV</Button>
      </div>
    </Card>
  );
}

const TABS = [
  { key: 'marketplace', label: 'Marketplace' },
  { key: 'webhooks', label: 'Webhooks' },
  { key: 'api-keys', label: 'API keys' },
  { key: 'calendar', label: 'Calendar feed' },
  { key: 'tally', label: 'Tally export' },
];

export function SchoolIntegrationsPage() {
  const [tab, setTab] = useState('marketplace');
  return (
    <div>
      <ConsoleHeader icon={PlugZap} title="Integrations" subtitle="Connect the ERP to other tools. Availability depends on your plan." theme="indigo" />
      <Tabs tabs={TABS} value={tab} onChange={setTab} className="mb-4" />
      {tab === 'marketplace' && <MarketplaceTab />}
      {tab === 'webhooks' && <WebhooksTab />}
      {tab === 'api-keys' && <ApiKeysTab />}
      {tab === 'calendar' && <CalendarTab />}
      {tab === 'tally' && <TallyTab />}
    </div>
  );
}
