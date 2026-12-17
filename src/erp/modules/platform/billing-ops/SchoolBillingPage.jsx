import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Link } from 'react-router-dom';
import {
  CreditCard, FileDown, Send,
} from 'lucide-react';
import { api, errorMessage } from '../../../api';
import {
  Badge, Button, Card, ErrorState, Modal, PageHeader, Spinner, StatusPill, Tabs, useNotify,
} from '../../../components/ui';
import { Field, UtilizationBar, inputCls } from '../components';
import { formatDate, money } from '../lib';
import {
  CYCLES, REQUEST_KINDS, balanceOf, download, payWithRazorpay, portalApi,
} from './lib';
import { SimpleTable } from './parts';
import { EstimateBreakdown } from './BillingOpsPage';

/*
 * C2 School Admin billing portal (/app/billing): current plan, usage, next-cycle estimate,
 * GST invoices (PDF) with online payment, payment history, plan-change requests and billing
 * details. API: /school/billing/* (School Admin only; other roles get 403 from the server).
 */

const KEY = 'school-billing';

function useSchoolBilling(path, params, enabled = true) {
  return useQuery({
    queryKey: [KEY, path, params || {}],
    queryFn: async () => (await api.get(`/school/billing/${path}`, { params })).data.data,
    enabled,
  });
}

function useRefresh() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: [KEY] });
}

function PayButton({ invoice, gateway, schoolName }) {
  const notify = useNotify();
  const refresh = useRefresh();
  const [busy, setBusy] = useState(false);
  if (!gateway?.configured || balanceOf(invoice) <= 0 || ['void', 'draft', 'paid'].includes(invoice.status)) return null;
  const pay = async () => {
    setBusy(true);
    try {
      const r = await payWithRazorpay({
        createOrder: portalApi.order(invoice.id), verify: portalApi.verify, name: schoolName, description: `Invoice ${invoice.code}`,
      });
      if (r) { notify.success(`Payment received for ${invoice.code}`); refresh(); }
    } catch (e) {
      notify.error(e?.response ? errorMessage(e) : e.message);
    } finally {
      setBusy(false);
    }
  };
  return <Button size="sm" onClick={pay} loading={busy}><CreditCard size={14} /> Pay {money(balanceOf(invoice))}</Button>;
}

function OverviewTab({ ov }) {
  const sub = ov.subscription;
  const ent = ov.entitlement;
  const est = ov.nextCycleEstimate;
  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card title="Current plan">
        {sub ? (
          <dl className="grid grid-cols-2 gap-2 text-sm">
            <dt className="text-ink-muted">Plan</dt><dd className="font-semibold">{sub.planName}</dd>
            <dt className="text-ink-muted">Status</dt><dd><StatusPill status={sub.status} /></dd>
            <dt className="text-ink-muted">Billing cycle</dt><dd>{CYCLES.find((c) => c.value === sub.billingCycle)?.label || sub.billingCycle}</dd>
            <dt className="text-ink-muted">Renews / ends</dt><dd>{formatDate(sub.endDate)} ({sub.daysLeft} days)</dd>
            <dt className="text-ink-muted">Auto-renew</dt><dd>{sub.autoRenew ? 'On' : 'Off'}</dd>
            {sub.graceEndsAt && <><dt className="text-ink-muted">Grace ends</dt><dd className="text-danger">{formatDate(sub.graceEndsAt)}</dd></>}
            {ent?.perStudentMonthly ? <><dt className="text-ink-muted">Per student / month</dt><dd>{money(ent.perStudentMonthly)}</dd></> : null}
          </dl>
        ) : <p className="text-sm text-ink-muted">No subscription yet. Send a plan request from the Plan changes tab.</p>}
        <p className="mt-3 text-xs"><Link className="text-primary hover:underline" to="/app/subscription-usage">See modules and usage details →</Link></p>
      </Card>
      <Card title="Usage">
        <div className="space-y-3">
          <UtilizationBar label="Students" used={ov.usage?.student?.used} limit={ov.usage?.student?.limit} />
          <UtilizationBar label="Staff" used={ov.usage?.staff?.used} limit={ov.usage?.staff?.limit} />
        </div>
      </Card>
      <Card title="Next cycle estimate">
        {est ? <EstimateBreakdown est={est} /> : <p className="text-sm text-ink-muted">Not available.</p>}
        <p className="mt-2 text-xs text-ink-muted">Based on today&apos;s active students; the invoice uses the count on the day it is issued.</p>
      </Card>
    </div>
  );
}

