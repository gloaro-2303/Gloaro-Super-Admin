import { useState } from 'react';
import { CalendarPlus, RefreshCw, Repeat } from 'lucide-react';
import { api } from '../../../api';
import {
  Badge, Button, Card, EmptyState, ErrorState, Modal, Spinner, StatusPill,
} from '../../../components/ui';
import {
  BILLING_CYCLES, STATUS_MAP, formatDate, formatWhen, money, statusLabel, usePlatformAccess, usePlatformQuery,
} from '../lib';
import {
  Field, InfoGrid, inputCls, usePlatformMutation,
} from '../components';

/** Subscription tab: current plan + frozen entitlement, assign/change plan, extend, renew, events. */
export function SubscriptionTab({ school }) {
  const { can } = usePlatformAccess();
  const query = usePlatformQuery(['school-subscription', school.id], `/platform/schools/${school.id}/subscription`);
  const plans = usePlatformQuery('plans', '/platform/plans', { status: 'active' });
  const [dialog, setDialog] = useState(null); // 'assign' | 'extend' | 'renew'
  const [form, setForm] = useState({});

  const assign = usePlatformMutation(
    () => api.post(`/platform/plans/${form.planId}/assign`, {
      schoolId: school.id, billingCycle: form.billingCycle, startDate: form.startDate || undefined, endDate: form.endDate || undefined, trial: Boolean(form.trial), reason: form.reason,
    }),
    { success: 'Plan assigned — entitlements were snapshotted', onSuccess: () => setDialog(null) },
  );
  const extend = usePlatformMutation(
    () => api.post(`/platform/schools/${school.id}/subscription/extend`, form.mode === 'months' ? { months: Number(form.months), reason: form.reason } : { endDate: form.endDate, reason: form.reason }),
    { success: 'Subscription extended', onSuccess: () => setDialog(null) },
  );
  const renew = usePlatformMutation(
    () => api.post(`/platform/schools/${school.id}/subscription/renew`, { billingCycle: form.billingCycle, reason: form.reason }),
    { success: 'Subscription renewed and a draft invoice created', onSuccess: () => setDialog(null) },
  );

  if (query.isLoading) return <Spinner />;
  if (query.error) return <ErrorState error={query.error} onRetry={() => query.refetch()} />;
  const { subscription, entitlement, events = [] } = query.data || {};
  const snap = entitlement?.snapshot || entitlement || {};
  const planList = Array.isArray(plans.data) ? plans.data : [];

  const open = (kind) => {
    setForm({
      planId: subscription?.planId || '', billingCycle: subscription?.billingCycle || 'annual', mode: 'months', months: 12, endDate: '', reason: '', trial: false,
    });
    setDialog(kind);
  };

  const dialogs = {
    assign: { title: subscription ? 'Change plan' : 'Assign plan', run: assign, ok: form.planId },
    extend: { title: 'Extend validity', run: extend, ok: form.reason?.trim() && (form.mode === 'months' ? Number(form.months) > 0 : form.endDate) },
    renew: { title: 'Renew subscription', run: renew, ok: true },
  };
  const active = dialog ? dialogs[dialog] : null;

  return (
    <div className="space-y-4">
      <Card
        title="Current subscription"
        actions={(
          <div className="flex flex-wrap gap-2">
            <Button size="sm" disabled={!can('subscriptions.manage')} onClick={() => open('assign')}><Repeat size={14} /> {subscription ? 'Change plan' : 'Assign plan'}</Button>
            {subscription && can('subscriptions.manage') && <Button size="sm" variant="secondary" onClick={() => open('extend')}><CalendarPlus size={14} /> Extend</Button>}
            {subscription && can('subscriptions.manage') && <Button size="sm" variant="secondary" onClick={() => open('renew')}><RefreshCw size={14} /> Renew</Button>}
          </div>
        )}
      >
        {!subscription ? <EmptyState title="No plan assigned" description="Assign a plan to apply its modules, limits and pricing." className="py-4" /> : (
          <InfoGrid items={[
            ['Plan', <span key="p">{subscription.plan?.name || snap.name} <Badge tone="blue">v{entitlement?.planVersion ?? '—'}</Badge></span>],
            ['Status', <StatusPill key="s" status={subscription.status} map={STATUS_MAP} label={statusLabel(subscription.status)} />],
            ['Billing cycle', String(subscription.billingCycle || '').replace('_', '-')],
            ['Start', formatDate(subscription.startDate)],
            ['Expiry', formatDate(subscription.endDate)],
            ['Trial ends', formatDate(subscription.trialEndsAt)],
            ['Grace ends', formatDate(subscription.graceEndsAt)],
            ['Amount', money(subscription.amount)],
            ['Auto renew', subscription.autoRenew ? 'Yes' : 'No'],
          ]}
          />
        )}
      </Card>

      {entitlement && (
        <Card title="Entitlement snapshot" subtitle="Frozen copy of what this school bought. Editing the plan does not change it until a new version is applied.">
          <InfoGrid items={[
            ['Billing basis', snap.billingBasis],
            ['Per student / month', snap.perStudent ? money(snap.perStudent.monthly) : '—'],
            ['Max students', snap.limits?.maxStudents ?? '∞'],
            ['Max staff', snap.limits?.maxStaff ?? '∞'],
            ['Storage', snap.limits?.storageGb ? `${snap.limits.storageGb} GB` : '—'],
            ['Support', snap.supportLevel],
          ]}
          />
          <div className="mt-3 flex flex-wrap gap-1.5">{(snap.modules || entitlement.modules || []).map((k) => <Badge key={k} tone="green">{k}</Badge>)}</div>
        </Card>
      )}

      <Card title="Subscription history">
        {events.length === 0 ? <EmptyState title="No subscription events yet" className="py-4" /> : (
          <ul className="divide-y divide-line">
            {events.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span>
                  <Badge tone="purple">{e.type}</Badge>
                  {e.toVersion ? <span className="ml-2 text-ink-muted">v{e.fromVersion ?? '—'} → v{e.toVersion}</span> : null}
                  {e.toEndDate ? <span className="ml-2 text-ink-muted">until {formatDate(e.toEndDate)}</span> : null}
                  {e.reason ? <span className="ml-2 text-ink-muted">· {e.reason}</span> : null}
                </span>
                <span className="text-xs text-ink-muted">{formatWhen(e.createdAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Modal
        open={Boolean(active)}
        title={active?.title}
        onClose={() => setDialog(null)}
        footer={(
          <>
            <Button variant="secondary" onClick={() => setDialog(null)}>Cancel</Button>
            <Button onClick={() => active.run.mutate()} loading={active?.run.isPending} disabled={!active?.ok}>Save</Button>
          </>
        )}
      >
        <div className="space-y-3">
          {dialog === 'assign' && (
            <>
              <Field label="Plan" required>
                <select className={inputCls} value={form.planId} onChange={(e) => setForm({ ...form, planId: e.target.value })}>
                  <option value="">Select plan</option>
                  {planList.map((p) => <option key={p.id} value={p.id}>{p.name} (v{p.version ?? p.currentVersion ?? 1})</option>)}
                </select>
              </Field>
              <div className="grid gap-3 sm:grid-cols-3">
                <Field label="Billing cycle">
                  <select className={inputCls} value={form.billingCycle} onChange={(e) => setForm({ ...form, billingCycle: e.target.value })}>
                    {BILLING_CYCLES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </select>
                </Field>
                <Field label="Start"><input type="date" className={inputCls} value={form.startDate || ''} onChange={(e) => setForm({ ...form, startDate: e.target.value })} /></Field>
                <Field label="Expiry"><input type="date" className={inputCls} value={form.endDate || ''} onChange={(e) => setForm({ ...form, endDate: e.target.value })} /></Field>
              </div>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.trial} onChange={(e) => setForm({ ...form, trial: e.target.checked })} /> Trial</label>
            </>
          )}
          {dialog === 'extend' && (
            <>
              <div className="flex gap-4 text-sm">
                <label className="flex items-center gap-2"><input type="radio" checked={form.mode === 'months'} onChange={() => setForm({ ...form, mode: 'months' })} /> By months</label>
                <label className="flex items-center gap-2"><input type="radio" checked={form.mode === 'date'} onChange={() => setForm({ ...form, mode: 'date' })} /> To a date</label>
              </div>
              {form.mode === 'months'
                ? <Field label="Months"><input type="number" min="1" className={inputCls} value={form.months} onChange={(e) => setForm({ ...form, months: e.target.value })} /></Field>
                : <Field label="New expiry"><input type="date" className={inputCls} value={form.endDate} onChange={(e) => setForm({ ...form, endDate: e.target.value })} /></Field>}
            </>
          )}
          {dialog === 'renew' && (
            <Field label="Billing cycle">
              <select className={inputCls} value={form.billingCycle} onChange={(e) => setForm({ ...form, billingCycle: e.target.value })}>
                {BILLING_CYCLES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
              </select>
            </Field>
          )}
          <Field label="Reason" required={dialog === 'extend'}><textarea className={inputCls} rows={2} value={form.reason || ''} onChange={(e) => setForm({ ...form, reason: e.target.value })} /></Field>
        </div>
      </Modal>
    </div>
  );
}
