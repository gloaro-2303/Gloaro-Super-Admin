import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CalendarPlus, Download, GitCompare, Layers, MessageSquare, PauseCircle, PlayCircle, X } from 'lucide-react';
import { api, errorMessage } from '../../../api';
import { Button, Modal, useNotify } from '../../../components/ui';
import { Field, PrivilegedActionDialog, inputCls, usePlatformMutation } from '../components';
import { MAX_COMPARE } from './SchoolComparePage';
import { SavedViews as ServerSavedViews } from '../views/SavedViews'; // D2

/*
 * All Schools list helpers (C4): row selection, bulk actions (POST /platform/console/schools/bulk),
 * server CSV export (GET /platform/console/schools/export) and saved filter views (per browser).
 */

// ------------------------------------------------------------------ saved views

const VIEWS_KEY = 'edusphere.platform.schoolViews';

export function loadViews() {
  try {
    const raw = JSON.parse(localStorage.getItem(VIEWS_KEY) || '[]');
    return Array.isArray(raw) ? raw.filter((v) => v && v.name && v.filters) : [];
  } catch { return []; }
}

export function saveView(views, name, filters) {
  const clean = Object.fromEntries(Object.entries(filters || {}).filter(([, v]) => v));
  const next = [...views.filter((v) => v.name !== name), { name, filters: clean }].slice(-12);
  try { localStorage.setItem(VIEWS_KEY, JSON.stringify(next)); } catch { /* storage unavailable */ }
  return next;
}

export function deleteView(views, name) {
  const next = views.filter((v) => v.name !== name);
  try { localStorage.setItem(VIEWS_KEY, JSON.stringify(next)); } catch { /* storage unavailable */ }
  return next;
}

// ---- D2 BEGIN: saved views are per account on the server now; the helpers above stay only to
// read views saved in this browser before, which SavedViews imports once and then removes.
export function SavedViews({ filters, onApply }) {
  return <ServerSavedViews scope="schools" filters={filters} onApply={onApply} legacyKey={VIEWS_KEY} />;
}
// ---- D2 END ----

// ------------------------------------------------------------------ CSV export

