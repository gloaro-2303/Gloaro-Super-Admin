import { useEffect, useMemo, useState } from 'react';
import {
  Calculator, FileDown, FileMinus, Play, Plus, Receipt,
} from 'lucide-react';
import { api } from '../../../api';
import {
  Badge, Button, Card, Modal, StatusPill, Tabs,
} from '../../../components/ui';
import { ConsoleHeader, consoleBtn } from '../ui';
import {
  formatDate, formatWhen, listOf, money, usePlatformAccess, usePlatformQuery,
} from '../lib';
import { Field, inputCls, usePlatformMutation } from '../components';
import { CYCLES, REQUEST_KINDS, download } from './lib';
import { SimpleTable } from './parts';
import { REFUND_METHODS, RefundPanel, RefundsTab, payoutMessage } from './Refunds'; // D1

/*
 * C2 Billing operations (Super Admin): plan-change requests with proration, coupons,
 * credit notes / refunds, dunning, quotations + estimator, and billing-ops settings.
 * Every number comes from /platform/billing*, /platform/coupons and /platform/quotations.
 */

const plansOf = (data) => listOf(data?.plans ?? data);

// ---------------------------------------------------------------- requests

function RequestsTab() {
  const { can } = usePlatformAccess();
  const [status, setStatus] = useState('pending');
  const query = usePlatformQuery('c2-requests', '/platform/billing/requests', status ? { status } : undefined);
  const [deciding, setDeciding] = useState(null);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        <select aria-label="Request status" className={inputCls + ' max-w-[200px]'} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">All</option>
          {['pending', 'scheduled', 'approved', 'rejected', 'cancelled'].map((s) => <option key={s} value={s}>{s}</option>)}
        </select>
      </div>
      <SimpleTable
        query={query}
        rows={listOf(query.data)}
        empty="No plan-change requests"
        columns={[
          { key: 'code', label: 'Request' },
          { key: 'schoolName', label: 'School' },
          { key: 'kind', label: 'Type', render: (r) => REQUEST_KINDS[r.kind] || r.kind },
          { key: 'requestedPlanName', label: 'Plan' },
          { key: 'billingCycle', label: 'Cycle', render: (r) => r.billingCycle || '—' },
          { key: 'amount', label: 'Estimate', align: 'right', render: (r) => money(r.amount) },
          { key: 'prorationCredit', label: 'Proration credit', align: 'right', render: (r) => (r.prorationCredit ? money(r.prorationCredit) : '—') },
          { key: 'status', label: 'Status', render: (r) => <StatusPill status={r.status} /> },
          { key: 'createdAt', label: 'Raised', render: (r) => formatDate(r.createdAt) },
          {
            key: 'actions',
            label: '',
            render: (r) => (can('subscriptions.manage') && r.status === 'pending'
              ? <Button size="sm" variant="secondary" onClick={() => setDeciding(r)}>Review</Button>
              : null),
          },
        ]}
      />
      {deciding && <DecideRequestModal request={deciding} onClose={() => setDeciding(null)} />}
    </div>
  );
}

