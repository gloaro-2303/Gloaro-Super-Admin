import { useEffect, useState } from 'react';
import { SavedViews } from './views/SavedViews'; // D2
import { Plus, Trash2 } from 'lucide-react';
import { api } from '../../api';
import {
  Button, DataTable, Drawer, Modal, Spinner, StatusPill, useServerTable,
} from '../../components/ui';
import {
  BILLING_CYCLES, PAYMENT_METHODS, PLATFORM, STATUS_MAP, formatDate, formatWhen, money, statusLabel, usePlatformAccess, usePlatformQuery,
} from './lib';
import {
  Field, InfoGrid, PrivilegedActionDialog, inputCls, usePlatformMutation,
} from './components';
// ---- C2 BEGIN ----
import { InvoiceC2Actions } from './billing-ops/InvoiceActions';
import { SchoolPicker } from './SchoolPicker'; // F1
import { useGlobalGroupFilter } from './data-hub/GroupFilterBar'; // FINAL4
// ---- C2 END ----

/*
 * Billing building blocks shared by the Invoices page and the school Billing tab (§4, B2 contract §9.3).
 * Issued invoices are immutable snapshots: the UI never edits one, only voids it or records payments.
 */

const today = () => new Date().toISOString().slice(0, 10);

/** Live quote (GET /platform/pricing/quote) + create invoice (POST /platform/invoices). */
export function CreateInvoiceModal({ open, onClose, schoolId: fixedSchoolId }) {
  const [form, setForm] = useState({});
  useEffect(() => {
    if (open) {
      setForm({
        schoolId: fixedSchoolId || '', billingCycle: 'monthly', periodStart: '', periodEnd: '', discountAmount: '', discountReason: '', extraCharges: [], dueAt: '', notes: '', issue: true,
      });
    }
  }, [open, fixedSchoolId]);
  const quote = usePlatformQuery(
    ['quote', form.schoolId, form.billingCycle],
    '/platform/pricing/quote',
    { schoolId: form.schoolId, billingCycle: form.billingCycle },
    Boolean(open && form.schoolId),
  );
  const create = usePlatformMutation(
    () => api.post('/platform/invoices', {
      schoolId: form.schoolId,
      billingCycle: form.billingCycle,
      periodStart: form.periodStart || undefined,
      periodEnd: form.periodEnd || undefined,
      discountAmount: form.discountAmount ? Number(form.discountAmount) : undefined,
      discountReason: form.discountReason || undefined,
      extraCharges: form.extraCharges.filter((c) => c.label && Number(c.amount)).map((c) => ({ label: c.label, amount: Number(c.amount) })),
      dueAt: form.dueAt || undefined,
      notes: form.notes || undefined,
      issue: Boolean(form.issue),
    }),
    { success: (res) => `Invoice ${res?.data?.code || ''} created`, onSuccess: onClose },
  );
  const q = quote.data;
  const extras = form.extraCharges || [];
  const extrasTotal = extras.reduce((s, c) => s + Number(c.amount || 0), 0);

  return (
    <Modal
      open={open}
      size="lg"
      title="Create invoice"
      description="The student count and prices are frozen into the invoice. Later changes never alter it."
      onClose={onClose}
      footer={(
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={() => create.mutate()} loading={create.isPending} disabled={!form.schoolId}>{form.issue ? 'Create & issue' : 'Save draft'}</Button>
        </>
      )}
    >
      <div className="space-y-3">
        {!fixedSchoolId && (
          <Field label="School" required>
            <SchoolPicker value={form.schoolId || ''} onChange={(schoolId) => setForm((x) => ({ ...x, schoolId }))} />
          </Field>
        )}
        <div className="grid gap-3 sm:grid-cols-3">
          <Field label="Billing cycle">
            <select className={inputCls} value={form.billingCycle || 'monthly'} onChange={(e) => setForm({ ...form, billingCycle: e.target.value })}>
              {BILLING_CYCLES.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
          </Field>
          <Field label="Period start"><input type="date" className={inputCls} value={form.periodStart || ''} onChange={(e) => setForm({ ...form, periodStart: e.target.value })} /></Field>
          <Field label="Period end"><input type="date" className={inputCls} value={form.periodEnd || ''} onChange={(e) => setForm({ ...form, periodEnd: e.target.value })} /></Field>
          <Field label="Discount (₹)"><input type="number" min="0" className={inputCls} value={form.discountAmount || ''} onChange={(e) => setForm({ ...form, discountAmount: e.target.value })} /></Field>
          <Field label="Discount reason" className="sm:col-span-2"><input className={inputCls} value={form.discountReason || ''} onChange={(e) => setForm({ ...form, discountReason: e.target.value })} /></Field>
          <Field label="Due date"><input type="date" className={inputCls} min={today()} value={form.dueAt || ''} onChange={(e) => setForm({ ...form, dueAt: e.target.value })} /></Field>
          <Field label="Notes" className="sm:col-span-2"><input className={inputCls} value={form.notes || ''} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
        </div>
        <div>
          <p className="mb-1 text-sm font-medium text-ink-body">Additional charges</p>
          {extras.map((c, i) => (
            <div key={i} className="mb-2 flex gap-2">
              <input className={inputCls} placeholder="Label" value={c.label} onChange={(e) => setForm({ ...form, extraCharges: extras.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)) })} aria-label="Charge label" />
              <input type="number" min="0" className={inputCls} placeholder="Amount" value={c.amount} onChange={(e) => setForm({ ...form, extraCharges: extras.map((x, j) => (j === i ? { ...x, amount: e.target.value } : x)) })} aria-label="Charge amount" />
              <Button variant="ghost" size="sm" onClick={() => setForm({ ...form, extraCharges: extras.filter((_, j) => j !== i) })} aria-label="Remove charge"><Trash2 size={14} /></Button>
            </div>
          ))}
          <Button size="sm" variant="secondary" onClick={() => setForm({ ...form, extraCharges: [...extras, { label: '', amount: '' }] })}><Plus size={14} /> Add charge</Button>
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={Boolean(form.issue)} onChange={(e) => setForm({ ...form, issue: e.target.checked })} /> Issue immediately (otherwise saved as draft)</label>
        {form.schoolId && (
          <div className="rounded-xl bg-surface-subtle p-3 text-sm">
            {quote.isLoading ? <Spinner /> : quote.error ? <p className="text-danger-700">Could not load the quote.</p> : q ? (
              <dl className="grid grid-cols-2 gap-1">
                <dt className="text-ink-muted">Basis</dt><dd>{q.basis === 'per_student' ? `${q.studentCount} students × ${money(q.unitPrice)}` : 'Flat plan price'}</dd>
                <dt className="text-ink-muted">Subtotal</dt><dd>{money(q.subtotal)}</dd>
                <dt className="text-ink-muted">Discount</dt><dd>− {money(Number(form.discountAmount || 0) || q.discount)}</dd>
                <dt className="text-ink-muted">Extra charges</dt><dd>{money(extrasTotal || q.extraCharges)}</dd>
                <dt className="text-ink-muted">GST ({q.taxRate}%)</dt><dd>{money(q.tax)}</dd>
                <dt className="font-semibold">Estimated total</dt><dd className="font-semibold">{money(q.total)}</dd>
              </dl>
            ) : null}
            <p className="mt-2 text-xs text-ink-muted">The final amount is calculated by the server when the invoice is created.</p>
          </div>
        )}
      </div>
    </Modal>
  );
}