export function useSchoolsExport() {
  const notify = useNotify();
  const [busy, setBusy] = useState(false);
  const run = async (params) => {
    setBusy(true);
    try {
      const res = await api.get('/platform/console/schools/export', { params, responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href = url;
      a.download = `schools-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (error) {
      notify.error(errorMessage(error));
    } finally {
      setBusy(false);
    }
  };
  return { run, busy };
}

export function ExportCsvButton({ params, className }) {
  const { run, busy } = useSchoolsExport();
  return (
    <button type="button" className={className} onClick={() => run(params)} disabled={busy}>
      <Download size={16} aria-hidden="true" /> {busy ? 'Exporting…' : 'Export CSV'}
    </button>
  );
}

// ------------------------------------------------------------------ selection column

export function selectionColumn(rows, selected, setSelected) {
  const ids = rows.map((r) => r.id);
  const all = ids.length > 0 && ids.every((id) => selected.has(id));
  const toggleAll = () => {
    const next = new Set(selected);
    if (all) ids.forEach((id) => next.delete(id)); else ids.forEach((id) => next.add(id));
    setSelected(next);
  };
  return {
    key: '__select',
    header: <input type="checkbox" aria-label="Select all schools on this page" checked={all} onChange={toggleAll} onClick={(e) => e.stopPropagation()} className="h-4 w-4" />,
    exportValue: () => '',
    render: (row) => (
      <input
        type="checkbox"
        aria-label={`Select ${row.name}`}
        className="h-4 w-4"
        checked={selected.has(row.id)}
        onClick={(e) => e.stopPropagation()}
        onChange={() => {
          const next = new Set(selected);
          if (next.has(row.id)) next.delete(row.id); else next.add(row.id);
          setSelected(next);
        }}
      />
    ),
  };
}

// ------------------------------------------------------------------ bulk bar

/** Body for POST /platform/console/schools/bulk (pure, unit-tested). */
export function bulkPayload(action, ids, form = {}) {
  const base = { action, schoolIds: [...ids], reason: form.reason, confirm: true };
  if (form.mfaCode) base.mfaCode = form.mfaCode;
  if (action === 'assign_plan') return { ...base, planId: form.planId, billingCycle: form.billingCycle || 'annual' };
  if (action === 'extend') return { ...base, months: Number(form.months) || undefined };
  if (action === 'message') return { ...base, title: form.title, body: form.body, audience: form.audience || 'admins' };
  if (action === 'suspend') return { ...base, confirmText: `SUSPEND ${ids.length}` };
  return base;
}

function summarise(data) {
  if (!data) return 'Done';
  const failed = (data.results || []).filter((r) => !r.ok);
  return failed.length ? `${data.succeeded}/${data.total} succeeded — ${failed.length} failed (${failed[0].message})` : `${data.succeeded}/${data.total} succeeded`;
}

export function BulkActionsBar({ selected, onClear, plans = [], can = () => true }) {
  const navigate = useNavigate();
  const ids = [...selected];
  const [dialog, setDialog] = useState(null); // 'assign_plan' | 'extend' | 'message' | 'suspend' | 'reactivate'
  const [form, setForm] = useState({ reason: '', planId: '', billingCycle: 'annual', months: 1, title: '', body: '', audience: 'admins' });
  const notify = useNotify();
  const bulk = usePlatformMutation(
    (vars) => api.post('/platform/console/schools/bulk', bulkPayload(vars.action, ids, vars)),
    {
      success: (res) => summarise(res?.data),
      onSuccess: (res) => { if ((res?.data?.failed || 0) === 0) onClear(); setDialog(null); },
      onError: () => true,
    },
  );
  if (!ids.length) return null;
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const submitForm = async () => {
    try { await bulk.mutateAsync({ action: dialog, ...form }); } catch (error) { notify.error(errorMessage(error)); }
  };

  const formValid = form.reason.trim().length >= 3 && (
    dialog === 'assign_plan' ? Boolean(form.planId)
      : dialog === 'extend' ? Number(form.months) > 0
        : dialog === 'message' ? form.title.trim() && form.body.trim() : true);

  const btn = 'inline-flex items-center gap-1.5 rounded-lg border border-line bg-white px-2.5 py-1.5 text-xs font-semibold text-ink-strong hover:bg-surface-subtle disabled:opacity-50';
  return (
    <div className="sticky top-0 z-10 mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-primary-200 bg-primary-50 px-3 py-2" role="region" aria-label="Bulk actions">
      <span className="text-sm font-semibold text-primary-700">{ids.length} selected</span>
      {can('subscriptions.manage') && <button type="button" className={btn} onClick={() => setDialog('assign_plan')}><Layers size={14} /> Assign plan</button>}
      {can('subscriptions.manage') && <button type="button" className={btn} onClick={() => setDialog('extend')}><CalendarPlus size={14} /> Extend</button>}
      {can('schools.manage') && <button type="button" className={btn} onClick={() => setDialog('message')}><MessageSquare size={14} /> Message</button>}
      {can('schools.suspend') && <button type="button" className={btn} onClick={() => setDialog('suspend')}><PauseCircle size={14} /> Suspend</button>}
      {can('schools.suspend') && <button type="button" className={btn} onClick={() => setDialog('reactivate')}><PlayCircle size={14} /> Reactivate</button>}
      <button type="button" className={btn} disabled={ids.length < 2 || ids.length > MAX_COMPARE} title={`Compare 2–${MAX_COMPARE} schools`} onClick={() => navigate(`/app/schools-compare?ids=${ids.join(',')}`)}><GitCompare size={14} /> Compare</button>
      <button type="button" className="ml-auto inline-flex items-center gap-1 text-xs text-ink-muted hover:text-ink-strong" onClick={onClear}><X size={14} /> Clear</button>

      <Modal
        open={['assign_plan', 'extend', 'message', 'reactivate'].includes(dialog)}
        title={{ assign_plan: `Assign a plan to ${ids.length} schools`, extend: `Extend ${ids.length} subscriptions`, message: `Message ${ids.length} schools`, reactivate: `Reactivate ${ids.length} schools` }[dialog] || ''}
        onClose={() => setDialog(null)}
        footer={(
          <>
            <Button variant="secondary" onClick={() => setDialog(null)}>Cancel</Button>
            <Button onClick={submitForm} loading={bulk.isPending} disabled={!formValid}>Apply to {ids.length}</Button>
          </>
        )}
      >
        <div className="space-y-3">
          {dialog === 'assign_plan' && (
            <>
              <Field label="Plan" required>
                <select className={inputCls} value={form.planId} onChange={set('planId')}>
                  <option value="">Choose a plan</option>
                  {plans.filter((p) => p.status === 'active' || !p.status).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </Field>
              <Field label="Billing cycle">
                <select className={inputCls} value={form.billingCycle} onChange={set('billingCycle')}>
                  <option value="monthly">Monthly</option><option value="quarterly">Quarterly</option><option value="half_yearly">Half-yearly</option><option value="annual">Annual</option>
                </select>
              </Field>
              <p className="text-xs text-ink-muted">Each school gets a new subscription snapshot of the plan’s current version. Schools already on this plan are re-assigned.</p>
            </>
          )}
          {dialog === 'extend' && (
            <Field label="Extend by (months)" required><input type="number" min={1} max={60} className={inputCls} value={form.months} onChange={set('months')} /></Field>
          )}
          {dialog === 'message' && (
            <>
              <Field label="Recipients">
                <select className={inputCls} value={form.audience} onChange={set('audience')}>
                  <option value="admins">School admins</option><option value="staff">Admins &amp; teachers</option><option value="all">Admins, teachers &amp; parents</option>
                </select>
              </Field>
              <Field label="Title" required><input className={inputCls} value={form.title} onChange={set('title')} maxLength={160} /></Field>
              <Field label="Message" required><textarea className={inputCls} rows={3} value={form.body} onChange={set('body')} maxLength={2000} /></Field>
            </>
          )}
          <Field label="Reason" required hint="Recorded in the audit log."><textarea className={inputCls} rows={2} value={form.reason} onChange={set('reason')} /></Field>
        </div>
      </Modal>

      <PrivilegedActionDialog
        open={dialog === 'suspend'}
        title={`Suspend ${ids.length} schools?`}
        message="Every user of these schools is signed out immediately on web and mobile, and new sign-ins are blocked until you reactivate them."
        confirmLabel={`Suspend ${ids.length}`}
        typeToConfirm={`SUSPEND ${ids.length}`}
        onClose={() => setDialog(null)}
        onConfirm={({ reason, mfaCode }) => bulk.mutateAsync({ action: 'suspend', reason, mfaCode })}
      />
    </div>
  );
}
