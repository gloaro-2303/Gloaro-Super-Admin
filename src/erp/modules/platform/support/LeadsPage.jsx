import { useState } from 'react';
import { SavedViews } from '../views/SavedViews'; // D2
import { useNavigate } from 'react-router-dom';
import { Building2, Plus, Target } from 'lucide-react';
import { api } from '../../../api';
import {
  Badge, Button, DataTable, Drawer, ErrorState, Spinner, StatusPill, cx, useServerTable,
} from '../../../components/ui';
import { ConsoleHeader, consoleBtn } from '../ui';
import { BOARDS, PLATFORM, formatWhen, money, usePlatformAccess, usePlatformQuery } from '../lib';
import { Field, InfoGrid, inputCls, usePlatformMutation } from '../components';
import { LEAD_STAGES, STAGE_TONE, labelOf } from './supportLib';
import { GroupFilterBar, useGlobalGroupFilter } from '../data-hub/GroupFilterBar'; // FINAL4 global group filter

/*
 * Leads CRM (C1): demo / trial requests from the public form plus manual leads, worked through a
 * pipeline. "Create school" opens the wizard prefilled from the lead and links it on success.
 */

const EMPTY = { schoolName: '', contactName: '', email: '', phone: '', city: '', state: '', board: '', studentCount: '', interest: 'demo', source: 'manual', expectedValue: '', message: '' };

export function leadPayload(form) {
  if (!form.schoolName.trim() || !form.contactName.trim() || (!form.email.trim() && !form.phone.trim())) return null;
  const out = {};
  Object.entries(form).forEach(([k, v]) => { if (String(v).trim() !== '') out[k] = typeof v === 'string' ? v.trim() : v; });
  if (out.studentCount) out.studentCount = Number(out.studentCount);
  if (out.expectedValue) out.expectedValue = Number(out.expectedValue);
  return out;
}

function NewLead({ open, onClose }) {
  const [form, setForm] = useState(EMPTY);
  const payload = leadPayload(form);
  const save = usePlatformMutation(() => api.post('/platform/leads', payload), { success: 'Lead created', onSuccess: () => { setForm(EMPTY); onClose(); } });
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  return (
    <Drawer open={open} size="lg" title="New lead" onClose={onClose} footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={() => save.mutate()} loading={save.isPending} disabled={!payload}>Create</Button></>}>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="School name" required><input className={inputCls} value={form.schoolName} onChange={set('schoolName')} /></Field>
        <Field label="Contact person" required><input className={inputCls} value={form.contactName} onChange={set('contactName')} /></Field>
        <Field label="Email" hint="Email or phone is required"><input type="email" className={inputCls} value={form.email} onChange={set('email')} /></Field>
        <Field label="Phone"><input className={inputCls} value={form.phone} onChange={set('phone')} /></Field>
        <Field label="City"><input className={inputCls} value={form.city} onChange={set('city')} /></Field>
        <Field label="State"><input className={inputCls} value={form.state} onChange={set('state')} /></Field>
        <Field label="Board"><select className={inputCls} value={form.board} onChange={set('board')}><option value="">—</option>{BOARDS.map((b) => <option key={b}>{b}</option>)}</select></Field>
        <Field label="Students (approx.)"><input type="number" min="0" className={inputCls} value={form.studentCount} onChange={set('studentCount')} /></Field>
        <Field label="Interested in"><select className={inputCls} value={form.interest} onChange={set('interest')}><option value="demo">Demo</option><option value="trial">Free trial</option><option value="pricing">Pricing</option><option value="other">Other</option></select></Field>
        <Field label="Source"><select className={inputCls} value={form.source} onChange={set('source')}>{['manual', 'referral', 'event', 'outbound', 'partner', 'website', 'other'].map((s) => <option key={s} value={s}>{s}</option>)}</select></Field>
        <Field label="Expected annual value (₹)"><input type="number" min="0" className={inputCls} value={form.expectedValue} onChange={set('expectedValue')} /></Field>
        <Field label="Notes" className="sm:col-span-2"><textarea className={inputCls} rows={3} value={form.message} onChange={set('message')} /></Field>
      </div>
    </Drawer>
  );
}

