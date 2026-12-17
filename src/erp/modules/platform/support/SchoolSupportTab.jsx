import { useState } from 'react';
import {
  CheckCircle2, Circle, ExternalLink, LogIn, Pin, PinOff, Trash2,
} from 'lucide-react';
import { api } from '../../../api';
import {
  Badge, Button, Card, EmptyState, ErrorState, Spinner, cx,
} from '../../../components/ui';
import { formatWhen, usePlatformAccess, usePlatformQuery } from '../lib';
import { Field, PrivilegedActionDialog, inputCls, usePlatformMutation } from '../components';
import { SupportQueuePage } from './SupportQueuePage';
import { SupportSessionsTable } from './SupportSessionsPage';
import { openSupportSession } from './supportLib';

/*
 * School detail → Support tab (C1): onboarding checklist, internal notes, secure "sign in as
 * School Admin", the school's tickets and its support-session history.
 */

function Onboarding({ schoolId }) {
  const { can } = usePlatformAccess();
  const query = usePlatformQuery(['onboarding', schoolId], `/platform/schools/${schoolId}/onboarding`);
  const tick = usePlatformMutation(({ key, completed }) => api.put(`/platform/schools/${schoolId}/onboarding/${key}`, { completed }), { success: 'Checklist updated' });
  const d = query.data;
  return (
    <Card title="Onboarding checklist" subtitle="Ticked automatically from the school's real data; manual steps can be ticked here.">
      {query.isLoading && <Spinner />}
      {query.error && <ErrorState error={query.error} onRetry={query.refetch} />}
      {d && (
        <>
          <div className="mb-3 flex items-center gap-3">
            <div className="h-2 flex-1 overflow-hidden rounded-full bg-surface-sunken" role="progressbar" aria-valuenow={d.percent} aria-valuemin={0} aria-valuemax={100} aria-label="Onboarding progress">
              <div className="h-full rounded-full bg-success" style={{ width: `${d.percent}%` }} />
            </div>
            <span className="text-sm font-semibold">{d.done}/{d.total}</span>
          </div>
          <ul className="divide-y divide-line-soft">
            {d.steps.map((s) => (
              <li key={s.key} className="flex items-start gap-3 py-2">
                {s.done ? <CheckCircle2 size={18} className="mt-0.5 text-success" aria-label="Done" /> : <Circle size={18} className="mt-0.5 text-ink-muted" aria-label="Not done" />}
                <div className="min-w-0 flex-1">
                  <div className={cx('text-sm font-medium', s.done ? 'text-ink-strong' : 'text-ink-body')}>{s.title}</div>
                  <div className="text-xs text-ink-muted">{s.detail || s.description}</div>
                </div>
                {s.source && <Badge tone={s.source === 'auto' ? 'blue' : 'green'}>{s.source === 'auto' ? 'Detected' : 'Ticked'}</Badge>}
                {can('schools.manage') && s.source !== 'auto' && (
                  <Button size="sm" variant="ghost" onClick={() => tick.mutate({ key: s.key, completed: !s.done })} disabled={tick.isPending}>
                    {s.done ? 'Undo' : 'Mark done'}
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </Card>
  );
}

function Notes({ schoolId }) {
  const { can } = usePlatformAccess();
  const query = usePlatformQuery(['school-notes', schoolId], `/platform/schools/${schoolId}/notes`);
  const [body, setBody] = useState('');
  const add = usePlatformMutation(() => api.post(`/platform/schools/${schoolId}/notes`, { body: body.trim() }), { success: 'Note added', onSuccess: () => setBody('') });
  const pin = usePlatformMutation((n) => api.patch(`/platform/schools/${schoolId}/notes/${n.id}`, { pinned: !n.pinned }), { success: 'Note saved' });
  const remove = usePlatformMutation((n) => api.delete(`/platform/schools/${schoolId}/notes/${n.id}`), { success: 'Note deleted' });
  return (
    <Card title="Internal notes" subtitle="Visible to platform admins only.">
      <div className="mb-3 flex gap-2">
        <input className={inputCls} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Add a note about this school…" aria-label="New note" maxLength={5000} />
        <Button onClick={() => add.mutate()} disabled={!body.trim()} loading={add.isPending}>Add</Button>
      </div>
      {query.isLoading && <Spinner />}
      {query.error && <ErrorState error={query.error} onRetry={query.refetch} />}
      {query.data && !query.data.length && <EmptyState title="No notes yet" />}
      <ul className="space-y-2">
        {(query.data || []).map((n) => (
          <li key={n.id} className={cx('rounded-lg border px-3 py-2 text-sm', n.pinned ? 'border-warning-200 bg-warning-50' : 'border-line')}>
            <div className="flex items-start gap-2">
              <p className="min-w-0 flex-1 whitespace-pre-wrap">{n.body}</p>
              <button type="button" aria-label={n.pinned ? 'Unpin' : 'Pin'} onClick={() => pin.mutate(n)} className="text-ink-muted hover:text-ink-strong">{n.pinned ? <PinOff size={14} /> : <Pin size={14} />}</button>
              {can('schools.manage') && <button type="button" aria-label="Delete note" onClick={() => remove.mutate(n)} className="text-ink-muted hover:text-danger"><Trash2 size={14} /></button>}
            </div>
            <div className="mt-1 text-xs text-ink-muted">{n.authorName} · {formatWhen(n.createdAt)}</div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function SignInAs({ school }) {
  const { can } = usePlatformAccess();
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState('read_only');
  const [minutes, setMinutes] = useState(15);
  const [popupBlocked, setPopupBlocked] = useState(null);
  const denied = ['suspended', 'blocked', 'expired'].includes(school.status);
  const start = usePlatformMutation(
    ({ reason, mfaCode }) => api.post(`/platform/schools/${school.id}/impersonate`, {
      reason, confirm: true, mode, minutes: Number(minutes), ...(mfaCode ? { mfaCode } : {}),
    }),
    {
      success: 'Support session started',
      onSuccess: (res) => { const w = openSupportSession(res.data); if (!w) setPopupBlocked(res.data); },
      onError: () => true,
    },
  );
  if (!can('support.impersonate')) return null;
  return (
    <Card title="Sign in as School Admin" subtitle="Opens the school ERP in a new tab as the School Admin. Every request is audited and the school can see the session.">
      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={() => setOpen(true)} disabled={denied}><LogIn size={16} /> Start support session</Button>
        {denied && <span className="text-sm text-warning-700">Not available while the school is {school.status}.</span>}
        {popupBlocked && (
          <Button variant="outline" onClick={() => { openSupportSession(popupBlocked); setPopupBlocked(null); }}><ExternalLink size={14} /> Pop-up blocked — open the session tab</Button>
        )}
      </div>
      <PrivilegedActionDialog
        open={open}
        tone="primary"
        title={`Support session for ${school.name}`}
        message="You will act as the School Admin. Read-only sessions cannot change anything."
        confirmLabel="Start session"
        onClose={() => setOpen(false)}
        onConfirm={({ reason, mfaCode }) => start.mutateAsync({ reason, mfaCode })}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Access">
            <select className={inputCls} value={mode} onChange={(e) => setMode(e.target.value)}>
              <option value="read_only">Read-only</option>
              {can('support.impersonate_write') && <option value="write">Read & write</option>}
            </select>
          </Field>
          <Field label="Duration">
            <select className={inputCls} value={minutes} onChange={(e) => setMinutes(e.target.value)}>
              {[5, 10, 15, 20, 30].map((m) => <option key={m} value={m}>{m} minutes</option>)}
            </select>
          </Field>
        </div>
      </PrivilegedActionDialog>
    </Card>
  );
}

export function SchoolSupportTab({ school }) {
  const { can } = usePlatformAccess();
  return (
    <div className="space-y-4">
      <div className="grid gap-4 xl:grid-cols-2">
        <Onboarding schoolId={school.id} />
        <div className="space-y-4">
          <SignInAs school={school} />
          <Notes schoolId={school.id} />
        </div>
      </div>
      {can('support.view') && (
        <>
          <Card title="Tickets" padded={false}><div className="p-4"><SupportQueuePage schoolId={school.id} embedded /></div></Card>
          <Card title="Support sessions" padded={false}><div className="p-4"><SupportSessionsTable schoolId={school.id} /></div></Card>
        </>
      )}
    </div>
  );
}