function DecideRequestModal({ request, onClose }) {
  const [reason, setReason] = useState('');
  const [result, setResult] = useState(null);
  const proration = usePlatformQuery(['c2-proration', request.schoolId], `/platform/billing/schools/${request.schoolId}/proration`, undefined, request.kind === 'upgrade');
  const approve = usePlatformMutation(() => api.post(`/platform/billing/requests/${request.id}/approve`, { reason: reason || undefined }), { success: 'Request approved', onSuccess: (d) => setResult(d.data) });
  const reject = usePlatformMutation(() => api.post(`/platform/billing/requests/${request.id}/reject`, { reason: reason || undefined }), { success: 'Request rejected', onSuccess: onClose });
  const effect = {
    upgrade: 'The plan changes now. Unused days on the current period are credited on the upgrade invoice.',
    downgrade: 'Scheduled: the school stays on its plan until the period ends; the renewal invoice is priced on the new plan.',
    cycle_change: 'Scheduled for the next renewal.',
    renewal: 'A renewal invoice for the next period is issued now.',
  }[request.kind];
  return (
    <Modal
      open
      title={`${REQUEST_KINDS[request.kind] || 'Request'} ${request.code}`}
      description={`${request.schoolName} → ${request.requestedPlanName || 'current plan'}`}
      onClose={onClose}
      footer={result ? <Button onClick={onClose}>Done</Button> : (
        <>
          <Button variant="danger" onClick={() => reject.mutate()} loading={reject.isPending}>Reject</Button>
          <Button onClick={() => approve.mutate()} loading={approve.isPending}>Approve</Button>
        </>
      )}
    >
      {result ? (
        <div className="space-y-2 text-sm">
          <p>Status: <strong>{result.status}</strong></p>
          {result.invoice && <p>Invoice {result.invoice.code}: {money(result.invoice.total)} (discount {money(result.invoice.discountAmount)})</p>}
          {result.payLink?.path && <p className="break-all">Pay link: <code>{window.location.origin}{result.payLink.path}</code></p>}
        </div>
      ) : (
        <div className="space-y-3 text-sm">
          <p className="text-ink-muted">{effect}</p>
          <p>Estimated amount: <strong>{money(request.amount)}</strong></p>
          {request.kind === 'upgrade' && proration.data && (
            <p>Proration credit now: <strong>{money(proration.data.credit)}</strong> ({proration.data.daysLeft} of {proration.data.periodDays} days unused)</p>
          )}
          {request.notes && <p className="rounded bg-surface-sunken p-2">{request.notes}</p>}
          <Field label="Note (optional)"><input className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
        </div>
      )}
    </Modal>
  );
}

// ---------------------------------------------------------------- coupons

const emptyCoupon = { code: '', description: '', type: 'percent', value: '', maxDiscount: '', minAmount: '', validFrom: '', validUntil: '', maxRedemptions: '', perSchoolLimit: 1, planIds: [], cycles: [], isPublic: false };

export function couponPayload(f) {
  const num = (v) => (v === '' || v == null ? undefined : Number(v));
  return {
    code: f.code.trim(), description: f.description || undefined, type: f.type, value: Number(f.value),
    maxDiscount: num(f.maxDiscount), minAmount: num(f.minAmount), validFrom: f.validFrom || undefined, validUntil: f.validUntil || undefined,
    maxRedemptions: num(f.maxRedemptions), perSchoolLimit: Number(f.perSchoolLimit || 0), planIds: f.planIds, cycles: f.cycles, isPublic: Boolean(f.isPublic),
  };
}