function LeadDrawer({ id, onClose }) {
  const navigate = useNavigate();
  const { can } = usePlatformAccess();
  const query = usePlatformQuery(['lead', id], `/platform/leads/${id}`, undefined, Boolean(id));
  const agents = usePlatformQuery('support-agents', '/platform/support/agents', undefined, Boolean(id));
  const [note, setNote] = useState('');
  const [noteKind, setNoteKind] = useState('note');
  const [lostReason, setLostReason] = useState('');
  const l = query.data;
  const update = usePlatformMutation((patch) => api.patch(`/platform/leads/${id}`, patch), { success: 'Lead updated' });
  const addNote = usePlatformMutation(() => api.post(`/platform/leads/${id}/notes`, { body: note.trim(), kind: noteKind }), { success: 'Note added', onSuccess: () => setNote('') });
  const manage = can('leads.manage');
  return (
    <Drawer open={Boolean(id)} size="xl" title={l ? `${l.schoolName} · ${l.code}` : 'Lead'} onClose={onClose}>
      {query.isLoading && <Spinner />}
      {query.error && <ErrorState error={query.error} onRetry={query.refetch} />}
      {l && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center gap-2">
            <StatusPill status={l.stage} map={STAGE_TONE} label={labelOf(LEAD_STAGES, l.stage)} />
            {l.convertedSchoolId && <Button size="sm" variant="outline" onClick={() => navigate(`/app/schools/${l.convertedSchoolId}`)}><Building2 size={14} /> Open school</Button>}
            {manage && !l.convertedSchoolId && can('schools.manage') && (
              <Button size="sm" onClick={() => navigate(`/app/create-school?lead=${l.id}`)}><Building2 size={14} /> Create school from lead</Button>
            )}
          </div>
          <InfoGrid items={[
            ['Contact', l.contactName], ['Email', l.email], ['Phone', l.phone], ['Location', [l.city, l.state, l.country].filter(Boolean).join(', ')],
            ['Board', l.board], ['Students', l.studentCount], ['Interest', l.interest], ['Source', l.source],
            ['Expected value', l.expectedValue != null ? money(l.expectedValue) : '—'], ['Created', formatWhen(l.createdAt)],
            ['Next follow-up', l.nextFollowUpAt ? formatWhen(l.nextFollowUpAt) : '—'], ['Lost reason', l.lostReason],
          ]}
          />
          {l.message && <p className="whitespace-pre-wrap rounded-lg bg-surface-subtle p-3 text-sm">{l.message}</p>}
          {manage && !l.convertedSchoolId && (
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Stage">
                <select className={inputCls} value={l.stage} onChange={(e) => (e.target.value === 'lost' && !lostReason ? null : update.mutate({ stage: e.target.value, ...(e.target.value === 'lost' ? { lostReason } : {}) }))}>
                  {LEAD_STAGES.map((s) => <option key={s.value} value={s.value} disabled={s.value === 'lost' && !lostReason && !l.lostReason}>{s.label}</option>)}
                </select>
              </Field>
              <Field label="Owner">
                <select className={inputCls} value={l.owner?.id || ''} onChange={(e) => update.mutate({ ownerId: e.target.value || null })}>
                  <option value="">Unassigned</option>
                  {(agents.data || []).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </Field>
              <Field label="Next follow-up">
                <input type="date" className={inputCls} value={l.nextFollowUpAt ? String(l.nextFollowUpAt).slice(0, 10) : ''} onChange={(e) => update.mutate({ nextFollowUpAt: e.target.value || null })} />
              </Field>
              <Field label="Reason (needed to mark lost)" className="sm:col-span-3">
                <input className={inputCls} value={lostReason} onChange={(e) => setLostReason(e.target.value)} placeholder="e.g. Chose another vendor" />
              </Field>
            </div>
          )}
          <section>
            <h3 className="mb-2 text-sm font-semibold text-ink-strong">Activity</h3>
            {manage && (
              <div className="mb-3 flex flex-wrap gap-2">
                <select className={`${inputCls} w-auto`} value={noteKind} onChange={(e) => setNoteKind(e.target.value)} aria-label="Activity type">
                  <option value="note">Note</option><option value="call">Call</option><option value="email">Email</option><option value="meeting">Meeting</option>
                </select>
                <input className={cx(inputCls, 'min-w-[12rem] flex-1')} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What happened?" aria-label="Activity note" />
                <Button onClick={() => addNote.mutate()} disabled={!note.trim()} loading={addNote.isPending}>Add</Button>
              </div>
            )}
            <ol className="space-y-2">
              {(l.notes || []).map((n) => (
                <li key={n.id} className="rounded-lg border border-line px-3 py-2 text-sm">
                  <div className="text-xs text-ink-muted"><Badge className="mr-1">{n.kind}</Badge>{n.author} · {formatWhen(n.createdAt)}</div>
                  <p className="mt-1 whitespace-pre-wrap">{n.body}</p>
                </li>
              ))}
            </ol>
          </section>
        </div>
      )}
    </Drawer>
  );
}

