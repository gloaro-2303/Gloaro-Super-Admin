import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Archive, Copy, GitBranch, History, LayoutTemplate, Pencil, Plus, Power, Table2, Users,
} from 'lucide-react';
import { api, errorMessage } from '../../api';
import {
  Badge, Button, Card, Drawer, EmptyState, ErrorState, Modal, Spinner, StatusPill, cx, useNotify,
} from '../../components/ui';
import { ConsoleHeader, consoleBtn } from './ui';
import {
  STATUS_MAP, SUPPORT_LEVELS, errorCode, formatDate, formatWhen, modulesOf, money, statusLabel, usePlatformAccess, usePlatformQuery,
} from './lib';
import { Field, inputCls, usePlatformMutation } from './components';

/*
 * Plan management (§3, §4). Plans, prices, limits and modules all come from /platform/plans (B2).
 * Every commercial edit creates a new plan version; subscribed schools keep their frozen entitlement
 * until "Apply version" moves them explicitly.
 */

export const PRICE_FIELDS = ['monthlyPrice', 'quarterlyPrice', 'halfYearlyPrice', 'annualPrice', 'perStudentMonthly', 'perStudentAnnual'];
const INT_FIELDS = ['minStudents', 'studentLimit', 'teacherLimit', 'storageGb', 'maxBranches', 'trialDays', 'durationMonths', 'graceDays'];

const BLANK = {
  name: '', code: '', description: '', billingBasis: 'per_student',
  monthlyPrice: '', quarterlyPrice: '', halfYearlyPrice: '', annualPrice: '', perStudentMonthly: '', perStudentAnnual: '',
  minStudents: '', studentLimit: '', teacherLimit: '', storageGb: 10, maxBranches: 1, trialDays: 14, durationMonths: 12, graceDays: 7,
  supportLevel: 'standard', modules: [], excludedModules: [], customFeatures: [], status: 'active', changeNote: '',
};

const fromPlan = (p) => ({
  ...BLANK,
  ...Object.fromEntries(Object.keys(BLANK).map((k) => [k, p[k] ?? BLANK[k]])),
  customFeatures: Array.isArray(p.customFeatures) ? p.customFeatures : [],
  modules: p.modules || [],
  excludedModules: p.excludedModules || [],
  changeNote: '',
});

/** Request body for create/update: numbers coerced, empty optionals dropped. For updates only changed keys. */
export function planPayload(form, original) {
  const body = {};
  const num = (v) => (v === '' || v === null || v === undefined ? undefined : Number(v));
  for (const k of ['name', 'code', 'description', 'billingBasis', 'supportLevel', 'status']) body[k] = form[k] === '' ? undefined : form[k];
  for (const k of PRICE_FIELDS) body[k] = num(form[k]);
  for (const k of INT_FIELDS) body[k] = num(form[k]);
  body.modules = form.modules;
  body.excludedModules = form.excludedModules;
  body.customFeatures = form.customFeatures.filter(Boolean);
  if (!original) return Object.fromEntries(Object.entries(body).filter(([, v]) => v !== undefined));
  const changed = {};
  for (const [k, v] of Object.entries(body)) {
    const before = original[k];
    const same = Array.isArray(v) ? JSON.stringify([...v].sort()) === JSON.stringify([...(before || [])].sort()) : (v === undefined ? before == null : Number.isFinite(v) ? Number(before) === v : before === v);
    if (!same) changed[k] = v === undefined ? null : v;
  }
  return changed;
}

export const hasPriceChange = (changes) => PRICE_FIELDS.some((k) => k in changes) || 'billingBasis' in changes;

