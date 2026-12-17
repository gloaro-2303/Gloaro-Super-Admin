import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Ban, PlugZap, Plus, Store } from 'lucide-react';
import { api } from '../../../api';
import {
  Badge, Button, Card, EmptyState, ErrorState, Modal, Pagination, Spinner, StatCard, Tabs,
} from '../../../components/ui';
import { ConsoleHeader } from '../ui';
import { Field, inputCls, usePlatformMutation } from '../components';
import {
  PLATFORM, formatWhen, listOf, usePlatformAccess, usePlatformQuery,
} from '../lib';
import { StatusBadge } from './shared';

/*
 * E3 — Super Admin Integrations Marketplace: catalogue manager (manifest, plan eligibility, config
 * schema, status), per-plan allow/deny rules, installs across schools with force-disable, and usage
 * stats. "Available" needs a working connector — the API refuses to list a fake one as installable.
 */

const EMPTY_ENTRY = {
  key: '', name: '', vendor: '', category: 'Developer', description: '', logoUrl: '', scope: 'school', connector: 'none', status: 'coming_soon',
  minPlanCode: '', allowedPlanCodes: '', docsUrl: '', sortOrder: 100, configSchema: '[]',
};

/** Entry form → API body. configSchema is edited as JSON; allowedPlanCodes as a comma list. */
export function entryPayload(form, { creating = false } = {}) {
  let schema;
  try { schema = JSON.parse(form.configSchema || '[]'); } catch { throw new Error('Config schema is not valid JSON'); }
  const body = {
    name: form.name.trim(), vendor: form.vendor.trim() || null, category: form.category, description: form.description.trim(),
    logoUrl: form.logoUrl.trim() || null, status: form.status, minPlanCode: form.minPlanCode.trim().toUpperCase() || null,
    allowedPlanCodes: form.allowedPlanCodes.split(',').map((s) => s.trim().toUpperCase()).filter(Boolean),
    docsUrl: form.docsUrl.trim() || null, sortOrder: Number(form.sortOrder) || 0, configSchema: schema,
  };
  if (creating) Object.assign(body, { key: form.key.trim(), scope: form.scope, connector: form.connector });
  return body;
}

function toForm(entry) {
  const schema = entry.testInput?.length ? { fields: entry.configSchema, testInput: entry.testInput } : entry.configSchema;
  return {
    ...EMPTY_ENTRY, ...entry, vendor: entry.vendor || '', logoUrl: entry.logoUrl || '', docsUrl: entry.docsUrl || '', minPlanCode: entry.minPlanCode || '',
    allowedPlanCodes: (entry.allowedPlanCodes || []).join(', '), configSchema: JSON.stringify(schema || [], null, 2),
  };
}

function EntryModal({ entry, meta, onClose }) {
  const creating = !entry;
  const [form, setForm] = useState(entry ? toForm(entry) : EMPTY_ENTRY);
  const [error, setError] = useState(null);
  const save = usePlatformMutation(
    (body) => (creating ? api.post('/platform/marketplace/catalogue', body) : api.patch(`/platform/marketplace/catalogue/${entry.key}`, body)),
    { success: creating ? 'Integration added' : 'Integration updated', onSuccess: onClose },
  );
  const submit = () => {
    try { setError(null); save.mutate(entryPayload(form, { creating })); } catch (e) { setError(e.message); }
  };
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  return (
    <Modal open size="lg" title={creating ? 'Add integration' : `Edit ${entry.name}`} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={submit} loading={save.isPending}>Save</Button></>}
    >
      <div className="grid gap-4 sm:grid-cols-2">
        {creating && <Field label="Key" required hint="lowercase-with-dashes"><input className={inputCls} value={form.key} onChange={set('key')} /></Field>}
        <Field label="Name" required><input className={inputCls} value={form.name} onChange={set('name')} /></Field>
        <Field label="Vendor"><input className={inputCls} value={form.vendor} onChange={set('vendor')} /></Field>
        <Field label="Category"><select className={inputCls} value={form.category} onChange={set('category')}>{(meta?.categories || []).map((c) => <option key={c}>{c}</option>)}</select></Field>
        {creating && <Field label="Scope"><select className={inputCls} value={form.scope} onChange={set('scope')}><option value="school">school</option><option value="platform">platform</option></select></Field>}
        {creating && <Field label="Connector" hint="'none' = listing only (coming soon)"><select className={inputCls} value={form.connector} onChange={set('connector')}>{(meta?.connectors || []).map((c) => <option key={c}>{c}</option>)}</select></Field>}
        <Field label="Status"><select className={inputCls} value={form.status} onChange={set('status')}>{(meta?.statuses || []).map((s) => <option key={s}>{s}</option>)}</select></Field>
        <Field label="Minimum plan code" hint="e.g. GOLD; blank = every plan"><input className={inputCls} value={form.minPlanCode} onChange={set('minPlanCode')} /></Field>
        <Field label="Only these plans" hint="comma list; blank = no restriction"><input className={inputCls} value={form.allowedPlanCodes} onChange={set('allowedPlanCodes')} /></Field>
        <Field label="Docs URL"><input className={inputCls} value={form.docsUrl} onChange={set('docsUrl')} /></Field>
        <Field label="Logo URL"><input className={inputCls} value={form.logoUrl} onChange={set('logoUrl')} /></Field>
        <Field label="Sort order"><input className={inputCls} type="number" value={form.sortOrder} onChange={set('sortOrder')} /></Field>
        <Field label="Description" className="sm:col-span-2"><textarea className={inputCls} rows={3} value={form.description} onChange={set('description')} /></Field>
        <Field label="Config schema (JSON)" className="sm:col-span-2" hint={`Fields: { key, label, type (${(meta?.fieldTypes || []).join(' | ')}), required, secret, default, options, min, max, help }. Or { fields, testInput }.`}>
          <textarea className={`${inputCls} font-mono text-xs`} rows={10} value={form.configSchema} onChange={set('configSchema')} />
        </Field>
      </div>
      {error && <p className="mt-3 text-sm text-danger-700">{error}</p>}
    </Modal>
  );
}

