import { useEffect, useState } from 'react';
import { api } from '../../../api';
import {
  Badge, Button, Card, EmptyState, ErrorState, Spinner,
} from '../../../components/ui';
import { formatDate, formatWhen, usePlatformAccess, usePlatformQuery } from '../lib';
import {
  Field, UtilizationBar, inputCls, usePlatformMutation,
} from '../components';

/** Builds the PATCH /platform/schools/:id/limits body from the form (only changed fields). */
export function limitsPayload(form, limits) {
  const toInt = (v) => (v === '' || v === null || v === undefined ? null : Number(v));
  const body = { reason: form.reason.trim() };
  const pairs = [
    ['studentLimit', toInt(form.studentLimit), limits?.studentLimit ?? null],
    ['staffLimit', toInt(form.staffLimit), limits?.staffLimit ?? null],
    ['studentPolicy', form.studentPolicy, limits?.studentPolicy ?? 'hard'],
    ['staffPolicy', form.staffPolicy, limits?.staffPolicy ?? 'hard'],
    ['tempStudentExtra', Number(form.tempStudentExtra || 0), limits?.tempStudentExtra ?? 0],
    ['tempStaffExtra', Number(form.tempStaffExtra || 0), limits?.tempStaffExtra ?? 0],
  ];
  for (const [key, value, previous] of pairs) if (value !== previous) body[key] = value;
  const until = form.tempUntil || null;
  const prevUntil = limits?.tempUntil ? String(limits.tempUntil).slice(0, 10) : null;
  if (until !== prevUntil) body.tempUntil = until ? new Date(`${until}T23:59:59`).toISOString() : null;
  return body;
}

const fromLimits = (limits) => ({
  studentLimit: limits?.studentLimit ?? '',
  staffLimit: limits?.staffLimit ?? '',
  studentPolicy: limits?.studentPolicy || 'hard',
  staffPolicy: limits?.staffPolicy || 'hard',
  tempStudentExtra: limits?.tempStudentExtra || 0,
  tempStaffExtra: limits?.tempStaffExtra || 0,
  tempUntil: limits?.tempUntil ? String(limits.tempUntil).slice(0, 10) : '',
  reason: '',
});

function UsageCard({ title, usage }) {
  if (!usage) return null;
  return (
    <Card title={title}>
      <UtilizationBar used={usage.used} limit={usage.limit} level={usage.level} />
      <dl className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
        <div><dt className="text-ink-muted">Used</dt><dd className="font-semibold">{usage.used}</dd></div>
        <div><dt className="text-ink-muted">Limit</dt><dd className="font-semibold">{usage.limit ?? '∞'}</dd></div>
        <div><dt className="text-ink-muted">Remaining</dt><dd className="font-semibold">{usage.remaining ?? '∞'}</dd></div>
        <div><dt className="text-ink-muted">Policy</dt><dd><Badge tone={usage.policy === 'soft' ? 'amber' : 'red'}>{usage.policy === 'soft' ? 'Soft warning' : 'Hard block'}</Badge></dd></div>
      </dl>
      <p className="mt-2 text-xs text-ink-muted">
        Source: {usage.source === 'school' ? 'school override' : usage.source === 'plan' ? 'plan entitlement' : 'unlimited'}
        {usage.tempExtra ? ` · +${usage.tempExtra} temporary until ${formatDate(usage.tempUntil)}` : ''}
      </p>
    </Card>
  );
}

export function LimitsTab({ schoolId }) {
  const { can } = usePlatformAccess();
  const query = usePlatformQuery(['school-limits', schoolId], `/platform/schools/${schoolId}/limits`);
  const [form, setForm] = useState(fromLimits(null));
  const limits = query.data?.limits;
  useEffect(() => { setForm(fromLimits(limits)); }, [limits]);

  const save = usePlatformMutation(
    () => api.patch(`/platform/schools/${schoolId}/limits`, limitsPayload(form, limits)),
    { success: 'Limits updated' },
  );

  if (query.isLoading) return <Spinner />;
  if (query.error) return <ErrorState error={query.error} onRetry={() => query.refetch()} />;
  const { usage = {}, history = [] } = query.data || {};
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const changed = Object.keys(limitsPayload(form, limits)).length > 1;

  return (
    <div className="space-y-4">
      <div className="grid gap-4 md:grid-cols-2">
        <UsageCard title="Students" usage={usage.student} />
        <UsageCard title="Staff" usage={usage.staff} />
      </div>

      <Card title="Change limits" subtitle="Leave a limit empty to use the plan's limit. Hard blocks new records at the limit; soft only warns. Existing users always keep access.">
        <form
          className="grid gap-4 md:grid-cols-2"
          onSubmit={(e) => { e.preventDefault(); save.mutate(); }}
        >
          <Field label="Student limit (permanent)"><input type="number" min="0" className={inputCls} value={form.studentLimit} onChange={set('studentLimit')} placeholder="Plan default" /></Field>
          <Field label="Staff limit (permanent)"><input type="number" min="0" className={inputCls} value={form.staffLimit} onChange={set('staffLimit')} placeholder="Plan default" /></Field>
          <Field label="Student over-limit policy">
            <select className={inputCls} value={form.studentPolicy} onChange={set('studentPolicy')}><option value="hard">Hard restriction</option><option value="soft">Soft warning</option></select>
          </Field>
          <Field label="Staff over-limit policy">
            <select className={inputCls} value={form.staffPolicy} onChange={set('staffPolicy')}><option value="hard">Hard restriction</option><option value="soft">Soft warning</option></select>
          </Field>
          <Field label="Temporary extra students"><input type="number" min="0" className={inputCls} value={form.tempStudentExtra} onChange={set('tempStudentExtra')} /></Field>
          <Field label="Temporary extra staff"><input type="number" min="0" className={inputCls} value={form.tempStaffExtra} onChange={set('tempStaffExtra')} /></Field>
          <Field label="Temporary increase until"><input type="date" className={inputCls} value={form.tempUntil} onChange={set('tempUntil')} /></Field>
          <Field label="Reason" required><input className={inputCls} value={form.reason} onChange={set('reason')} /></Field>
          <div className="md:col-span-2">
            <Button type="submit" loading={save.isPending} disabled={!changed || !form.reason.trim() || !can('limits.manage')}>Save limits</Button>
          </div>
        </form>
      </Card>

      <Card title="Limit history">
        {history.length === 0 ? <EmptyState title="No limit changes yet" className="py-4" /> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[600px] text-sm">
              <thead><tr className="border-b border-line text-left text-xs text-ink-muted"><th className="py-2">When</th><th>Kind</th><th>Limit</th><th>Policy</th><th>Temporary</th><th>Reason</th></tr></thead>
              <tbody>
                {history.map((h) => (
                  <tr key={h.id} className="border-b border-line last:border-0">
                    <td className="py-2 text-xs text-ink-muted">{formatWhen(h.createdAt)}</td>
                    <td className="capitalize">{h.kind}</td>
                    <td>{h.previousLimit ?? '∞'} → {h.newLimit ?? '∞'}</td>
                    <td>{h.previousPolicy || '—'} → {h.newPolicy || '—'}</td>
                    <td>{h.temporary ? `+${h.tempExtra} until ${formatDate(h.tempUntil)}` : '—'}</td>
                    <td className="text-ink-muted">{h.reason || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