function CouponsTab() {
  const { can } = usePlatformAccess();
  const query = usePlatformQuery('c2-coupons', '/platform/coupons');
  const plans = usePlatformQuery('plans', '/platform/plans');
  const [form, setForm] = useState(null);
  const create = usePlatformMutation(() => api.post('/platform/coupons', couponPayload(form)), { success: 'Coupon created', onSuccess: () => setForm(null) });
  const toggle = usePlatformMutation((c) => api.patch(`/platform/coupons/${c.id}`, { status: c.status === 'active' ? 'inactive' : 'active' }), { success: 'Coupon updated' });
  const planList = plansOf(plans.data);
  return (
    <div className="space-y-3">
      {can('billing.manage') && <Button onClick={() => setForm(emptyCoupon)}><Plus size={16} /> New coupon</Button>}
      <SimpleTable
        query={query}
        rows={listOf(query.data)}
        empty="No coupons yet"
        columns={[
          { key: 'code', label: 'Code', render: (c) => <span className="font-mono font-semibold">{c.code}</span> },
          { key: 'value', label: 'Discount', render: (c) => (c.type === 'percent' ? `${c.value}%${c.maxDiscount ? ` (max ${money(c.maxDiscount)})` : ''}` : money(c.value)) },
          { key: 'validity', label: 'Valid', render: (c) => `${c.validFrom ? formatDate(c.validFrom) : 'now'} – ${c.validUntil ? formatDate(c.validUntil) : 'open'}` },
          { key: 'redeemed', label: 'Used', render: (c) => `${c.redeemedCount}${c.maxRedemptions ? ` / ${c.maxRedemptions}` : ''}` },
          { key: 'scope', label: 'Scope', render: (c) => (c.planIds?.length ? `${c.planIds.length} plan(s)` : 'All plans') },
          { key: 'isPublic', label: 'Public', render: (c) => (c.isPublic ? <Badge tone="blue">Public</Badge> : '—') },
          { key: 'status', label: 'Status', render: (c) => <StatusPill status={c.status} /> },
          { key: 'a', label: '', render: (c) => (can('billing.manage') && c.status !== 'archived' ? <Button size="sm" variant="secondary" onClick={() => toggle.mutate(c)}>{c.status === 'active' ? 'Deactivate' : 'Activate'}</Button> : null) },
        ]}
      />
      {form && (
        <Modal
          open
          title="New coupon"
          onClose={() => setForm(null)}
          footer={<><Button variant="secondary" onClick={() => setForm(null)}>Cancel</Button><Button onClick={() => create.mutate()} loading={create.isPending} disabled={!form.code || !(Number(form.value) > 0)}>Create</Button></>}
        >
          <div className="grid gap-3 sm:grid-cols-2">
            <Field label="Code" required><input className={inputCls} value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} /></Field>
            <Field label="Type"><select className={inputCls} value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}><option value="percent">Percent</option><option value="flat">Flat amount</option></select></Field>
            <Field label={form.type === 'percent' ? 'Percent off' : 'Amount off (₹)'} required><input type="number" min="0" className={inputCls} value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value })} /></Field>
            {form.type === 'percent' && <Field label="Max discount (₹)"><input type="number" min="0" className={inputCls} value={form.maxDiscount} onChange={(e) => setForm({ ...form, maxDiscount: e.target.value })} /></Field>}
            <Field label="Minimum invoice (₹)"><input type="number" min="0" className={inputCls} value={form.minAmount} onChange={(e) => setForm({ ...form, minAmount: e.target.value })} /></Field>
            <Field label="Valid from"><input type="date" className={inputCls} value={form.validFrom} onChange={(e) => setForm({ ...form, validFrom: e.target.value })} /></Field>
            <Field label="Valid until"><input type="date" className={inputCls} value={form.validUntil} onChange={(e) => setForm({ ...form, validUntil: e.target.value })} /></Field>
            <Field label="Max redemptions (total)"><input type="number" min="1" className={inputCls} value={form.maxRedemptions} onChange={(e) => setForm({ ...form, maxRedemptions: e.target.value })} /></Field>
            <Field label="Uses per school" hint="0 = unlimited"><input type="number" min="0" className={inputCls} value={form.perSchoolLimit} onChange={(e) => setForm({ ...form, perSchoolLimit: e.target.value })} /></Field>
            <Field label="Description" className="sm:col-span-2"><input className={inputCls} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
            <fieldset className="sm:col-span-2 text-sm">
              <legend className="mb-1 font-medium">Only for plans (none = all)</legend>
              <div className="flex flex-wrap gap-3">
                {planList.map((p) => (
                  <label key={p.id} className="inline-flex items-center gap-1.5">
                    <input type="checkbox" checked={form.planIds.includes(p.id)} onChange={(e) => setForm({ ...form, planIds: e.target.checked ? [...form.planIds, p.id] : form.planIds.filter((x) => x !== p.id) })} />
                    {p.name}
                  </label>
                ))}
              </div>
            </fieldset>
            <label className="inline-flex items-center gap-2 text-sm sm:col-span-2">
              <input type="checkbox" checked={form.isPublic} onChange={(e) => setForm({ ...form, isPublic: e.target.checked })} />
              Usable on the public pricing estimator
            </label>
          </div>
        </Modal>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- credit notes