function ReasonModal({ title, confirmLabel, danger, onConfirm, onClose, busy }) {
  const [reason, setReason] = useState('');
  return (
    <Modal open title={title} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant={danger ? 'danger' : 'primary'} disabled={!reason.trim()} loading={busy} onClick={() => onConfirm(reason.trim())}>{confirmLabel}</Button></>}
    >
      <Field label="Reason" required hint="Recorded in the audit log and shown to the school"><textarea className={inputCls} rows={3} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
    </Modal>
  );
}

function CatalogueTab({ canManage, meta }) {
  const list = usePlatformQuery('marketplace-catalogue', '/platform/marketplace/catalogue');
  const [editing, setEditing] = useState(null); // entry | 'new'
  const [toggling, setToggling] = useState(null);
  const toggle = usePlatformMutation(({ key, disabled, reason }) => api.post(`/platform/marketplace/catalogue/${key}/global-disable`, { disabled, reason }), { success: 'Updated for every school', onSuccess: () => setToggling(null) });
  if (list.isLoading) return <Spinner />;
  if (list.error) return <ErrorState error={list.error} onRetry={list.refetch} />;
  const rows = listOf(list.data);
  return (
    <Card padded={false} title="Catalogue" actions={canManage && <Button size="sm" onClick={() => setEditing('new')}><Plus size={14} /> Add integration</Button>}>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="bg-surface-subtle text-xs uppercase text-ink-muted"><tr><th className="px-4 py-2">Integration</th><th className="px-4 py-2">Category</th><th className="px-4 py-2">Status</th><th className="px-4 py-2">Connector</th><th className="px-4 py-2">Plans</th><th className="px-4 py-2">Installs</th><th className="px-4 py-2" /></tr></thead>
          <tbody className="divide-y divide-line">
            {rows.map((r) => (
              <tr key={r.key}>
                <td className="px-4 py-2"><p className="font-semibold text-ink-strong">{r.name}</p><p className="text-xs text-ink-muted">{r.key} · {r.vendor}</p></td>
                <td className="px-4 py-2">{r.category}</td>
                <td className="px-4 py-2"><StatusBadge status={r.status} />{r.globallyDisabled && <Badge tone="red" className="ml-1" title={r.disabledReason}>globally off</Badge>}</td>
                <td className="px-4 py-2"><code className="text-xs">{r.connector}</code></td>
                <td className="px-4 py-2 text-xs">{r.allowedPlanCodes?.length ? r.allowedPlanCodes.join(', ') : r.minPlanCode ? `${r.minPlanCode}+` : 'All'}{r.planRules?.length ? ` · ${r.planRules.length} rule(s)` : ''}</td>
                <td className="px-4 py-2">{r.installCount}</td>
                <td className="whitespace-nowrap px-4 py-2 text-right">
                  {canManage && <Button size="sm" variant="ghost" onClick={() => setEditing(r)}>Edit</Button>}
                  {canManage && (r.globallyDisabled
                    ? <Button size="sm" variant="ghost" onClick={() => setToggling({ key: r.key, name: r.name, disabled: false })}>Re-enable</Button>
                    : <Button size="sm" variant="ghost" onClick={() => setToggling({ key: r.key, name: r.name, disabled: true })}><Ban size={13} /> Disable all</Button>)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {editing && <EntryModal entry={editing === 'new' ? null : editing} meta={meta} onClose={() => setEditing(null)} />}
      {toggling && (
        <ReasonModal title={toggling.disabled ? `Disable ${toggling.name} for every school?` : `Re-enable ${toggling.name}?`} confirmLabel={toggling.disabled ? 'Disable everywhere' : 'Re-enable'} danger={toggling.disabled}
          busy={toggle.isPending} onClose={() => setToggling(null)} onConfirm={(reason) => toggle.mutate({ ...toggling, reason })}
        />
      )}
    </Card>
  );
}

function InstallsTab({ canManage, catalogue }) {
  const [filter, setFilter] = useState('');
  const [page, setPage] = useState(1);
  const [target, setTarget] = useState(null);
  const installs = useQuery({
    queryKey: [PLATFORM, 'marketplace-installs', filter, page],
    queryFn: async () => (await api.get('/platform/marketplace/installs', { params: { integrationKey: filter || undefined, page, limit: 25 } })).data,
  });
  const force = usePlatformMutation(({ id, disabled, reason }) => api.post(`/platform/marketplace/installs/${id}/force-disable`, { disabled, reason }), { success: 'Install updated', onSuccess: () => setTarget(null) });
  const names = Object.fromEntries((catalogue || []).map((c) => [c.key, c.name]));
  return (
    <Card padded={false} title="Installs across schools" actions={(
      <select className={`${inputCls} w-auto`} value={filter} onChange={(e) => { setFilter(e.target.value); setPage(1); }} aria-label="Integration">
        <option value="">All integrations</option>
        {(catalogue || []).filter((c) => c.connector !== 'none').map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}
      </select>
    )}>
      {installs.isLoading ? <Spinner className="p-4" /> : installs.error ? <ErrorState error={installs.error} onRetry={installs.refetch} /> : (installs.data?.data || []).length === 0 ? <EmptyState icon={PlugZap} title="No installs yet" /> : (
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-surface-subtle text-xs uppercase text-ink-muted"><tr><th className="px-4 py-2">School</th><th className="px-4 py-2">Integration</th><th className="px-4 py-2">State</th><th className="px-4 py-2">Last test</th><th className="px-4 py-2">Installed</th><th className="px-4 py-2" /></tr></thead>
            <tbody className="divide-y divide-line">
              {installs.data.data.map((i) => (
                <tr key={i.id}>
                  <td className="px-4 py-2">{i.school?.name || i.schoolId}<p className="text-xs text-ink-muted">{i.school?.code}</p></td>
                  <td className="px-4 py-2">{names[i.integrationKey] || i.integrationKey}</td>
                  <td className="px-4 py-2"><Badge tone={i.forceDisabled ? 'red' : i.enabled ? 'green' : 'gray'} title={i.forceDisabledReason || undefined}>{i.forceDisabled ? 'force-disabled' : i.enabled ? 'on' : 'off'}</Badge></td>
                  <td className="px-4 py-2 text-xs">{i.lastTestAt ? `${i.lastTestStatus} · ${formatWhen(i.lastTestAt)}` : '—'}</td>
                  <td className="px-4 py-2 text-xs">{formatWhen(i.createdAt)}</td>
                  <td className="px-4 py-2 text-right">{canManage && (
                    <Button size="sm" variant="ghost" onClick={() => setTarget({ id: i.id, disabled: !i.forceDisabled, label: `${names[i.integrationKey] || i.integrationKey} at ${i.school?.name || 'school'}` })}>{i.forceDisabled ? 'Allow again' : 'Force-disable'}</Button>
                  )}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pagination className="px-4 py-3" page={page} pageSize={25} total={installs.data?.meta?.total || 0} onPageChange={setPage} label="installs" />
      {target && (
        <ReasonModal title={target.disabled ? `Force-disable ${target.label}?` : `Allow ${target.label} again?`} confirmLabel={target.disabled ? 'Force-disable' : 'Allow'} danger={target.disabled}
          busy={force.isPending} onClose={() => setTarget(null)} onConfirm={(reason) => force.mutate({ id: target.id, disabled: target.disabled, reason })}
        />
      )}
    </Card>
  );
}

function PlanRulesTab({ canManage, catalogue }) {
  const plans = usePlatformQuery('plans', '/platform/plans');
  const usable = (catalogue || []).filter((c) => c.connector !== 'none');
  const [key, setKey] = useState('');
  const entry = usable.find((c) => c.key === (key || usable[0]?.key));
  const [draft, setDraft] = useState({});
  const save = usePlatformMutation((rules) => api.put(`/platform/marketplace/catalogue/${entry.key}/plan-rules`, { rules }), { success: 'Plan rules saved', onSuccess: () => setDraft({}) });
  if (plans.isLoading) return <Spinner />;
  const planRows = listOf(plans.data).map((p) => p.plan || p);
  if (!entry) return <EmptyState title="No integrations" />;
  const ruleOf = (planId) => {
    if (draft[planId] !== undefined) return draft[planId];
    const r = (entry.planRules || []).find((x) => x.planId === planId);
    return r ? (r.allowed ? 'allow' : 'deny') : 'inherit';
  };
  const submit = () => save.mutate(Object.entries(draft).map(([planId, v]) => ({ planId, allowed: v === 'inherit' ? null : v === 'allow' })));
  return (
    <Card title="Allow / deny per plan" subtitle="A rule overrides the entry's minimum plan for that plan. 'Inherit' follows the entry settings."
      actions={(
        <select className={`${inputCls} w-auto`} value={entry.key} onChange={(e) => { setKey(e.target.value); setDraft({}); }} aria-label="Integration">
          {usable.map((c) => <option key={c.key} value={c.key}>{c.name}</option>)}
        </select>
      )}
    >
      <p className="mb-3 text-xs text-ink-muted">Default: {entry.allowedPlanCodes?.length ? `only ${entry.allowedPlanCodes.join(', ')}` : entry.minPlanCode ? `${entry.minPlanCode} and higher` : 'every plan'}</p>
      <ul className="divide-y divide-line">
        {planRows.map((p) => (
          <li key={p.id} className="flex items-center justify-between gap-3 py-2">
            <span className="text-sm">{p.name} <code className="text-xs text-ink-muted">{p.code}</code></span>
            <select className={`${inputCls} w-auto`} disabled={!canManage} value={ruleOf(p.id)} onChange={(e) => setDraft({ ...draft, [p.id]: e.target.value })} aria-label={`Rule for ${p.name}`}>
              <option value="inherit">Inherit</option><option value="allow">Allow</option><option value="deny">Deny</option>
            </select>
          </li>
        ))}
      </ul>
      {canManage && <Button className="mt-4" disabled={!Object.keys(draft).length} loading={save.isPending} onClick={submit}>Save rules</Button>}
    </Card>
  );
}

const TABS = [{ key: 'catalogue', label: 'Catalogue' }, { key: 'installs', label: 'Installs' }, { key: 'plans', label: 'Plan rules' }];

export function MarketplaceAdminPage() {
  const access = usePlatformAccess();
  const canManage = access.can('integrations.manage');
  const [tab, setTab] = useState('catalogue');
  const stats = usePlatformQuery('marketplace-stats', '/platform/marketplace/stats');
  const meta = usePlatformQuery('marketplace-meta', '/platform/marketplace/meta');
  const catalogue = usePlatformQuery('marketplace-catalogue', '/platform/marketplace/catalogue');
  const s = stats.data || {};
  const totalInstalls = Object.values(s.installsByIntegration || {}).reduce((a, b) => a + b, 0);
  return (
    <div>
      <ConsoleHeader icon={Store} title="Integrations Marketplace" subtitle="What schools can connect, on which plans, and who has installed it." theme="indigo" />
      <div className="mb-5 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Installs" value={totalInstalls} hint={`${s.activeInstalls ?? 0} active`} />
        <StatCard label="Webhook endpoints" value={s.activeWebhookEndpoints ?? 0} />
        <StatCard label="Deliveries (24 h)" value={s.webhookDeliveries24h ?? 0} hint={`${s.webhookFailures24h ?? 0} failed`} />
        <StatCard label="Active API keys" value={s.activeApiKeys ?? 0} />
      </div>
      <Tabs tabs={TABS} value={tab} onChange={setTab} className="mb-4" />
      {tab === 'catalogue' && <CatalogueTab canManage={canManage} meta={meta.data} />}
      {tab === 'installs' && <InstallsTab canManage={canManage} catalogue={listOf(catalogue.data)} />}
      {tab === 'plans' && <PlanRulesTab canManage={canManage} catalogue={listOf(catalogue.data)} />}
    </div>
  );
}