function PlanEditor({ open, plan, catalogue, onClose }) {
  const notify = useNotify();
  const [form, setForm] = useState(BLANK);
  const [feature, setFeature] = useState('');
  useEffect(() => { if (open) setForm(plan ? fromPlan(plan) : BLANK); }, [open, plan]);
  const changes = plan ? planPayload(form, plan) : null;
  const priceChange = plan && hasPriceChange(changes);

  const save = usePlatformMutation(
    () => {
      if (!plan) return api.post('/platform/plans', planPayload(form));
      const body = { ...changes, changeNote: form.changeNote || undefined };
      if (priceChange) Object.assign(body, { confirm: true, reason: form.changeNote });
      return api.patch(`/platform/plans/${plan.id}`, body);
    },
    {
      success: plan ? 'Plan saved — a new version was created; subscribed schools are unchanged' : 'Plan created',
      onSuccess: onClose,
      onError: (err) => {
        if (errorCode(err) === 'FORBIDDEN' && priceChange) { notify.error('Your role cannot change pricing.'); return true; }
        return false;
      },
    },
  );

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const toggleModule = (key, list = 'modules') => setForm((f) => {
    const has = f[list].includes(key);
    const other = list === 'modules' ? 'excludedModules' : 'modules';
    return { ...f, [list]: has ? f[list].filter((k) => k !== key) : [...f[list], key], [other]: f[other].filter((k) => k !== key) };
  });
  const grouped = useMemo(() => {
    const g = {};
    for (const m of catalogue) if (!m.isCore) (g[m.category || 'General'] ||= []).push(m);
    return g;
  }, [catalogue]);
  const valid = form.name.trim() && form.code.trim() && (!plan || Object.keys(changes).length > 0) && (!priceChange || form.changeNote.trim());

  return (
    <Drawer
      open={open}
      size="xl"
      title={plan ? `Edit ${plan.name}` : 'Create plan'}
      description={plan ? `Current version v${plan.version ?? plan.currentVersion ?? 1}. Saving creates the next version.` : 'Every field can be changed later.'}
      onClose={onClose}
      footer={(
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={() => save.mutate()} loading={save.isPending} disabled={!valid}>{plan ? 'Save new version' : 'Create plan'}</Button>
        </>
      )}
    >
      <div className="space-y-5">
        <section className="grid gap-3 sm:grid-cols-2">
          <Field label="Plan name" required><input className={inputCls} value={form.name} onChange={set('name')} /></Field>
          <Field label="Plan code" required hint="Unique, e.g. SILVER"><input className={inputCls} value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} /></Field>
          <Field label="Description" className="sm:col-span-2"><textarea className={inputCls} rows={2} value={form.description || ''} onChange={set('description')} /></Field>
          <Field label="Status">
            <select className={inputCls} value={form.status} onChange={set('status')}><option value="active">Active</option><option value="inactive">Inactive</option></select>
          </Field>
          <Field label="Support level">
            <select className={inputCls} value={form.supportLevel} onChange={set('supportLevel')}>{SUPPORT_LEVELS.map((s) => <option key={s} value={s}>{s}</option>)}</select>
          </Field>
        </section>

        <section>
          <h3 className="mb-2 text-sm font-semibold text-ink-strong">Pricing</h3>
          <div className="mb-3 flex gap-4 text-sm">
            <label className="flex items-center gap-2"><input type="radio" checked={form.billingBasis === 'per_student'} onChange={() => setForm({ ...form, billingBasis: 'per_student' })} /> Per student</label>
            <label className="flex items-center gap-2"><input type="radio" checked={form.billingBasis === 'flat'} onChange={() => setForm({ ...form, billingBasis: 'flat' })} /> Flat price</label>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <Field label="Per student / month (₹)"><input type="number" min="0" step="0.01" className={inputCls} value={form.perStudentMonthly} onChange={set('perStudentMonthly')} /></Field>
            <Field label="Per student / year (₹)"><input type="number" min="0" step="0.01" className={inputCls} value={form.perStudentAnnual} onChange={set('perStudentAnnual')} /></Field>
            <Field label="Minimum billable students"><input type="number" min="0" className={inputCls} value={form.minStudents} onChange={set('minStudents')} /></Field>
            <Field label="Monthly price (₹)"><input type="number" min="0" step="0.01" className={inputCls} value={form.monthlyPrice} onChange={set('monthlyPrice')} /></Field>
            <Field label="Quarterly price (₹)"><input type="number" min="0" step="0.01" className={inputCls} value={form.quarterlyPrice} onChange={set('quarterlyPrice')} /></Field>
            <Field label="Half-yearly price (₹)"><input type="number" min="0" step="0.01" className={inputCls} value={form.halfYearlyPrice} onChange={set('halfYearlyPrice')} /></Field>
            <Field label="Annual price (₹)"><input type="number" min="0" step="0.01" className={inputCls} value={form.annualPrice} onChange={set('annualPrice')} /></Field>
          </div>
          {form.billingBasis === 'per_student' && Number(form.perStudentMonthly) > 0 && (
            <p className="mt-2 text-xs text-ink-muted">
              Example: 500 active students × {money(form.perStudentMonthly)} = {money(Math.max(500, Number(form.minStudents || 0)) * Number(form.perStudentMonthly))}/month
            </p>
          )}
        </section>

        <section>
          <h3 className="mb-2 text-sm font-semibold text-ink-strong">Limits & terms</h3>
          <div className="grid gap-3 sm:grid-cols-4">
            <Field label="Max students"><input type="number" min="0" className={inputCls} value={form.studentLimit} onChange={set('studentLimit')} /></Field>
            <Field label="Max staff"><input type="number" min="0" className={inputCls} value={form.teacherLimit} onChange={set('teacherLimit')} /></Field>
            <Field label="Storage (GB)"><input type="number" min="0" className={inputCls} value={form.storageGb} onChange={set('storageGb')} /></Field>
            <Field label="Max branches"><input type="number" min="1" className={inputCls} value={form.maxBranches} onChange={set('maxBranches')} /></Field>
            <Field label="Trial (days)"><input type="number" min="0" className={inputCls} value={form.trialDays} onChange={set('trialDays')} /></Field>
            <Field label="Duration (months)"><input type="number" min="1" className={inputCls} value={form.durationMonths} onChange={set('durationMonths')} /></Field>
            <Field label="Grace period (days)"><input type="number" min="0" className={inputCls} value={form.graceDays} onChange={set('graceDays')} /></Field>
          </div>
        </section>

        <section>
          <h3 className="mb-1 text-sm font-semibold text-ink-strong">Modules</h3>
          <p className="mb-2 text-xs text-ink-muted">Included modules are on for every school on this plan. Excluded modules can never be enabled by the plan. Core modules are always on.</p>
          {Object.entries(grouped).map(([category, mods]) => (
            <div key={category} className="mb-3">
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-ink-muted">{category}</p>
              <div className="grid gap-1.5 sm:grid-cols-2">
                {mods.map((m) => {
                  const included = form.modules.includes(m.key);
                  const excluded = form.excludedModules.includes(m.key);
                  return (
                    <div key={m.key} className={cx('flex items-center justify-between gap-2 rounded-lg border px-3 py-1.5 text-sm', included ? 'border-success/40 bg-success-50' : excluded ? 'border-danger/30 bg-danger-50' : 'border-line')}>
                      <span className="truncate">{m.name}</span>
                      <span className="flex shrink-0 gap-1">
                        <button type="button" onClick={() => toggleModule(m.key)} className={cx('rounded px-2 py-0.5 text-xs', included ? 'bg-success text-white' : 'bg-surface-sunken text-ink-soft')} aria-pressed={included} aria-label={`Include ${m.name}`}>Include</button>
                        <button type="button" onClick={() => toggleModule(m.key, 'excludedModules')} className={cx('rounded px-2 py-0.5 text-xs', excluded ? 'bg-danger text-white' : 'bg-surface-sunken text-ink-soft')} aria-pressed={excluded} aria-label={`Exclude ${m.name}`}>Exclude</button>
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          ))}
        </section>

        <section>
          <h3 className="mb-2 text-sm font-semibold text-ink-strong">Custom features</h3>
          <div className="mb-2 flex flex-wrap gap-1.5">
            {form.customFeatures.map((f) => (
              <Badge key={f} tone="purple">{f} <button type="button" className="ml-1" aria-label={`Remove ${f}`} onClick={() => setForm({ ...form, customFeatures: form.customFeatures.filter((x) => x !== f) })}>×</button></Badge>
            ))}
          </div>
          <div className="flex gap-2">
            <input className={inputCls} value={feature} onChange={(e) => setFeature(e.target.value)} placeholder="e.g. Dedicated account manager" onKeyDown={(e) => { if (e.key === 'Enter' && feature.trim()) { e.preventDefault(); setForm({ ...form, customFeatures: [...new Set([...form.customFeatures, feature.trim()])] }); setFeature(''); } }} />
            <Button variant="secondary" onClick={() => { if (feature.trim()) { setForm({ ...form, customFeatures: [...new Set([...form.customFeatures, feature.trim()])] }); setFeature(''); } }}>Add</Button>
          </div>
        </section>

        {plan && (
          <Field label={priceChange ? 'Reason for the price change' : 'Change note'} required={priceChange} hint="Stored with the new version and in the audit log.">
            <input className={inputCls} value={form.changeNote} onChange={set('changeNote')} />
          </Field>
        )}
      </div>
    </Drawer>
  );
}

function VersionsDrawer({ plan, onClose }) {
  const versions = usePlatformQuery(['plan-versions', plan?.id], `/platform/plans/${plan?.id}/versions`, undefined, Boolean(plan));
  return (
    <Drawer open={Boolean(plan)} title={`${plan?.name || ''} — version history`} onClose={onClose} size="lg">
      {versions.isLoading ? <Spinner /> : versions.error ? <ErrorState error={versions.error} /> : (
        <ol className="space-y-3">
          {(versions.data || []).slice().sort((a, b) => b.version - a.version).map((v) => {
            const s = v.snapshot || {};
            return (
              <li key={v.id} className="rounded-xl border border-line p-3 text-sm">
                <div className="flex items-center justify-between"><Badge tone="blue">v{v.version}</Badge><span className="text-xs text-ink-muted">{formatWhen(v.createdAt)}</span></div>
                {v.changeNote && <p className="mt-1 text-ink-body">{v.changeNote}</p>}
                <p className="mt-1 text-xs text-ink-muted">
                  {s.billingBasis === 'per_student' ? `${money(s.perStudent?.monthly)}/student/month` : `${money(s.prices?.monthly)}/month`} · {s.limits?.maxStudents ?? '∞'} students · {s.limits?.maxStaff ?? '∞'} staff · {(s.modules || []).length} modules
                </p>
              </li>
            );
          })}
        </ol>
      )}
    </Drawer>
  );
}

function SchoolsDrawer({ plan, onClose }) {
  const schools = usePlatformQuery(['plan-schools', plan?.id], `/platform/plans/${plan?.id}/schools`, undefined, Boolean(plan));
  const [reason, setReason] = useState('');
  const [selected, setSelected] = useState([]);
  const current = plan?.version ?? plan?.currentVersion;
  const outdated = (schools.data || []).filter((s) => s.version !== current);
  const apply = usePlatformMutation(
    () => api.post(`/platform/plans/${plan.id}/apply-version`, { reason, ...(selected.length ? { schoolIds: selected } : {}) }),
    { success: (res) => `${res?.data?.updated ?? 0} school(s) moved to v${current}`, onSuccess: () => { setReason(''); setSelected([]); } },
  );
  return (
    <Drawer open={Boolean(plan)} title={`Schools on ${plan?.name || ''}`} onClose={onClose} size="lg">
      {schools.isLoading ? <Spinner /> : schools.error ? <ErrorState error={schools.error} /> : (schools.data || []).length === 0 ? <EmptyState title="No school uses this plan" /> : (
        <div className="space-y-4">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-line text-left text-xs text-ink-muted"><th className="py-1" /><th>School</th><th>Version</th><th>Status</th><th>Expires</th></tr></thead>
            <tbody>
              {schools.data.map((s) => (
                <tr key={s.schoolId} className="border-b border-line">
                  <td className="py-1.5">{s.version !== current && <input type="checkbox" aria-label={`Select ${s.name}`} checked={selected.includes(s.schoolId)} onChange={(e) => setSelected(e.target.checked ? [...selected, s.schoolId] : selected.filter((x) => x !== s.schoolId))} />}</td>
                  <td><Link to={`/app/schools/${s.schoolId}`} className="hover:text-primary">{s.name}</Link></td>
                  <td>{s.version === current ? <Badge tone="green">v{s.version}</Badge> : <Badge tone="amber">v{s.version ?? '—'}</Badge>}</td>
                  <td><StatusPill status={s.status} map={STATUS_MAP} label={statusLabel(s.status)} /></td>
                  <td className="text-xs">{formatDate(s.endDate)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {outdated.length > 0 && (
            <div className="rounded-xl border border-warning/40 bg-warning-50 p-3">
              <p className="mb-2 text-sm text-warning-700">{outdated.length} school(s) are on an older version. Applying v{current} updates their modules and limits{selected.length ? ` (${selected.length} selected)` : ' (all outdated)'}.</p>
              <div className="flex flex-wrap gap-2">
                <input className={cx(inputCls, 'flex-1')} placeholder="Reason (required)" value={reason} onChange={(e) => setReason(e.target.value)} aria-label="Reason" />
                <Button onClick={() => apply.mutate()} loading={apply.isPending} disabled={!reason.trim()}><GitBranch size={14} /> Apply v{current}</Button>
              </div>
            </div>
          )}
        </div>
      )}
    </Drawer>
  );
}

function ComparisonTable({ plans, catalogue }) {
  const rows = [
    ['Billing basis', (p) => (p.billingBasis === 'per_student' ? 'Per student' : 'Flat')],
    ['Per student / month', (p) => money(p.perStudentMonthly)],
    ['Per student / year', (p) => money(p.perStudentAnnual)],
    ['Monthly', (p) => money(p.monthlyPrice)],
    ['Quarterly', (p) => money(p.quarterlyPrice)],
    ['Half-yearly', (p) => money(p.halfYearlyPrice)],
    ['Annual', (p) => money(p.annualPrice)],
    ['Min students', (p) => p.minStudents ?? '—'],
    ['Max students', (p) => p.studentLimit ?? '∞'],
    ['Max staff', (p) => p.teacherLimit ?? '∞'],
    ['Storage', (p) => `${p.storageGb ?? '—'} GB`],
    ['Branches', (p) => p.maxBranches ?? '—'],
    ['Trial / grace', (p) => `${p.trialDays ?? 0}d / ${p.graceDays ?? 0}d`],
    ['Support', (p) => p.supportLevel || '—'],
    ['Schools', (p) => p.schoolCount ?? 0],
  ];
  return (
    <div className="overflow-x-auto rounded-card border border-line bg-white">
      <table className="w-full min-w-[640px] text-sm">
        <thead>
          <tr className="border-b border-line bg-surface-subtle">
            <th className="px-3 py-2 text-left text-xs text-ink-muted">Feature</th>
            {plans.map((p) => <th key={p.id} className="px-3 py-2 text-left">{p.name} <span className="text-xs font-normal text-ink-muted">v{p.version ?? p.currentVersion ?? 1}</span></th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map(([label, get]) => (
            <tr key={label} className="border-b border-line"><td className="px-3 py-1.5 text-ink-muted">{label}</td>{plans.map((p) => <td key={p.id} className="px-3 py-1.5">{get(p)}</td>)}</tr>
          ))}
          {catalogue.filter((m) => !m.isCore).map((m) => (
            <tr key={m.key} className="border-b border-line last:border-0">
              <td className="px-3 py-1.5 text-ink-muted">{m.name}</td>
              {plans.map((p) => <td key={p.id} className="px-3 py-1.5">{(p.modules || []).includes(m.key) ? <span className="text-success-700">✓</span> : <span className="text-ink-faint">—</span>}</td>)}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function PlanManagementPage() {
  const { can } = usePlatformAccess();
  const notify = useNotify();
  const [includeArchived, setIncludeArchived] = useState(false);
  const [view, setView] = useState('cards');
  const plans = usePlatformQuery('plans', '/platform/plans', includeArchived ? { includeArchived: true } : undefined);
  const catalogue = usePlatformQuery('modules', '/platform/modules');
  const [editing, setEditing] = useState(null); // plan | 'new'
  const [versionsOf, setVersionsOf] = useState(null);
  const [schoolsOf, setSchoolsOf] = useState(null);
  const [duplicating, setDuplicating] = useState(null);
  const [dup, setDup] = useState({ name: '', code: '' });
  const [archiving, setArchiving] = useState(null);

  const setStatus = usePlatformMutation(
    ({ plan, status, force }) => api.post(`/platform/plans/${plan.id}/status`, { status, ...(force ? { force: true } : {}) }),
    {
      success: (_d, v) => `${v.plan.name} is now ${v.status}`,
      onError: (err, v) => {
        if (errorCode(err) === 'PLAN_IN_USE' && !v.force) { setArchiving(v.plan); return true; }
        notify.error(errorMessage(err));
        return true;
      },
    },
  );
  const duplicate = usePlatformMutation(
    () => api.post(`/platform/plans/${duplicating.id}/duplicate`, dup),
    { success: 'Plan duplicated (inactive until you activate it)', onSuccess: () => setDuplicating(null) },
  );

  const list = Array.isArray(plans.data) ? plans.data : [];
  const mods = modulesOf(catalogue.data);

  return (
    <div>
      <ConsoleHeader
        theme="violet"
        icon={LayoutTemplate}
        title="Plan Management"
        subtitle="Versioned subscription plans — pricing, limits and modules"
        crumbs={[{ label: 'Home', to: '/app' }, { label: 'Plans' }]}
        loading={plans.isLoading}
        stats={[
          { label: 'Plans', value: list.length },
          { label: 'Active', value: list.filter((p) => p.status === 'active').length },
          { label: 'Subscribed schools', value: list.reduce((s, p) => s + Number(p.schoolCount || 0), 0) },
        ]}
        actions={(
          <>
            <button type="button" className={consoleBtn.ghost} onClick={() => setView(view === 'cards' ? 'compare' : 'cards')}><Table2 size={16} /> {view === 'cards' ? 'Compare plans' : 'Plan cards'}</button>
            {can('plans.manage') && <button type="button" className={consoleBtn.solid} onClick={() => setEditing('new')}><Plus size={16} /> Create plan</button>}
          </>
        )}
      />
      <label className="mb-4 flex items-center gap-2 text-sm text-ink-muted"><input type="checkbox" checked={includeArchived} onChange={(e) => setIncludeArchived(e.target.checked)} /> Show archived plans</label>

      {plans.isLoading ? <Spinner /> : plans.error ? <ErrorState error={plans.error} onRetry={() => plans.refetch()} /> : list.length === 0 ? (
        <EmptyState title="No plans yet" description="Create your first subscription plan." action={<Button onClick={() => setEditing('new')}><Plus size={14} /> Create plan</Button>} />
      ) : view === 'compare' ? <ComparisonTable plans={list} catalogue={mods} /> : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {list.map((p) => (
            <Card key={p.id} className={cx(p.status !== 'active' && 'opacity-80')}>
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h2 className="text-lg font-bold text-ink-strong">{p.name}</h2>
                  <p className="text-xs text-ink-muted">{p.code} · v{p.version ?? p.currentVersion ?? 1}</p>
                </div>
                <StatusPill status={p.status} map={STATUS_MAP} label={statusLabel(p.status)} />
              </div>
              {p.description && <p className="mt-2 text-sm text-ink-soft">{p.description}</p>}
              <p className="mt-3 text-2xl font-bold text-primary">
                {p.billingBasis === 'per_student' ? <>{money(p.perStudentMonthly)}<span className="text-sm font-normal text-ink-muted">/student/month</span></> : <>{money(p.monthlyPrice)}<span className="text-sm font-normal text-ink-muted">/month</span></>}
              </p>
              <ul className="mt-2 space-y-0.5 text-xs text-ink-muted">
                <li>Up to {p.studentLimit ?? '∞'} students · {p.teacherLimit ?? '∞'} staff</li>
                <li>{p.storageGb ?? '—'} GB storage · {p.maxBranches ?? 1} branch(es) · {p.supportLevel || 'standard'} support</li>
                <li>{(p.modules || []).length} modules · trial {p.trialDays ?? 0}d · grace {p.graceDays ?? 0}d</li>
              </ul>
              <div className="mt-3 flex flex-wrap gap-1">{(p.modules || []).slice(0, 8).map((k) => <Badge key={k} tone="green">{mods.find((m) => m.key === k)?.name || k}</Badge>)}{(p.modules || []).length > 8 && <Badge>+{p.modules.length - 8}</Badge>}</div>
              <div className="mt-4 flex flex-wrap gap-1.5 border-t border-line pt-3">
                {(can('plans.manage') || can('plans.pricing')) && <Button size="sm" variant="secondary" onClick={() => setEditing(p)}><Pencil size={13} /> Edit</Button>}
                {can('plans.manage') && <Button size="sm" variant="ghost" onClick={() => { setDup({ name: `${p.name} Copy`, code: `${p.code || 'PLAN'}_COPY` }); setDuplicating(p); }}><Copy size={13} /> Duplicate</Button>}
                <Button size="sm" variant="ghost" onClick={() => setVersionsOf(p)}><History size={13} /> Versions</Button>
                <Button size="sm" variant="ghost" onClick={() => setSchoolsOf(p)}><Users size={13} /> {p.schoolCount ?? 0} schools</Button>
                {can('plans.manage') && p.status !== 'archived' && <Button size="sm" variant="ghost" onClick={() => setStatus.mutate({ plan: p, status: p.status === 'active' ? 'inactive' : 'active' })}><Power size={13} /> {p.status === 'active' ? 'Deactivate' : 'Activate'}</Button>}
                {can('plans.manage') && (p.status !== 'archived'
                  ? <Button size="sm" variant="ghost" onClick={() => setStatus.mutate({ plan: p, status: 'archived' })}><Archive size={13} /> Archive</Button>
                  : <Button size="sm" variant="ghost" onClick={() => setStatus.mutate({ plan: p, status: 'inactive' })}>Restore</Button>)}
              </div>
            </Card>
          ))}
        </div>
      )}

      <PlanEditor open={Boolean(editing)} plan={editing === 'new' ? null : editing} catalogue={mods} onClose={() => setEditing(null)} />
      <VersionsDrawer plan={versionsOf} onClose={() => setVersionsOf(null)} />
      <SchoolsDrawer plan={schoolsOf} onClose={() => setSchoolsOf(null)} />

      <Modal
        open={Boolean(duplicating)}
        title={`Duplicate ${duplicating?.name || ''}`}
        onClose={() => setDuplicating(null)}
        footer={<><Button variant="secondary" onClick={() => setDuplicating(null)}>Cancel</Button><Button onClick={() => duplicate.mutate()} loading={duplicate.isPending} disabled={!dup.name.trim() || !dup.code.trim()}>Duplicate</Button></>}
      >
        <div className="space-y-3">
          <Field label="New plan name" required><input className={inputCls} value={dup.name} onChange={(e) => setDup({ ...dup, name: e.target.value })} /></Field>
          <Field label="New plan code" required><input className={inputCls} value={dup.code} onChange={(e) => setDup({ ...dup, code: e.target.value.toUpperCase() })} /></Field>
        </div>
      </Modal>

      <Modal
        open={Boolean(archiving)}
        title={`Archive ${archiving?.name || ''}?`}
        onClose={() => setArchiving(null)}
        footer={<><Button variant="secondary" onClick={() => setArchiving(null)}>Cancel</Button><Button variant="danger" onClick={() => { setStatus.mutate({ plan: archiving, status: 'archived', force: true }); setArchiving(null); }}>Archive anyway</Button></>}
      >
        <p className="text-sm text-ink-soft">Schools still have active subscriptions on this plan. Archiving hides it from new assignments; existing schools keep their frozen entitlement.</p>
      </Modal>
    </div>
  );
}