export function LeadsPage() {
  const { can } = usePlatformAccess();
  const [stage, setStage] = useState('');
  const [creating, setCreating] = useState(false);
  const [openId, setOpenId] = useState(null);
  const { params: groupScope } = useGlobalGroupFilter(); // FINAL4
  const table = useServerTable({ key: [PLATFORM, 'leads'], url: '/platform/leads', params: { ...(stage ? { stage } : {}), ...groupScope } });
  const pipeline = table.data?.pipeline || [];
  return (
    <div className="space-y-4">
      <ConsoleHeader
        theme="violet"
        icon={Target}
        title="Leads & Demos"
        subtitle="Demo and trial requests, pipeline and conversion to schools"
        crumbs={[{ label: 'Home', to: '/app' }, { label: 'Leads' }]}
        actions={can('leads.manage') && <button type="button" className={consoleBtn.solid} onClick={() => setCreating(true)}><Plus size={16} /> New lead</button>}
      />
      <GroupFilterBar /> {/* FINAL4 */}
      <SavedViews scope="leads" filters={{ stage }} onApply={(saved) => setStage(saved.stage || '')} /> {/* D2 */}
      <PipelineBar pipeline={pipeline} active={stage} onPick={(s) => setStage(stage === s ? '' : s)} />
      <DataTable
        {...table.tableProps}
        searchPlaceholder="Search school, contact, email or phone…"
        columns={[
          { key: 'school', header: 'School', render: (r) => <span className="font-medium text-ink-strong">{r.schoolName}</span> },
          { key: 'contact', header: 'Contact', render: (r) => <span>{r.contactName}<span className="block text-xs text-ink-muted">{r.email || r.phone}</span></span> },
          { key: 'city', header: 'City', render: (r) => r.city || '—' },
          { key: 'students', header: 'Students', render: (r) => r.studentCount ?? '—' },
          { key: 'stage', header: 'Stage', render: (r) => <StatusPill status={r.stage} map={STAGE_TONE} label={labelOf(LEAD_STAGES, r.stage)} /> },
          { key: 'owner', header: 'Owner', render: (r) => r.owner?.name || <span className="text-ink-muted">—</span> },
          { key: 'created', header: 'Received', render: (r) => formatWhen(r.createdAt) },
        ]}
        onRowClick={(r) => setOpenId(r.id)}
        label="leads"
        emptyTitle="No leads yet"
      />
      <NewLead open={creating} onClose={() => setCreating(false)} />
      <LeadDrawer id={openId} onClose={() => setOpenId(null)} />
    </div>
  );
}

export function PipelineBar({ pipeline = [], active, onPick }) {
  if (!pipeline.length) return null;
  return (
    <div className="grid gap-2 sm:grid-cols-3 lg:grid-cols-6" role="group" aria-label="Pipeline">
      {pipeline.map((p) => (
        <button
          key={p.stage}
          type="button"
          aria-pressed={active === p.stage}
          onClick={() => onPick(p.stage)}
          className={cx('rounded-card border bg-white p-3 text-left shadow-card transition', active === p.stage ? 'border-primary ring-1 ring-primary' : 'border-line hover:border-primary-200')}
        >
          <div className="text-xs text-ink-muted">{labelOf(LEAD_STAGES, p.stage)}</div>
          <div className="text-xl font-semibold text-ink-strong">{p.count}</div>
          {p.value > 0 && <div className="text-xs text-ink-soft">{money(p.value)}</div>}
        </button>
      ))}
    </div>
  );
}