function CreditNotesTab() {
  const query = usePlatformQuery('c2-credit-notes', '/platform/billing/credit-notes', { limit: 100 });
  const [payout, setPayout] = useState(null); // D1
  return (
    <>
    {payout && <RefundPanel creditNote={payout} onClose={() => setPayout(null)} />}
    <SimpleTable
      query={query}
      rows={listOf(query.data)}
      empty="No credit notes issued"
      columns={[
        { key: 'code', label: 'Credit note' },
        { key: 'invoiceCode', label: 'Invoice' },
        { key: 'schoolName', label: 'School' },
        { key: 'amount', label: 'Taxable', align: 'right', render: (c) => money(c.amount) },
        { key: 'gstAmount', label: 'GST', align: 'right', render: (c) => money(c.gstAmount) },
        { key: 'total', label: 'Total', align: 'right', render: (c) => money(c.total) },
        { key: 'refundAmount', label: 'Refunded', align: 'right', render: (c) => (c.refundAmount ? `${money(c.refundAmount)}${c.refundReference ? ` · ${c.refundReference}` : ''}` : '—') },
        { key: 'reason', label: 'Reason' },
        { key: 'createdAt', label: 'Issued', render: (c) => formatDate(c.createdAt) },
        // D1: payout status / send / sync / settle manually
        { key: 'payout', label: 'Payout', render: (c) => (Number(c.refundAmount) > 0 ? <Button size="sm" variant="secondary" onClick={() => setPayout(c)}>Refund status</Button> : '—') },
      ]}
    />
    </>
  );
}

/** Credit note / refund on one invoice (used from the invoice drawer). */
export function CreditNoteModal({ invoice, onClose }) {
  const [form, setForm] = useState({ amount: '', refundAmount: '', refundMethod: '', refundReference: '', reason: '' });
  const save = usePlatformMutation(() => api.post(`/platform/billing/invoices/${invoice.id}/credit-notes`, {
    amount: Number(form.amount), refundAmount: form.refundAmount ? Number(form.refundAmount) : 0, refundMethod: form.refundMethod || undefined, refundReference: form.refundReference || undefined, reason: form.reason,
  }), { success: (d) => payoutMessage(d?.data?.payout) || 'Credit note issued', onSuccess: onClose }); // D1: payout result
  const rate = Number(invoice.taxRate ?? 18);
  const gst = Math.round(Number(form.amount || 0) * rate) / 100;
  return (
    <Modal
      open
      title={`Credit note on ${invoice.code}`}
      description="Credit notes are permanent. If the school has already paid, the credit must be refunded."
      onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={() => save.mutate()} loading={save.isPending} disabled={!(Number(form.amount) > 0) || form.reason.trim().length < 3}>Issue</Button></>}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Credit (taxable, ₹)" required hint={`GST ${money(gst)} · total ${money(Number(form.amount || 0) + gst)}`}><input type="number" min="0" className={inputCls} value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></Field>
        <Field label="Refund to school (₹)"><input type="number" min="0" className={inputCls} value={form.refundAmount} onChange={(e) => setForm({ ...form, refundAmount: e.target.value })} /></Field>
        <Field label="Refund method" hint={/razorpay/i.test(form.refundMethod) ? 'Sent to Razorpay against the original payment as soon as you issue' : undefined}><select className={inputCls} value={form.refundMethod} onChange={(e) => setForm({ ...form, refundMethod: e.target.value })} aria-label="Refund method">{REFUND_METHODS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}</select></Field>
        <Field label="Refund reference"><input className={inputCls} value={form.refundReference} onChange={(e) => setForm({ ...form, refundReference: e.target.value })} /></Field>
        <Field label="Reason" required className="sm:col-span-2"><input className={inputCls} value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}

// ---------------------------------------------------------------- dunning

