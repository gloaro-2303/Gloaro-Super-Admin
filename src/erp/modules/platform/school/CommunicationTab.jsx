import { useEffect, useState } from 'react';
import { api } from '../../../api';
import {
  Badge, Button, Card, DataTable, ErrorState, Spinner, StatusPill, cx, useServerTable,
} from '../../../components/ui';
import { PLATFORM, STATUS_MAP, formatWhen, usePlatformAccess, usePlatformQuery } from '../lib';
import { Field, inputCls, usePlatformMutation } from '../components';

/*
 * Communication control (§8) for one school: master switch, channels, audiences, daily caps,
 * usage today / last 30 days and the delivery log. Turning a channel off also cancels queued messages (B3).
 */

export const CHANNELS = [
  ['pushEnabled', 'Push notifications (FCM)'],
  ['smsEnabled', 'SMS'],
  ['emailEnabled', 'Email'],
  ['whatsappEnabled', 'WhatsApp'],
  ['inAppEnabled', 'In-app notifications'],
];
export const AUDIENCES = [
  ['parentEnabled', 'Parents'],
  ['staffEnabled', 'Staff'],
  ['studentEnabled', 'Students'],
];
const LIMITS = [
  ['dailyLimit', 'All channels / day'],
  ['smsDailyLimit', 'SMS / day'],
  ['whatsappDailyLimit', 'WhatsApp / day'],
  ['emailDailyLimit', 'Email / day'],
  ['pushDailyLimit', 'Push / day'],
];
const BOOL_KEYS = ['enabled', 'allowSecurityAlerts', ...CHANNELS.map(([k]) => k), ...AUDIENCES.map(([k]) => k)];

/** Only the fields that differ from the saved settings (+ reason), for PATCH. */
export function communicationDiff(form, saved = {}) {
  const body = {};
  for (const k of BOOL_KEYS) {
    const before = Boolean(saved[k] ?? true);
    const after = Boolean(form[k] ?? before);
    if (after !== before) body[k] = after;
  }
  for (const [k] of LIMITS) {
    const v = form[k] === '' || form[k] === null || form[k] === undefined ? null : Number(form[k]);
    if (v !== (saved[k] ?? null)) body[k] = v;
  }
  if ((form.restrictionMessage || '') !== (saved.restrictionMessage || '')) body.restrictionMessage = form.restrictionMessage || null;
  return body;
}

