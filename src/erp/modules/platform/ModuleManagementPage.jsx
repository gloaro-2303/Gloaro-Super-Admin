import { Fragment, useEffect, useMemo, useState } from 'react';
import {
  Blocks, Lock, Pencil, Plus, RefreshCw, RotateCcw, Trash2,
} from 'lucide-react';
import { api } from '../../api';
import {
  Badge, Button, ConfirmDialog, EmptyState, ErrorState, Modal, Spinner, Tabs, cx,
} from '../../components/ui';
import { modulesOf, usePlatformAccess, usePlatformQuery } from './lib';
import { ConsoleHeader, consoleBtn, countWhere } from './ui';
import {
  Field, ModuleMatrix, PrivilegedActionDialog, inputCls, moduleState, usePlatformMutation,
} from './components';
import { SchoolPicker } from './SchoolPicker'; // F1

/*
 * Module registry (§5): catalogue CRUD with web / mobile / API access flags and dependencies,
 * "sync from code" (registers code modules missing from the DB), the plan × module matrix and
 * per-school overrides.
 */

const BLANK = {
  key: '', name: '', description: '', category: 'General', icon: '', apiPrefixes: '', uiPrefixes: '', sortOrder: 100,
  isActive: true, webAccess: true, mobileAccess: true, apiAccess: true, defaultEnabled: false, dependencies: [], eligiblePlans: [],
};
const splitList = (text) => String(text || '').split(/[\s,]+/).map((s) => s.trim()).filter(Boolean);

function ModuleForm({ initial, modules, plans, onClose }) {
  const [form, setForm] = useState(BLANK);
  useEffect(() => {
    setForm(initial ? {
      ...BLANK, ...initial, description: initial.description || '', icon: initial.icon || '', apiPrefixes: (initial.apiPrefixes || []).join(', '), uiPrefixes: (initial.uiPrefixes || []).join(', '), dependencies: initial.dependencies || [], eligiblePlans: initial.eligiblePlans || [],
    } : BLANK);
  }, [initial]);
  const save = usePlatformMutation(
    () => {
      const body = {
        name: form.name, description: form.description || null, category: form.category || 'General', icon: form.icon || null,
        apiPrefixes: splitList(form.apiPrefixes), uiPrefixes: splitList(form.uiPrefixes), sortOrder: Number(form.sortOrder) || 100,
        isActive: form.isActive, webAccess: form.webAccess, mobileAccess: form.mobileAccess, apiAccess: form.apiAccess,
        defaultEnabled: form.defaultEnabled, dependencies: form.dependencies, eligiblePlans: form.eligiblePlans,
      };
      return initial ? api.patch(`/platform/modules/${initial.id}`, body) : api.post('/platform/modules', { ...body, key: form.key });
    },
    { success: initial ? 'Module updated' : 'Module added', onSuccess: onClose },
  );
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const toggleIn = (list, value) => setForm((f) => ({ ...f, [list]: f[list].includes(value) ? f[list].filter((v) => v !== value) : [...f[list], value] }));

  return (
    <Modal
      open
      size="lg"
      title={initial ? `Edit ${initial.name}` : 'Add module'}
      onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={() => save.mutate()} loading={save.isPending} disabled={!form.name.trim() || (!initial && !/^[a-z0-9-]{2,40}$/.test(form.key))}>Save</Button></>}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Module code" required hint="lowercase, digits and -"><input className={inputCls} value={form.key} disabled={Boolean(initial)} onChange={set('key')} /></Field>
        <Field label="Name" required><input className={inputCls} value={form.name} onChange={set('name')} /></Field>
        <Field label="Category"><input className={inputCls} value={form.category} onChange={set('category')} /></Field>
        <Field label="Icon (lucide name)"><input className={inputCls} value={form.icon} onChange={set('icon')} placeholder="BookOpen" /></Field>
        <Field label="Description" className="sm:col-span-2"><textarea className={inputCls} rows={2} value={form.description} onChange={set('description')} /></Field>
        <Field label="API prefixes" hint="e.g. /library, /library-books"><input className={inputCls} value={form.apiPrefixes} onChange={set('apiPrefixes')} /></Field>
        <Field label="Screen prefixes" hint="e.g. /app/library"><input className={inputCls} value={form.uiPrefixes} onChange={set('uiPrefixes')} /></Field>
        <Field label="Sort order"><input type="number" className={inputCls} value={form.sortOrder} onChange={set('sortOrder')} /></Field>
        <div className="grid grid-cols-2 gap-2 text-sm sm:col-span-2 sm:grid-cols-5">
          {[['isActive', 'Active'], ['webAccess', 'Web access'], ['mobileAccess', 'Mobile access'], ['apiAccess', 'API access'], ['defaultEnabled', 'On by default']].map(([k, label]) => (
            <label key={k} className="flex items-center gap-2"><input type="checkbox" checked={Boolean(form[k])} onChange={set(k)} /> {label}</label>
          ))}
        </div>
        <Field label="Depends on" className="sm:col-span-2">
          <div className="flex flex-wrap gap-1.5">
            {modules.filter((m) => m.key !== form.key).map((m) => (
              <button key={m.key} type="button" onClick={() => toggleIn('dependencies', m.key)} className={cx('rounded-full border px-2.5 py-0.5 text-xs', form.dependencies.includes(m.key) ? 'border-primary bg-primary text-white' : 'border-line text-ink-soft')}>{m.name}</button>
            ))}
          </div>
        </Field>
        <Field label="Eligible plans" hint="Empty means any plan may include it" className="sm:col-span-2">
          <div className="flex flex-wrap gap-1.5">
            {plans.map((p) => (
              <button key={p.id} type="button" onClick={() => toggleIn('eligiblePlans', p.id)} className={cx('rounded-full border px-2.5 py-0.5 text-xs', form.eligiblePlans.includes(p.id) ? 'border-primary bg-primary text-white' : 'border-line text-ink-soft')}>{p.name}</button>
            ))}
          </div>
        </Field>
      </div>
    </Modal>
  );
}

