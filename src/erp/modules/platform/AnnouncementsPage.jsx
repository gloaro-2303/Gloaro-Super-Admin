import { useState } from 'react';
import { Megaphone, Plus } from 'lucide-react';
import { api } from '../../api';
import {
  Badge, Button, DataTable, Drawer, Spinner, StatusPill, cx, useServerTable,
} from '../../components/ui';
import { ConsoleHeader, consoleBtn } from './ui';
import {
  PLATFORM, STATUS_MAP, TENANT_STATUSES, formatWhen, statusLabel, usePlatformAccess, usePlatformQuery,
} from './lib';
import {
  Field, PrivilegedActionDialog, inputCls, usePlatformMutation,
} from './components';
import { SchoolPicker } from './SchoolPicker'; // F1: searchable, server-side

/*
 * Platform announcements (§8): to all schools, selected schools, schools on a plan or with a status;
 * in-app, push and/or email; now or scheduled. POST /platform/announcements (B3).
 */

const CHANNELS = [['in_app', 'In-app'], ['push', 'Push notification'], ['email', 'Email']];
const AUDIENCE = [['all', 'All schools'], ['selected', 'Selected schools'], ['plan', 'Schools on a plan'], ['status', 'Schools by status']];

const EMPTY = {
  title: '', body: '', channels: ['in_app'], audienceType: 'all', schoolIds: [], planIds: [], statuses: ['active'], recipients: 'admins', schedule: false, scheduledAt: '',
};

/** POST body; returns null when the form is incomplete. */
export function announcementPayload(form) {
  if (!form.title.trim() || !form.body.trim() || form.channels.length === 0) return null;
  const audience = { type: form.audienceType };
  if (form.audienceType === 'selected') { if (!form.schoolIds.length) return null; audience.schoolIds = form.schoolIds; }
  if (form.audienceType === 'plan') { if (!form.planIds.length) return null; audience.planIds = form.planIds; }
  if (form.audienceType === 'status') { if (!form.statuses.length) return null; audience.statuses = form.statuses; }
  const body = {
    title: form.title.trim(), body: form.body.trim(), channels: form.channels, audience, recipients: form.recipients,
  };
  if (form.schedule) {
    if (!form.scheduledAt) return null;
    body.scheduledAt = new Date(form.scheduledAt).toISOString();
  }
  return body;
}

function Chips({ options, value, onChange }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map(([v, label]) => (
        <button key={v} type="button" aria-pressed={value.includes(v)} onClick={() => onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v])} className={cx('rounded-full border px-3 py-1 text-xs', value.includes(v) ? 'border-primary bg-primary text-white' : 'border-line text-ink-soft hover:border-primary')}>
          {label}
        </button>
      ))}
    </div>
  );
}

function Composer({ open, onClose }) {
  const [form, setForm] = useState(EMPTY);
  const plans = usePlatformQuery('plans', '/platform/plans', undefined, open);
  const payload = announcementPayload(form);
  const send = usePlatformMutation(() => api.post('/platform/announcements', payload), {
    success: form.schedule ? 'Announcement scheduled' : 'Announcement sent',
    onSuccess: () => { setForm(EMPTY); onClose(); },
  });
  return (
    <Drawer
      open={open}
      size="lg"
      title="New announcement"
      onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={() => send.mutate()} loading={send.isPending} disabled={!payload}>{form.schedule ? 'Schedule' : 'Send now'}</Button></>}
    >
      <div className="space-y-4">
        <Field label="Title" required><input className={inputCls} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} maxLength={150} /></Field>
        <Field label="Message" required><textarea className={inputCls} rows={5} value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} /></Field>
        <Field label="Channels" required><Chips options={CHANNELS} value={form.channels} onChange={(channels) => setForm({ ...form, channels })} /></Field>
        <Field label="Audience">
          <select className={inputCls} value={form.audienceType} onChange={(e) => setForm({ ...form, audienceType: e.target.value })}>
            {AUDIENCE.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Field>
        {form.audienceType === 'selected' && (
          <Field label="Schools" required>
            <SchoolPicker multiple value={form.schoolIds} onChange={(schoolIds) => setForm({ ...form, schoolIds })} aria-label="Schools" />
          </Field>
        )}
        {form.audienceType === 'plan' && (
          <Field label="Plans" required><Chips options={(Array.isArray(plans.data) ? plans.data : []).map((p) => [p.id, p.name])} value={form.planIds} onChange={(planIds) => setForm({ ...form, planIds })} /></Field>
        )}
        {form.audienceType === 'status' && (
          <Field label="School status" required><Chips options={TENANT_STATUSES.map((s) => [s.value, s.label])} value={form.statuses} onChange={(statuses) => setForm({ ...form, statuses })} /></Field>
        )}
        <Field label="Recipients in each school">
          <select className={inputCls} value={form.recipients} onChange={(e) => setForm({ ...form, recipients: e.target.value })}>
            <option value="admins">School admins</option>
            <option value="staff">Admins & staff</option>
            <option value="all">Everyone (admins, staff, parents)</option>
          </select>
        </Field>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.schedule} onChange={(e) => setForm({ ...form, schedule: e.target.checked })} /> Schedule for later</label>
        {form.schedule && <Field label="Send at" required><input type="datetime-local" className={inputCls} value={form.scheduledAt} min={new Date().toISOString().slice(0, 16)} onChange={(e) => setForm({ ...form, scheduledAt: e.target.value })} /></Field>}
        <p className="text-xs text-ink-muted">Schools whose communication is switched off for a channel will not receive it on that channel.</p>
      </div>
    </Drawer>
  );
}