function Toggle({ checked, onChange, label, disabled }) {
  return (
    <label className={cx('flex items-center justify-between gap-3 rounded-lg border border-line px-3 py-2 text-sm', disabled && 'opacity-50')}>
      <span>{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        disabled={disabled}
        onClick={() => onChange(!checked)}
        className={cx('relative h-6 w-11 shrink-0 rounded-full transition', checked ? 'bg-success' : 'bg-ink-faint/40')}
      >
        <span className={cx('absolute top-0.5 h-5 w-5 rounded-full bg-white shadow transition', checked ? 'left-[22px]' : 'left-0.5')} />
      </button>
    </label>
  );
}

export function CommunicationTab({ schoolId }) {
  const { can } = usePlatformAccess();
  const query = usePlatformQuery(['school-communication', schoolId], `/platform/schools/${schoolId}/communication`);
  const saved = query.data?.settings;
  const [form, setForm] = useState({});
  const [reason, setReason] = useState('');
  const [logFilter, setLogFilter] = useState({ channel: '', status: '' });
  useEffect(() => { if (saved) setForm({ ...saved }); }, [saved]);
  const logs = useServerTable({
    key: [PLATFORM, 'comm-logs', schoolId],
    url: `/platform/schools/${schoolId}/communication/logs`,
    params: Object.fromEntries(Object.entries(logFilter).filter(([, v]) => v)),
  });

  const save = usePlatformMutation(
    () => api.patch(`/platform/schools/${schoolId}/communication`, { ...communicationDiff(form, saved), reason }),
    { success: 'Communication settings saved', onSuccess: () => setReason('') },
  );

  if (query.isLoading) return <Spinner />;
  if (query.error) return <ErrorState error={query.error} onRetry={() => query.refetch()} />;
  const usage = query.data?.usage || {};
  const diff = communicationDiff(form, saved);
  const set = (k) => (v) => setForm((f) => ({ ...f, [k]: v }));
  const masterOff = !form.enabled;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Channels" className="lg:col-span-2">
          <div className="space-y-2">
            <Toggle label="All communication for this school" checked={Boolean(form.enabled)} onChange={set('enabled')} />
            <div className="grid gap-2 sm:grid-cols-2">
              {CHANNELS.map(([k, label]) => <Toggle key={k} label={label} checked={Boolean(form[k])} disabled={masterOff} onChange={set(k)} />)}
            </div>
            <p className="pt-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">Audiences</p>
            <div className="grid gap-2 sm:grid-cols-3">
              {AUDIENCES.map(([k, label]) => <Toggle key={k} label={label} checked={Boolean(form[k])} disabled={masterOff} onChange={set(k)} />)}
            </div>
            <Toggle label="Always allow security messages (password reset, OTP)" checked={Boolean(form.allowSecurityAlerts)} onChange={set('allowSecurityAlerts')} />
          </div>
        </Card>
        <Card title="Usage today">
          {(usage.today || []).length === 0 ? <p className="text-sm text-ink-muted">Nothing sent today.</p> : (
            <table className="w-full text-sm">
              <thead><tr className="text-left text-xs text-ink-muted"><th>Channel</th><th>Sent</th><th>Failed</th><th>Blocked</th></tr></thead>
              <tbody>
                {usage.today.map((u) => (
                  <tr key={u.channel}><td className="py-1 capitalize">{u.channel}</td><td>{u.sent}</td><td className="text-danger-700">{u.failed}</td><td className="text-warning-700">{u.blocked}</td></tr>
                ))}
              </tbody>
            </table>
          )}
          {(usage.last30 || []).length > 0 && (
            <p className="mt-3 text-xs text-ink-muted">
              Last 30 days: {usage.last30.reduce((s, r) => s + Number(r.sent || 0), 0)} sent · {usage.last30.reduce((s, r) => s + Number(r.failed || 0), 0)} failed · {usage.last30.reduce((s, r) => s + Number(r.blocked || 0), 0)} blocked
            </p>
          )}
        </Card>
      </div>

      <Card title="Daily limits & message" subtitle="Empty means unlimited. When a cap is reached the school gets a clear message instead of a silent failure.">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          {LIMITS.map(([k, label]) => (
            <Field key={k} label={label}><input type="number" min="0" className={inputCls} value={form[k] ?? ''} onChange={(e) => setForm({ ...form, [k]: e.target.value })} placeholder="Unlimited" /></Field>
          ))}
        </div>
        <Field label="Message shown to the school admin when a channel is restricted" className="mt-3">
          <input className={inputCls} value={form.restrictionMessage || ''} onChange={(e) => setForm({ ...form, restrictionMessage: e.target.value })} placeholder="e.g. SMS is paused — contact support to enable it." />
        </Field>
        <div className="mt-4 flex flex-wrap items-end gap-3 border-t border-line pt-4">
          <Field label="Reason" required className="min-w-[240px] flex-1"><input className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
          <Button onClick={() => save.mutate()} loading={save.isPending} disabled={Object.keys(diff).length === 0 || !reason.trim() || !can('communication.manage')}>Save changes</Button>
          {Object.keys(diff).length > 0 && <Badge tone="amber">{Object.keys(diff).length} unsaved change(s)</Badge>}
        </div>
      </Card>

      <Card title="Delivery log" subtitle="Template, recipient count and status only — message bodies are never shown here.">
        <div className="mb-3 flex flex-wrap gap-2">
          <select className={cx(inputCls, 'w-auto py-1.5')} value={logFilter.channel} onChange={(e) => setLogFilter({ ...logFilter, channel: e.target.value })} aria-label="Channel filter">
            <option value="">All channels</option>
            {['push', 'sms', 'email', 'whatsapp', 'in_app'].map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
          <select className={cx(inputCls, 'w-auto py-1.5')} value={logFilter.status} onChange={(e) => setLogFilter({ ...logFilter, status: e.target.value })} aria-label="Status filter">
            <option value="">All statuses</option>
            {['sent', 'failed', 'blocked', 'cancelled', 'pending'].map((c) => <option key={c} value={c}>{c}</option>)}
          </select>
        </div>
        <DataTable
          {...logs.tableProps}
          searchable={false}
          columns={[
            { key: 'createdAt', header: 'When', render: (r) => formatWhen(r.createdAt || r.sentAt) },
            { key: 'channel', header: 'Channel' },
            { key: 'template', header: 'Template / type', render: (r) => r.template || r.type || r.module || '—' },
            { key: 'recipients', header: 'Recipients', render: (r) => r.recipientCount ?? r.recipients ?? 1 },
            { key: 'status', header: 'Status', render: (r) => <StatusPill status={r.status} map={{ ...STATUS_MAP, blocked: 'amber' }} /> },
            { key: 'error', header: 'Error', render: (r) => r.error || r.lastError || '—' },
          ]}
          label="deliveries"
          emptyTitle="No deliveries"
        />
      </Card>
    </div>
  );
}