function RegistryTab({ modules, plans }) {
  const [editing, setEditing] = useState(null);
  const [removing, setRemoving] = useState(null);
  const remove = usePlatformMutation((id) => api.delete(`/platform/modules/${id}`), { success: 'Module removed', onSuccess: () => setRemoving(null) });
  const toggle = usePlatformMutation((m) => api.patch(`/platform/modules/${m.id}`, { isActive: !m.isActive }), { success: (_d, m) => `${m.name} ${m.isActive ? 'deactivated' : 'activated'}` });
  return (
    <div className="overflow-x-auto rounded-card border border-line bg-white shadow-card">
      <table className="w-full min-w-[860px] text-sm">
        <thead>
          <tr className="border-b border-line bg-surface-subtle text-left text-xs text-ink-muted">
            <th className="px-3 py-2">Module</th><th className="px-3 py-2">Category</th><th className="px-3 py-2">Access</th><th className="px-3 py-2">Depends on</th><th className="px-3 py-2">Usage</th><th className="px-3 py-2">Status</th><th className="px-3 py-2" />
          </tr>
        </thead>
        <tbody>
          {modules.map((m) => (
            <tr key={m.key} className="border-b border-line last:border-0">
              <td className="px-3 py-2">
                <p className="font-medium text-ink-strong">{m.isCore && <Lock size={12} className="mr-1 inline text-ink-muted" aria-label="Core" />}{m.name}</p>
                <p className="text-xs text-ink-muted">{m.key}{m.source === 'code' ? ' · from code' : ''}</p>
              </td>
              <td className="px-3 py-2">{m.category}</td>
              <td className="px-3 py-2 text-xs">
                {[['Web', m.webAccess], ['Mobile', m.mobileAccess], ['API', m.apiAccess]].map(([l, on]) => <Badge key={l} tone={on !== false ? 'green' : 'gray'} className="mr-1">{l}</Badge>)}
              </td>
              <td className="px-3 py-2 text-xs text-ink-muted">{(m.dependencies || []).join(', ') || '—'}</td>
              <td className="px-3 py-2 text-xs text-ink-muted">{m.planCount ?? '—'} plans · {m.schoolCount ?? '—'} schools</td>
              <td className="px-3 py-2">{m.isActive ? <Badge tone="green">Active</Badge> : <Badge tone="gray">Inactive</Badge>}</td>
              <td className="px-3 py-2 text-right">
                <div className="flex justify-end gap-1">
                  <Button size="sm" variant="ghost" onClick={() => setEditing(m)} aria-label={`Edit ${m.name}`}><Pencil size={14} /></Button>
                  {!m.isCore && <Button size="sm" variant="ghost" onClick={() => toggle.mutate(m)}>{m.isActive ? 'Deactivate' : 'Activate'}</Button>}
                  {!m.isCore && <Button size="sm" variant="ghost" onClick={() => setRemoving(m)} aria-label={`Remove ${m.name}`}><Trash2 size={14} /></Button>}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {editing && <ModuleForm initial={editing} modules={modules} plans={plans} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={Boolean(removing)}
        title={`Remove ${removing?.name || ''}?`}
        message="The module is removed from the catalogue and from every plan. Schools lose access immediately."
        tone="danger"
        confirmLabel="Remove"
        busy={remove.isPending}
        onConfirm={() => remove.mutate(removing.id)}
        onClose={() => setRemoving(null)}
      />
    </div>
  );
}

function PlanMatrixTab({ modules, plans }) {
  const toggle = usePlatformMutation(
    ({ plan, key, on }) => (on ? api.put(`/platform/plans/${plan.id}/modules/${key}`) : api.delete(`/platform/plans/${plan.id}/modules/${key}`)),
    { success: 'Plan updated — new version created. Use "Apply version" on the plan to move schools.' },
  );
  const groups = useMemo(() => {
    const map = new Map();
    modules.forEach((m) => { if (!map.has(m.category)) map.set(m.category, []); map.get(m.category).push(m); });
    return [...map.entries()];
  }, [modules]);
  if (!plans.length) return <EmptyState title="No plans" description="Create a plan first." />;
  return (
    <div className="overflow-x-auto rounded-card border border-line bg-white shadow-card">
      <table className="w-full min-w-[640px] text-sm">
        <thead>
          <tr className="border-b border-line bg-surface-subtle text-left text-xs text-ink-muted">
            <th className="px-3 py-2">Module</th>
            {plans.map((p) => <th key={p.id} className="px-3 py-2 text-center">{p.name}</th>)}
          </tr>
        </thead>
        <tbody>
          {groups.map(([category, mods]) => (
            <Fragment key={category}>
              <tr><td colSpan={plans.length + 1} className="bg-surface-subtle/50 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-ink-muted">{category}</td></tr>
              {mods.map((m) => (
                <tr key={m.key} className="border-b border-line">
                  <td className="px-3 py-1.5">{m.name}</td>
                  {plans.map((p) => {
                    const on = m.isCore || (p.modules || []).includes(m.key);
                    return (
                      <td key={p.id} className="px-3 py-1.5 text-center">
                        <input
                          type="checkbox"
                          checked={on}
                          disabled={m.isCore || toggle.isPending}
                          aria-label={`${m.name} in ${p.name}`}
                          onChange={() => toggle.mutate({ plan: p, key: m.key, on: !on })}
                        />
                      </td>
                    );
                  })}
                </tr>
              ))}
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SchoolOverridesTab() {
  const { can } = usePlatformAccess();
  const [schoolId, setSchoolId] = useState('');
  const [resetOpen, setResetOpen] = useState(false);
  const access = usePlatformQuery(['school-modules', schoolId], `/platform/schools/${schoolId}/modules`, undefined, Boolean(schoolId));
  const patch = usePlatformMutation((changes) => api.patch(`/platform/schools/${schoolId}/modules`, { changes }), { success: 'Module access updated' });
  const reset = usePlatformMutation(({ reason }) => api.post(`/platform/schools/${schoolId}/modules/reset`, { reason }), { success: 'Reset to plan defaults', onError: () => true });
  const modules = access.data?.modules || [];
  const customised = modules.filter((m) => moduleState(m).customised).length;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-end gap-3">
        <Field label="School" className="min-w-[260px]">
          <SchoolPicker value={schoolId} onChange={setSchoolId} />
        </Field>
        {schoolId && <Button variant="secondary" disabled={!customised} onClick={() => setResetOpen(true)}><RotateCcw size={14} /> Reset to plan defaults</Button>}
      </div>
      {!schoolId ? <EmptyState title="Pick a school to see its module matrix" /> : access.isLoading ? <Spinner /> : access.error ? <ErrorState error={access.error} /> : (
        <ModuleMatrix modules={modules} busy={patch.isPending} readOnly={!can('modules.override')} onChange={(changes) => patch.mutate(changes)} />
      )}
      <PrivilegedActionDialog open={resetOpen} title="Reset to plan defaults?" message={`Deletes ${customised} override(s) for this school.`} confirmLabel="Reset" onClose={() => setResetOpen(false)} onConfirm={({ reason }) => reset.mutateAsync({ reason })} />
    </div>
  );
}

export function ModuleManagementPage() {
  const { can } = usePlatformAccess();
  const query = usePlatformQuery('modules', '/platform/modules');
  const plansQuery = usePlatformQuery('plans', '/platform/plans');
  const [creating, setCreating] = useState(false);
  const sync = usePlatformMutation(() => api.post('/platform/modules/sync'), {
    success: (res) => (res?.data?.added?.length ? `Registered ${res.data.added.length} module(s): ${res.data.added.join(', ')}` : 'Catalogue already up to date'),
  });
  const modules = modulesOf(query.data);
  const plans = Array.isArray(plansQuery.data) ? plansQuery.data : (query.data?.plans || []);

  return (
    <div>
      <ConsoleHeader
        theme="indigo"
        icon={Blocks}
        title="Module Management"
        subtitle="Module registry, plan defaults and per-school overrides. Enforced on web, mobile and the API."
        crumbs={[{ label: 'Home', to: '/app' }, { label: 'Plan Management', to: '/app/plans' }, { label: 'Modules' }]}
        loading={query.isLoading}
        stats={[
          { label: 'Modules', value: modules.length },
          { label: 'Core (always on)', value: countWhere(modules, (m) => m.isCore) },
          { label: 'Inactive', value: countWhere(modules, (m) => !m.isActive) },
          { label: 'Plans', value: plans.length },
        ]}
        actions={can('modules.manage') && (
          <>
            <button type="button" className={consoleBtn.ghost} onClick={() => sync.mutate()} disabled={sync.isPending}><RefreshCw size={16} /> Sync from code</button>
            <button type="button" className={consoleBtn.solid} onClick={() => setCreating(true)}><Plus size={16} /> Add module</button>
          </>
        )}
      />
      {query.isLoading ? <Spinner /> : query.error ? <ErrorState error={query.error} onRetry={() => query.refetch()} /> : (
        <Tabs tabs={[{ key: 'registry', label: 'Registry', badge: modules.length }, { key: 'plans', label: 'Plans × Modules' }, { key: 'schools', label: 'School overrides' }]}>
          {(active) => (
            <>
              {active === 'registry' && <RegistryTab modules={modules} plans={plans} />}
              {active === 'plans' && <PlanMatrixTab modules={modules} plans={plans} />}
              {active === 'schools' && <SchoolOverridesTab />}
            </>
          )}
        </Tabs>
      )}
      {creating && <ModuleForm modules={modules} plans={plans} onClose={() => setCreating(false)} />}
    </div>
  );
}