function DetailDrawer({ id, onClose }) {
  const query = usePlatformQuery(['announcement', id], `/platform/announcements/${id}`, undefined, Boolean(id));
  const a = query.data;
  const recipients = a?.targets || a?.recipients || [];
  return (
    <Drawer open={Boolean(id)} title={a?.title || 'Announcement'} onClose={onClose} size="lg">
      {query.isLoading || !a ? <Spinner /> : (
        <div className="space-y-3 text-sm">
          <p className="whitespace-pre-wrap text-ink-body">{a.body}</p>
          <p className="text-xs text-ink-muted">{(a.channels || []).join(', ')} · {a.status} · {formatWhen(a.sentAt || a.scheduledAt || a.createdAt)}</p>
          {a.stats && <pre className="rounded-lg bg-surface-subtle p-2 text-xs">{JSON.stringify(a.stats, null, 2)}</pre>}
          <table className="w-full text-sm">
            <thead><tr className="border-b border-line text-left text-xs text-ink-muted"><th className="py-1">School</th><th>Status</th><th>Delivered</th></tr></thead>
            <tbody>
              {recipients.map((r) => (
                <tr key={r.id || r.schoolId} className="border-b border-line"><td className="py-1">{r.school?.name || r.schoolName || r.schoolId}</td><td><StatusPill status={r.status} map={STATUS_MAP} /></td><td>{r.deliveredCount ?? r.recipientCount ?? '—'}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Drawer>
  );
}

export function AnnouncementsPage() {
  const { can } = usePlatformAccess();
  const [status, setStatus] = useState('');
  const [composing, setComposing] = useState(false);
  const [openId, setOpenId] = useState(null);
  const [cancelling, setCancelling] = useState(null);
  const table = useServerTable({ key: [PLATFORM, 'announcements'], url: '/platform/announcements', params: status ? { status } : {} });
  const cancel = usePlatformMutation(({ reason }) => api.post(`/platform/announcements/${cancelling.id}/cancel`, { reason }), { success: 'Announcement cancelled', onError: () => true });
  return (
    <div>
      <ConsoleHeader
        theme="amber"
        icon={Megaphone}
        title="Announcements"
        subtitle="Broadcast to all, selected, plan-based or status-based schools"
        crumbs={[{ label: 'Home', to: '/app' }, { label: 'Announcements' }]}
        actions={can('announcements.manage') && <button type="button" className={consoleBtn.solid} onClick={() => setComposing(true)}><Plus size={16} /> New announcement</button>}
      />
      <DataTable
        {...table.tableProps}
        searchPlaceholder="Search title…"
        toolbar={(
          <select className={`${inputCls} w-auto py-1.5`} value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Status">
            <option value="">All statuses</option>
            {['scheduled', 'sending', 'sent', 'cancelled', 'failed'].map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}
          </select>
        )}
        columns={[
          { key: 'title', header: 'Title', render: (r) => <span className="font-medium text-ink-strong">{r.title}</span> },
          { key: 'channels', header: 'Channels', render: (r) => (r.channels || []).map((c) => <Badge key={c} className="mr-1">{c}</Badge>) },
          { key: 'audience', header: 'Audience', render: (r) => r.audience?.type || '—' },
          { key: 'recipients', header: 'Recipients', render: (r) => r.recipients },
          { key: 'when', header: 'When', render: (r) => formatWhen(r.sentAt || r.scheduledAt || r.createdAt) },
          { key: 'status', header: 'Status', render: (r) => <StatusPill status={r.status} map={STATUS_MAP} label={statusLabel(r.status)} /> },
        ]}
        onRowClick={(r) => setOpenId(r.id)}
        rowActions={(r) => [
          { label: 'View', onClick: () => setOpenId(r.id) },
          ...(r.status === 'scheduled' ? [{ label: 'Cancel', onClick: () => setCancelling(r) }] : []),
        ]}
        label="announcements"
        emptyTitle="No announcements yet"
      />
      <Composer open={composing} onClose={() => setComposing(false)} />
      <DetailDrawer id={openId} onClose={() => setOpenId(null)} />
      <PrivilegedActionDialog open={Boolean(cancelling)} title={`Cancel "${cancelling?.title || ''}"?`} confirmLabel="Cancel announcement" requireReason={false} onClose={() => setCancelling(null)} onConfirm={({ reason }) => cancel.mutateAsync({ reason })} />
    </div>
  );
}