function DunningTab() {
  const { can } = usePlatformAccess();
  const query = usePlatformQuery('c2-dunning', '/platform/billing/dunning', { limit: 100 });
  const [result, setResult] = useState(null);
  const runDunning = usePlatformMutation(() => api.post('/platform/billing/dunning/run'), { success: 'Dunning run finished', onSuccess: (d) => setResult({ kind: 'Dunning', ...d.data }) });
  const runRenewals = usePlatformMutation(() => api.post('/platform/billing/renewals/run'), { success: 'Renewal run finished', onSuccess: (d) => setResult({ kind: 'Renewals', ...d.data }) });
  return (
    <div className="space-y-3">
      {can('billing.manage') && (
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => runRenewals.mutate()} loading={runRenewals.isPending}><Play size={15} /> Run auto-renew now</Button>
          <Button variant="secondary" onClick={() => runDunning.mutate()} loading={runDunning.isPending}><Play size={15} /> Run dunning now</Button>
        </div>
      )}
      {result && (
        <p className="rounded bg-surface-sunken p-2 text-sm">
          {result.kind}: {result.created ? `${result.created.length} renewal invoice(s)` : ''}{result.sent ? `${result.sent.length} reminder(s), ${result.statusChanges?.length || 0} status change(s)` : ''}
        </p>
      )}
      <SimpleTable
        query={query}
        rows={listOf(query.data)}
        empty="No reminders sent yet"
        columns={[
          { key: 'invoiceCode', label: 'Invoice' },
          { key: 'schoolName', label: 'School' },
          { key: 'offsetDays', label: 'Step', render: (r) => (r.offsetDays < 0 ? `${-r.offsetDays} days before due` : r.offsetDays === 0 ? 'Due date' : `${r.offsetDays} days overdue`) },
          { key: 'inApp', label: 'In-app', align: 'right', render: (r) => r.inApp },
          { key: 'email', label: 'Email', render: (r) => <StatusPill status={r.email} /> },
          { key: 'createdAt', label: 'Sent', render: (r) => formatWhen(r.createdAt) },
        ]}
      />
    </div>
  );
}

// ---------------------------------------------------------------- quotations + estimator

export function EstimateBreakdown({ est }) {
  if (!est) return null;
  return (
    <table className="w-full text-sm">
      <tbody>
        <tr><td className="py-1 text-ink-muted">Subtotal</td><td className="text-right">{money(est.subtotal)}</td></tr>
        {Number(est.discount) > 0 && <tr><td className="py-1 text-ink-muted">Discount</td><td className="text-right">− {money(est.discount)}</td></tr>}
        <tr><td className="py-1 text-ink-muted">Taxable</td><td className="text-right">{money(est.taxable)}</td></tr>
        {est.gst?.type === 'intra'
          ? <><tr><td className="py-1 text-ink-muted">CGST</td><td className="text-right">{money(est.gst.cgst)}</td></tr><tr><td className="py-1 text-ink-muted">SGST</td><td className="text-right">{money(est.gst.sgst)}</td></tr></>
          : <tr><td className="py-1 text-ink-muted">IGST / GST</td><td className="text-right">{money(est.tax)}</td></tr>}
        <tr className="font-semibold"><td className="py-1">Total</td><td className="text-right">{money(est.total)}</td></tr>
        {est.perMonth != null && <tr><td className="py-1 text-ink-muted">Per month</td><td className="text-right">{money(est.perMonth)}</td></tr>}
        {est.perStudentPerMonth != null && <tr><td className="py-1 text-ink-muted">Per student / month (ex-GST)</td><td className="text-right">{money(est.perStudentPerMonth)}</td></tr>}
      </tbody>
    </table>
  );
}