function InvoicesTab({ ov }) {
  const query = useSchoolBilling('invoices', { limit: 100 });
  const [open, setOpen] = useState(null);
  return (
    <>
      <SimpleTable
        query={query}
        rows={Array.isArray(query.data) ? query.data : []}
        empty="No invoices yet"
        onRowClick={setOpen}
        columns={[
          { key: 'code', label: 'Invoice' },
          { key: 'issuedAt', label: 'Issued', render: (i) => formatDate(i.issuedAt) },
          { key: 'period', label: 'Period', render: (i) => (i.periodStart ? `${formatDate(i.periodStart)} – ${formatDate(i.periodEnd)}` : '—') },
          { key: 'total', label: 'Total', align: 'right', render: (i) => money(i.totalAmount ?? i.total) },
          { key: 'balance', label: 'Balance', align: 'right', render: (i) => money(balanceOf(i)) },
          { key: 'dueAt', label: 'Due', render: (i) => formatDate(i.dueAt) },
          { key: 'status', label: 'Status', render: (i) => <StatusPill status={i.status} /> },
          {
            key: 'a',
            label: '',
            render: (i) => (
              <div className="flex gap-1" onClick={(e) => e.stopPropagation()} role="presentation">
                <Button size="sm" variant="ghost" aria-label={`Download ${i.code}`} onClick={() => download(`/school/billing/invoices/${i.id}/pdf`, { filename: `${i.code}.pdf` })}><FileDown size={15} /></Button>
                <PayButton invoice={i} gateway={ov.gateway} schoolName={ov.school?.name} />
              </div>
            ),
          },
        ]}
      />
      {open && <InvoiceModal id={open.id} ov={ov} onClose={() => setOpen(null)} />}
    </>
  );
}