/** Manual payment recording (POST /platform/payments) against an invoice. */
export function RecordPaymentModal({ invoice, onClose }) {
  const outstanding = invoice ? Math.max(0, Number(invoice.totalAmount ?? invoice.amount ?? 0) - Number(invoice.amountPaid || 0)) : 0;
  const [form, setForm] = useState({});
  useEffect(() => {
    if (invoice) setForm({ amount: outstanding || '', method: 'Manual', reference: '', paidAt: today(), notes: '' });
  }, [invoice, outstanding]);
  const record = usePlatformMutation(
    () => api.post('/platform/payments', {
      invoiceId: invoice.id, schoolId: invoice.schoolId, planName: invoice.planName, amount: Number(form.amount), method: form.method, reference: form.reference || undefined, paidAt: form.paidAt || undefined, notes: form.notes || undefined,
    }),
    { success: 'Payment recorded', onSuccess: onClose },
  );
  return (
    <Modal
      open={Boolean(invoice)}
      title={`Record payment — ${invoice?.code || ''}`}
      onClose={onClose}
      footer={(
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button onClick={() => record.mutate()} loading={record.isPending} disabled={!(Number(form.amount) > 0)}>Record payment</Button>
        </>
      )}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <p className="text-sm text-ink-muted sm:col-span-2">Outstanding: <strong>{money(outstanding)}</strong></p>
        <Field label="Amount (₹)" required><input type="number" min="0" className={inputCls} value={form.amount ?? ''} onChange={(e) => setForm({ ...form, amount: e.target.value })} /></Field>
        <Field label="Method">
          <select className={inputCls} value={form.method || 'Manual'} onChange={(e) => setForm({ ...form, method: e.target.value })}>
            {[...new Set([...PAYMENT_METHODS, 'Cheque', 'Bank Transfer', 'Cash'])].map((m) => <option key={m} value={m}>{m}</option>)}
          </select>
        </Field>
        <Field label="Reference / UTR"><input className={inputCls} value={form.reference || ''} onChange={(e) => setForm({ ...form, reference: e.target.value })} /></Field>
        <Field label="Paid on"><input type="date" className={inputCls} value={form.paidAt || ''} onChange={(e) => setForm({ ...form, paidAt: e.target.value })} /></Field>
        <Field label="Notes" className="sm:col-span-2"><input className={inputCls} value={form.notes || ''} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}

/** Invoice detail with line items and payments (GET /platform/invoices/:id). */
export function InvoiceDrawer({ invoiceId, onClose, onPay }) {
  const { can } = usePlatformAccess();
  const query = usePlatformQuery(['invoice', invoiceId], `/platform/invoices/${invoiceId}`, undefined, Boolean(invoiceId));
  const [voiding, setVoiding] = useState(false);
  const voidInvoice = usePlatformMutation(
    ({ reason }) => api.post(`/platform/invoices/${invoiceId}/void`, { reason }),
    { success: 'Invoice voided', onError: () => true },
  );
  const inv = query.data;
  const lines = Array.isArray(inv?.lineItems) ? inv.lineItems : [];
  return (
    <Drawer open={Boolean(invoiceId)} title={inv ? `Invoice ${inv.code}` : 'Invoice'} onClose={onClose} size="lg">
      {query.isLoading || !inv ? <Spinner /> : (
        <div className="space-y-4">
          <InfoGrid items={[
            ['School', inv.school?.name || inv.schoolName],
            ['Status', <StatusPill key="s" status={inv.status} map={STATUS_MAP} label={statusLabel(inv.status)} />],
            ['Plan', inv.planName],
            ['Cycle', String(inv.billingCycle || '').replace('_', '-')],
            ['Period', inv.periodStart ? `${formatDate(inv.periodStart)} – ${formatDate(inv.periodEnd)}` : '—'],
            ['Students billed', inv.studentCount],
            ['Unit price', inv.unitPrice != null ? money(inv.unitPrice) : '—'],
            ['Due', formatDate(inv.dueAt || inv.dueDate)],
            ['Issued', formatDate(inv.issuedAt || inv.createdAt)],
          ]}
          />
          <table className="w-full text-sm">
            <thead><tr className="border-b border-line text-left text-xs text-ink-muted"><th className="py-1">Item</th><th className="text-right">Amount</th></tr></thead>
            <tbody>
              {lines.map((l, i) => <tr key={i} className="border-b border-line"><td className="py-1">{l.label || l.description}</td><td className="text-right">{money(l.amount)}</td></tr>)}
              <tr><td className="py-1 text-ink-muted">Subtotal</td><td className="text-right">{money(inv.subtotal ?? inv.amount)}</td></tr>
              {Number(inv.discountAmount) > 0 && <tr><td className="py-1 text-ink-muted">Discount{inv.discountReason ? ` (${inv.discountReason})` : ''}</td><td className="text-right">− {money(inv.discountAmount)}</td></tr>}
              <tr><td className="py-1 text-ink-muted">GST {inv.taxRate != null ? `(${inv.taxRate}%)` : ''}</td><td className="text-right">{money(inv.gstAmount)}</td></tr>
              <tr className="font-semibold"><td className="py-1">Total</td><td className="text-right">{money(inv.totalAmount ?? inv.amount)}</td></tr>
              <tr><td className="py-1 text-ink-muted">Paid</td><td className="text-right">{money(inv.amountPaid)}</td></tr>
            </tbody>
          </table>
          <div>
            <p className="mb-1 text-sm font-semibold">Payments</p>
            {(inv.payments || []).length === 0 ? <p className="text-sm text-ink-muted">No payments yet.</p> : (
              <ul className="divide-y divide-line text-sm">
                {inv.payments.map((p) => <li key={p.id} className="flex justify-between py-1.5"><span>{p.method}{p.reference ? ` · ${p.reference}` : ''}</span><span>{money(p.amount)} · {formatWhen(p.paidAt)}</span></li>)}
              </ul>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {can('billing.manage') && !['paid', 'void'].includes(inv.status) && <Button onClick={() => onPay(inv)}>Record payment</Button>}
            {can('billing.manage') && !['paid', 'void'].includes(inv.status) && Number(inv.amountPaid || 0) === 0 && <Button variant="danger" onClick={() => setVoiding(true)}>Void invoice</Button>}
          </div>
          {/* ---- C2 BEGIN ---- */}
          <InvoiceC2Actions invoice={inv} />
          {/* ---- C2 END ---- */}
          <PrivilegedActionDialog
            open={voiding}
            title={`Void ${inv.code}?`}
            message="The invoice stays in history marked void. This cannot be undone."
            confirmLabel="Void invoice"
            onClose={() => setVoiding(false)}
            onConfirm={({ reason }) => voidInvoice.mutateAsync({ reason })}
          />
        </div>
      )}
    </Drawer>
  );
}

const INVOICE_STATUSES = ['draft', 'issued', 'partially_paid', 'paid', 'overdue', 'void'];

/** Paginated invoice table; pass schoolId to scope it to one school. */
export function InvoiceTable({ schoolId, toolbar }) {
  const [status, setStatus] = useState('');
  const [openId, setOpenId] = useState(null);
  const [paying, setPaying] = useState(null);
  const { params: groupScope } = useGlobalGroupFilter(); // FINAL4: global group filter (ignored when scoped to one school)
  const table = useServerTable({
    key: [PLATFORM, 'invoices-table', schoolId || 'all'],
    url: '/platform/invoices',
    params: { ...(schoolId ? { schoolId } : groupScope), ...(status ? { status } : {}) },
  });
  return (
    <>
      {!schoolId && <SavedViews scope="invoices" filters={{ status }} onApply={(saved) => setStatus(saved.status || '')} /> /* D2 */}
      <DataTable
        {...table.tableProps}
        searchPlaceholder="Search invoice code or school…"
        toolbar={(
          <div className="flex flex-wrap items-center gap-2">
            <select className={`${inputCls} w-auto py-1.5`} value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Invoice status">
              <option value="">All statuses</option>
              {INVOICE_STATUSES.map((s) => <option key={s} value={s}>{statusLabel(s)}</option>)}
            </select>
            {toolbar}
          </div>
        )}
        columns={[
          { key: 'code', header: 'Invoice' },
          ...(schoolId ? [] : [{ key: 'school', header: 'School', render: (r) => r.school?.name || r.schoolName || '—' }]),
          { key: 'planName', header: 'Plan' },
          { key: 'studentCount', header: 'Students', render: (r) => r.studentCount ?? '—' },
          { key: 'totalAmount', header: 'Total', render: (r) => money(r.totalAmount ?? r.amount) },
          { key: 'amountPaid', header: 'Paid', render: (r) => money(r.amountPaid) },
          { key: 'dueAt', header: 'Due', render: (r) => formatDate(r.dueAt || r.dueDate) },
          { key: 'status', header: 'Status', render: (r) => <StatusPill status={r.status} map={STATUS_MAP} label={statusLabel(r.status)} /> },
        ]}
        onRowClick={(r) => setOpenId(r.id)}
        rowActions={(r) => [
          { label: 'View', onClick: () => setOpenId(r.id) },
          ...(!['paid', 'void'].includes(r.status) ? [{ label: 'Record payment', onClick: () => setPaying(r) }] : []),
        ]}
        exportable
        exportFilename="invoices.csv"
        label="invoices"
        emptyTitle="No invoices"
      />
      <InvoiceDrawer invoiceId={openId} onClose={() => setOpenId(null)} onPay={(inv) => { setOpenId(null); setPaying(inv); }} />
      <RecordPaymentModal invoice={paying} onClose={() => setPaying(null)} />
    </>
  );
}