function QuotationsTab() {
  const { can } = usePlatformAccess();
  const plans = usePlatformQuery('plans', '/platform/plans');
  const list = usePlatformQuery('c2-quotations', '/platform/quotations', { limit: 100 });
  const planList = plansOf(plans.data);
  const [form, setForm] = useState({ prospectName: '', prospectEmail: '', planId: '', billingCycle: 'annual', studentCount: 300, discountPercent: '', couponCode: '', state: '' });
  const [est, setEst] = useState(null);
  useEffect(() => { if (!form.planId && planList[0]) setForm((f) => ({ ...f, planId: planList[0].id })); }, [planList, form.planId]);
  const body = useMemo(() => ({
    planId: form.planId, billingCycle: form.billingCycle, studentCount: Number(form.studentCount || 0), discountPercent: form.discountPercent ? Number(form.discountPercent) : undefined,
    couponCode: form.couponCode || undefined, state: form.state || undefined,
  }), [form]);
  const estimate = usePlatformMutation(() => api.post('/platform/quotes/estimate', body), { invalidate: false, onSuccess: (d) => setEst(d.data) });
  const save = usePlatformMutation(() => api.post('/platform/quotations', { ...body, prospectName: form.prospectName, prospectEmail: form.prospectEmail || undefined }), { success: (d) => `Quotation ${d.data.code} saved` });
  const setStatus = usePlatformMutation(({ id, status }) => api.patch(`/platform/quotations/${id}/status`, { status }), { success: 'Quotation updated' });
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,420px)_1fr]">
      <Card title="Quote builder">
        <div className="grid gap-3">
          <Field label="Plan" required>
            <select className={inputCls} value={form.planId} onChange={(e) => setForm({ ...form, planId: e.target.value })}>
              {planList.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Billing cycle"><select className={inputCls} value={form.billingCycle} onChange={(e) => setForm({ ...form, billingCycle: e.target.value })}>{CYCLES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</select></Field>
            <Field label="Students"><input type="number" min="0" className={inputCls} value={form.studentCount} onChange={(e) => setForm({ ...form, studentCount: e.target.value })} /></Field>
            <Field label="Discount %"><input type="number" min="0" max="100" className={inputCls} value={form.discountPercent} onChange={(e) => setForm({ ...form, discountPercent: e.target.value })} /></Field>
            <Field label="Coupon"><input className={inputCls} value={form.couponCode} onChange={(e) => setForm({ ...form, couponCode: e.target.value.toUpperCase() })} /></Field>
          </div>
          <Field label="Buyer state" hint="Same state as seller → CGST + SGST, otherwise IGST"><input className={inputCls} value={form.state} onChange={(e) => setForm({ ...form, state: e.target.value })} /></Field>
          <Button variant="secondary" onClick={() => estimate.mutate()} loading={estimate.isPending} disabled={!form.planId}><Calculator size={15} /> Calculate</Button>
          {est && (
            <div className="rounded border border-line p-3">
              {est.couponError && <p className="mb-2 text-sm text-danger">{est.couponError}</p>}
              {est.warnings?.map((w) => <p key={w} className="mb-1 text-xs text-warning-700">{w}</p>)}
              <EstimateBreakdown est={est} />
            </div>
          )}
          {can('billing.manage') && (
            <>
              <Field label="Prospect / school name" required><input className={inputCls} value={form.prospectName} onChange={(e) => setForm({ ...form, prospectName: e.target.value })} /></Field>
              <Field label="Prospect email"><input type="email" className={inputCls} value={form.prospectEmail} onChange={(e) => setForm({ ...form, prospectEmail: e.target.value })} /></Field>
              <Button onClick={() => save.mutate()} loading={save.isPending} disabled={!form.planId || form.prospectName.trim().length < 2}>Save quotation</Button>
            </>
          )}
        </div>
      </Card>
      <Card title="Quotations" padded={false} bodyClassName="p-2">
        <SimpleTable
          query={list}
          rows={listOf(list.data)}
          empty="No quotations yet"
          columns={[
            { key: 'code', label: 'Quote' },
            { key: 'prospectName', label: 'Prospect' },
            { key: 'planName', label: 'Plan', render: (q) => q.planName || q.breakdown?.plan?.name || '—' },
            { key: 'studentCount', label: 'Students', align: 'right' },
            { key: 'total', label: 'Total', align: 'right', render: (q) => money(q.total) },
            { key: 'status', label: 'Status', render: (q) => <StatusPill status={q.expired ? 'expired' : q.status} /> },
            {
              key: 'a',
              label: '',
              render: (q) => (
                <div className="flex gap-1">
                  <Button size="sm" variant="ghost" aria-label={`Download ${q.code}`} onClick={() => download(`/platform/quotations/${q.id}/pdf`, { filename: `${q.code}.pdf` })}><FileDown size={15} /></Button>
                  {can('billing.manage') && q.status === 'draft' && <Button size="sm" variant="secondary" onClick={() => setStatus.mutate({ id: q.id, status: 'sent' })}>Mark sent</Button>}
                  {can('billing.manage') && q.status === 'sent' && <Button size="sm" variant="secondary" onClick={() => setStatus.mutate({ id: q.id, status: 'accepted' })}>Accepted</Button>}
                </div>
              ),
            },
          ]}
        />
      </Card>
    </div>
  );
}