function InvoiceModal({ id, ov, onClose }) {
  const q = useSchoolBilling(`invoices/${id}`);
  const inv = q.data;
  const lines = Array.isArray(inv?.lineItems) ? inv.lineItems : [];
  return (
    <Modal open size="lg" title={inv ? `Invoice ${inv.code}` : 'Invoice'} onClose={onClose}
      footer={inv && (
        <>
          <Button variant="secondary" onClick={() => download(`/school/billing/invoices/${inv.id}/pdf`, { filename: `${inv.code}.pdf` })}><FileDown size={15} /> Tax invoice PDF</Button>
          <PayButton invoice={inv} gateway={ov.gateway} schoolName={ov.school?.name} />
        </>
      )}
    >
      {q.isLoading || !inv ? <Spinner /> : (
        <div className="space-y-3 text-sm">
          <table className="w-full">
            <tbody>
              {lines.map((l, i) => <tr key={i} className="border-b border-line"><td className="py-1">{l.label || l.description}</td><td className="text-right">{money(l.amount)}</td></tr>)}
              <tr><td className="py-1 text-ink-muted">GST</td><td className="text-right">{money(inv.gstAmount)}</td></tr>
              <tr className="font-semibold"><td className="py-1">Total</td><td className="text-right">{money(inv.totalAmount ?? inv.total)}</td></tr>
              {Number(inv.creditedAmount) > 0 && <tr><td className="py-1 text-ink-muted">Credit notes</td><td className="text-right">− {money(inv.creditedAmount)}</td></tr>}
              <tr><td className="py-1 text-ink-muted">Paid</td><td className="text-right">{money(inv.amountPaid)}</td></tr>
              {Number(inv.refundedAmount) > 0 && <tr><td className="py-1 text-ink-muted">Refunded</td><td className="text-right">{money(inv.refundedAmount)}</td></tr>}
              <tr className="font-semibold"><td className="py-1">Balance</td><td className="text-right">{money(balanceOf(inv))}</td></tr>
            </tbody>
          </table>
          {(inv.creditNotes || []).length > 0 && (
            <div>
              <p className="font-semibold">Credit notes</p>
              <ul className="divide-y divide-line">{inv.creditNotes.map((c) => <li key={c.id} className="flex justify-between py-1"><span>{c.code} · {c.reason}</span><span>{money(c.total)}</span></li>)}</ul>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

function PaymentsTab() {
  const q = useSchoolBilling('payments');
  return (
    <SimpleTable
      query={q}
      rows={Array.isArray(q.data) ? q.data : []}
      empty="No payments yet"
      columns={[
        { key: 'code', label: 'Receipt' },
        { key: 'paidAt', label: 'Date', render: (p) => formatDate(p.paidAt) },
        { key: 'method', label: 'Method' },
        { key: 'reference', label: 'Reference', render: (p) => p.reference || p.gatewayRef || '—' },
        { key: 'total', label: 'Amount (incl. GST)', align: 'right', render: (p) => money(Number(p.amount) + Number(p.gstAmount || 0)) },
        { key: 'status', label: 'Status', render: (p) => <StatusPill status={p.status} /> },
      ]}
    />
  );
}

function RequestsTab({ ov }) {
  const notify = useNotify();
  const refresh = useRefresh();
  const q = useSchoolBilling('requests');
  const plans = useSchoolBilling('plans');
  const [form, setForm] = useState({ kind: 'upgrade', planId: '', billingCycle: ov.subscription?.billingCycle || 'annual', couponCode: '', notes: '' });
  const [busy, setBusy] = useState(false);
  const needsPlan = ['upgrade', 'downgrade'].includes(form.kind);
  const estParams = useMemo(() => ({
    planId: needsPlan ? form.planId || undefined : ov.subscription?.planId, billingCycle: form.billingCycle, couponCode: form.couponCode || undefined, prorate: form.kind === 'upgrade' || undefined,
  }), [form, needsPlan, ov.subscription]);
  const est = useSchoolBilling('estimate', estParams, Boolean(estParams.planId));
  const pending = (Array.isArray(q.data) ? q.data : []).find((r) => ['pending', 'scheduled'].includes(r.status));
  const submit = async () => {
    setBusy(true);
    try {
      await api.post('/school/billing/requests', { kind: form.kind, planId: needsPlan ? form.planId : undefined, billingCycle: form.billingCycle, couponCode: form.couponCode || undefined, notes: form.notes || undefined });
      notify.success('Request sent to the platform team');
      refresh();
    } catch (e) { notify.error(errorMessage(e)); } finally { setBusy(false); }
  };
  const cancel = async (id) => {
    try { await api.post(`/school/billing/requests/${id}/cancel`); notify.success('Request cancelled'); refresh(); } catch (e) { notify.error(errorMessage(e)); }
  };
  const planList = plans.data?.plans || [];
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,420px)_1fr]">
      <Card title="Request a change">
        {pending ? (
          <div className="space-y-2 text-sm">
            <p>Request <strong>{pending.code}</strong> ({REQUEST_KINDS[pending.kind]}) is <StatusPill status={pending.status} />.</p>
            {pending.status === 'scheduled' && pending.effectiveAt && <p className="text-ink-muted">Takes effect on {formatDate(pending.effectiveAt)}.</p>}
            {pending.status === 'pending' && <Button variant="secondary" onClick={() => cancel(pending.id)}>Cancel request</Button>}
          </div>
        ) : (
          <div className="grid gap-3">
            <Field label="What do you need?">
              <select className={inputCls} value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
                {['upgrade', 'downgrade', 'renewal', 'cycle_change'].map((k) => <option key={k} value={k}>{REQUEST_KINDS[k]}</option>)}
              </select>
            </Field>
            {needsPlan && (
              <Field label="Plan" required>
                <select className={inputCls} value={form.planId} onChange={(e) => setForm({ ...form, planId: e.target.value })}>
                  <option value="">Choose…</option>
                  {planList.filter((p) => p.id !== ov.subscription?.planId).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                </select>
              </Field>
            )}
            <Field label="Billing cycle"><select className={inputCls} value={form.billingCycle} onChange={(e) => setForm({ ...form, billingCycle: e.target.value })}>{CYCLES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}</select></Field>
            <Field label="Coupon code"><input className={inputCls} value={form.couponCode} onChange={(e) => setForm({ ...form, couponCode: e.target.value.toUpperCase() })} /></Field>
            <Field label="Notes"><textarea rows={2} className={inputCls} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
            {est.isError && <ErrorState error={est.error} title="Could not estimate" />}
            {est.data && <div className="rounded border border-line p-3"><EstimateBreakdown est={est.data} />{est.data.proration?.credit > 0 && <p className="mt-1 text-xs text-ink-muted">Includes {money(est.data.proration.credit)} credit for unused days.</p>}</div>}
            <p className="text-xs text-ink-muted">
              {form.kind === 'upgrade' && 'Upgrades start as soon as they are approved; unused days on your current plan are credited.'}
              {form.kind === 'downgrade' && 'Downgrades take effect at the end of the current period.'}
              {form.kind === 'renewal' && 'A renewal invoice for the next period will be issued.'}
              {form.kind === 'cycle_change' && 'The new cycle applies from your next renewal.'}
            </p>
            <Button onClick={submit} loading={busy} disabled={needsPlan && !form.planId}><Send size={15} /> Send request</Button>
          </div>
        )}
      </Card>
      <Card title="Request history" padded={false} bodyClassName="p-2">
        <SimpleTable
          query={q}
          rows={Array.isArray(q.data) ? q.data : []}
          empty="No requests yet"
          columns={[
            { key: 'code', label: 'Request' },
            { key: 'kind', label: 'Type', render: (r) => REQUEST_KINDS[r.kind] || r.kind },
            { key: 'requestedPlanName', label: 'Plan' },
            { key: 'amount', label: 'Estimate', align: 'right', render: (r) => money(r.amount) },
            { key: 'status', label: 'Status', render: (r) => <StatusPill status={r.status} /> },
            { key: 'createdAt', label: 'Sent', render: (r) => formatDate(r.createdAt) },
          ]}
        />
      </Card>
    </div>
  );
}

function ProfileTab() {
  const notify = useNotify();
  const q = useSchoolBilling('profile');
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { if (q.isSuccess) setF({ legalName: '', gstin: '', billingEmail: '', billingPhone: '', address: '', city: '', state: '', pincode: '', poNumber: '', ...(q.data || {}) }); }, [q.isSuccess, q.data]);
  if (!f) return <Spinner />;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = async () => {
    setBusy(true);
    try {
      const body = Object.fromEntries(['legalName', 'gstin', 'billingEmail', 'billingPhone', 'address', 'city', 'state', 'pincode', 'poNumber'].map((k) => [k, f[k] || null]));
      if (!body.gstin) body.gstin = '';
      if (!body.billingEmail) body.billingEmail = '';
      await api.put('/school/billing/profile', body);
      notify.success('Billing details saved');
    } catch (e) { notify.error(errorMessage(e)); } finally { setBusy(false); }
  };
  return (
    <Card title="Billing details" subtitle="Printed on new tax invoices. Issued invoices keep the details they were issued with.">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Legal name"><input className={inputCls} value={f.legalName || ''} onChange={set('legalName')} /></Field>
        <Field label="GSTIN" hint="15 characters; leave empty if not registered"><input className={inputCls} value={f.gstin || ''} onChange={(e) => setF({ ...f, gstin: e.target.value.toUpperCase() })} /></Field>
        <Field label="Billing email"><input type="email" className={inputCls} value={f.billingEmail || ''} onChange={set('billingEmail')} /></Field>
        <Field label="Billing phone"><input className={inputCls} value={f.billingPhone || ''} onChange={set('billingPhone')} /></Field>
        <Field label="Address" className="sm:col-span-2"><input className={inputCls} value={f.address || ''} onChange={set('address')} /></Field>
        <Field label="City"><input className={inputCls} value={f.city || ''} onChange={set('city')} /></Field>
        <Field label="State" hint="Decides CGST + SGST or IGST"><input className={inputCls} value={f.state || ''} onChange={set('state')} /></Field>
        <Field label="PIN code"><input className={inputCls} value={f.pincode || ''} onChange={set('pincode')} /></Field>
        <Field label="PO number"><input className={inputCls} value={f.poNumber || ''} onChange={set('poNumber')} /></Field>
      </div>
      <div className="mt-3"><Button onClick={save} loading={busy}>Save</Button></div>
    </Card>
  );
}

export function SchoolBillingPage() {
  const [tab, setTab] = useState('overview');
  const ov = useSchoolBilling('overview');
  const d = ov.data;
  return (
    <div>
      <PageHeader title="Billing & Payments" subtitle="Your subscription, tax invoices, payments and plan changes" />
      {ov.isLoading && <Spinner />}
      {ov.isError && <ErrorState error={ov.error} onRetry={ov.refetch} />}
      {d && (
        <>
          {d.outstanding?.balance > 0 && (
            <div className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-card border border-warning-200 bg-warning-50 p-3 text-sm text-warning-700" role="status">
              <span><strong>{money(d.outstanding.balance)}</strong> due on {d.outstanding.count} invoice(s).</span>
              {!d.gateway?.configured && <Badge tone="amber">Online payment not enabled — contact the platform team</Badge>}
            </div>
          )}
          <Card padded={false} bodyClassName="p-3">
            <Tabs
              tabs={[
                { key: 'overview', label: 'Overview' },
                { key: 'invoices', label: 'Invoices', badge: d.outstanding?.count || null },
                { key: 'payments', label: 'Payments' },
                { key: 'requests', label: 'Plan changes' },
                { key: 'profile', label: 'Billing details' },
              ]}
              value={tab}
              onChange={setTab}
            />
            <div className="pt-4">
              {tab === 'overview' && <OverviewTab ov={d} />}
              {tab === 'invoices' && <InvoicesTab ov={d} />}
              {tab === 'payments' && <PaymentsTab />}
              {tab === 'requests' && <RequestsTab ov={d} />}
              {tab === 'profile' && <ProfileTab />}
            </div>
          </Card>
        </>
      )}
    </div>
  );
}