// ---------------------------------------------------------------- settings

export function opsSettingsPayload(f) {
  const num = (v) => (v === '' || v == null ? undefined : Number(v));
  return {
    sellerState: f.sellerState || undefined, sacCode: f.sacCode || undefined, renewLeadDays: num(f.renewLeadDays),
    dunningOffsets: String(f.dunningOffsets || '').split(',').map((s) => s.trim()).filter(Boolean).map(Number).filter((x) => Number.isFinite(x)),
    paymentPendingAfterDays: num(f.paymentPendingAfterDays), graceAfterDays: num(f.graceAfterDays), graceDays: num(f.graceDays),
    autoApproveUpgrades: Boolean(f.autoApproveUpgrades), publicEstimator: Boolean(f.publicEstimator), quotationValidityDays: num(f.quotationValidityDays),
    gatewayFeePercent: num(f.gatewayFeePercent), gatewayFeeFixed: num(f.gatewayFeeFixed), gatewayFeeGstPercent: num(f.gatewayFeeGstPercent),
    messagingRates: Object.fromEntries(Object.entries(f.messagingRates || {}).map(([k, v]) => [k, Number(v || 0)])),
  };
}

function SettingsTab() {
  const { can } = usePlatformAccess();
  const query = usePlatformQuery('c2-ops-settings', '/platform/billing-ops/settings');
  const [form, setForm] = useState(null);
  useEffect(() => {
    if (query.data?.settings) setForm({ ...query.data.settings, dunningOffsets: (query.data.settings.dunningOffsets || []).join(', ') });
  }, [query.data]);
  const save = usePlatformMutation(() => api.put('/platform/billing-ops/settings', opsSettingsPayload(form)), { success: 'Settings saved' });
  const gw = query.data?.gateway;
  if (!form) return <SimpleTable query={query} rows={[]} columns={[]} />;
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const ro = !can('billing.manage');
  return (
    <div className="space-y-4">
      <Card title="Payment gateway (Razorpay)">
        <p className="text-sm">
          {gw?.configured ? <Badge tone="green">Configured · {gw.mode}</Badge> : <Badge tone="amber">Not configured</Badge>}{' '}
          {gw?.configured && !gw.webhookConfigured && <Badge tone="amber">Webhook secret missing</Badge>}
        </p>
        <p className="mt-2 text-xs text-ink-muted">Keys are read from PLATFORM_RAZORPAY_KEY_ID / _KEY_SECRET / _WEBHOOK_SECRET on the server. Webhook URL: <code>/api/v1/webhooks/razorpay-platform</code></p>
      </Card>
      <Card title="Invoicing, renewals and dunning">
        <fieldset disabled={ro} className="grid gap-3 sm:grid-cols-3">
          <Field label="Seller state (for CGST/SGST vs IGST)"><input className={inputCls} value={form.sellerState || ''} onChange={set('sellerState')} /></Field>
          <Field label="SAC code"><input className={inputCls} value={form.sacCode || ''} onChange={set('sacCode')} /></Field>
          <Field label="Renewal invoice lead (days)"><input type="number" className={inputCls} value={form.renewLeadDays ?? ''} onChange={set('renewLeadDays')} /></Field>
          <Field label="Reminder schedule (days vs due)" hint="e.g. -7, -3, 0, 3, 7"><input className={inputCls} value={form.dunningOffsets} onChange={set('dunningOffsets')} /></Field>
          <Field label="Payment pending after (days overdue)"><input type="number" className={inputCls} value={form.paymentPendingAfterDays ?? ''} onChange={set('paymentPendingAfterDays')} /></Field>
          <Field label="Grace after (days overdue)"><input type="number" className={inputCls} value={form.graceAfterDays ?? ''} onChange={set('graceAfterDays')} /></Field>
          <Field label="Grace length (days)"><input type="number" className={inputCls} value={form.graceDays ?? ''} onChange={set('graceDays')} /></Field>
          <Field label="Quotation validity (days)"><input type="number" className={inputCls} value={form.quotationValidityDays ?? ''} onChange={set('quotationValidityDays')} /></Field>
          <div className="flex flex-col gap-2 text-sm">
            <label className="inline-flex items-center gap-2"><input type="checkbox" checked={Boolean(form.autoApproveUpgrades)} onChange={set('autoApproveUpgrades')} /> Auto-approve school upgrade requests</label>
            <label className="inline-flex items-center gap-2"><input type="checkbox" checked={Boolean(form.publicEstimator)} onChange={set('publicEstimator')} /> Public pricing estimator</label>
          </div>
        </fieldset>
      </Card>
      <Card title="Cost rates (auto-captured expenses)">
        <fieldset disabled={ro} className="grid gap-3 sm:grid-cols-3">
          <Field label="Gateway fee %"><input type="number" step="0.01" className={inputCls} value={form.gatewayFeePercent ?? ''} onChange={set('gatewayFeePercent')} /></Field>
          <Field label="Gateway fixed fee (₹)"><input type="number" step="0.01" className={inputCls} value={form.gatewayFeeFixed ?? ''} onChange={set('gatewayFeeFixed')} /></Field>
          <Field label="GST on gateway fee %"><input type="number" step="0.01" className={inputCls} value={form.gatewayFeeGstPercent ?? ''} onChange={set('gatewayFeeGstPercent')} /></Field>
          {Object.entries(form.messagingRates || {}).map(([k, v]) => (
            <Field key={k} label={`${k.replace('_', '-')} cost per message (₹)`}>
              <input type="number" step="0.001" className={inputCls} value={v} onChange={(e) => setForm({ ...form, messagingRates: { ...form.messagingRates, [k]: e.target.value } })} />
            </Field>
          ))}
        </fieldset>
      </Card>
      {!ro && <Button onClick={() => save.mutate()} loading={save.isPending}>Save settings</Button>}
    </div>
  );
}

// ---------------------------------------------------------------- page

export function BillingOpsPage() {
  const { can } = usePlatformAccess();
  const [tab, setTab] = useState('requests');
  const tabs = [
    { key: 'requests', label: 'Plan requests' },
    { key: 'coupons', label: 'Coupons' },
    { key: 'credit-notes', label: 'Credit notes' },
    { key: 'refunds', label: 'Refunds' }, // D1
    { key: 'dunning', label: 'Renewals & dunning' },
    { key: 'quotations', label: 'Quotations' },
    { key: 'settings', label: 'Settings' },
  ];
  return (
    <div>
      <ConsoleHeader
        theme="teal"
        icon={Receipt}
        title="Billing operations"
        subtitle="Plan changes with proration, coupons, credit notes and refunds, renewals, dunning and quotations"
        crumbs={[{ label: 'Home', to: '/app' }, { label: 'Billing operations' }]}
        actions={can('billing.view') && (
          <>
            <button type="button" className={consoleBtn.ghost} onClick={() => download('/platform/billing/export/invoices', { format: 'xlsx' })}><FileDown size={16} /> Invoices</button>
            <button type="button" className={consoleBtn.ghost} onClick={() => download('/platform/billing/export/payments', { format: 'xlsx' })}><FileDown size={16} /> Payments</button>
            <button type="button" className={consoleBtn.ghost} onClick={() => download('/platform/billing/export/subscriptions', { format: 'xlsx' })}><FileDown size={16} /> Subscriptions</button>
            <button type="button" className={consoleBtn.ghost} onClick={() => download('/platform/billing/export/credit-notes', { format: 'csv' })}><FileMinus size={16} /> Credit notes</button>
          </>
        )}
      />
      <Card padded={false} bodyClassName="p-3">
        <Tabs tabs={tabs} value={tab} onChange={setTab} />
        <div className="pt-4">
          {tab === 'requests' && <RequestsTab />}
          {tab === 'coupons' && <CouponsTab />}
          {tab === 'credit-notes' && <CreditNotesTab />}
          {tab === 'refunds' && <RefundsTab />}
          {tab === 'dunning' && <DunningTab />}
          {tab === 'quotations' && <QuotationsTab />}
          {tab === 'settings' && <SettingsTab />}
        </div>
      </Card>
    </div>
  );
}

