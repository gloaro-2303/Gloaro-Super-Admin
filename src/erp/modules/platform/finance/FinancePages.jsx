import { useEffect, useMemo, useState } from 'react';
import {
  Check, FileDown, Landmark, Paperclip, PieChart as PieIcon, Plus, Scale, Trash2, Wallet, X,
} from 'lucide-react';
import {
  Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { api } from '../../../api';
import {
  Badge, Button, Card, ErrorState, Modal, Spinner, StatusPill,
} from '../../../components/ui';
import { ConsoleHeader, consoleBtn } from '../ui';
import {
  formatDate, listOf, money, usePlatformAccess, usePlatformQuery,
} from '../lib';
import { Field, inputCls, usePlatformMutation } from '../components';
import { download, monthKeyOf, pct } from '../billing-ops/lib';
import { SchoolPicker } from '../SchoolPicker'; // F1
import {
  Metric, RangePicker, SimpleTable, rangeQueryParams,
} from '../billing-ops/parts';
import { GroupFilterBar, useGlobalGroupFilter } from '../data-hub/GroupFilterBar'; // FINAL4 global group filter

/*
 * C2 platform finance (Super Admin "Finance"): expenses with approval and receipts, budgets,
 * Profit & Loss and profitability. Permissions: billing.expenses (manage) /
 * billing.expenses.view (read). Every figure is computed by /platform/finance/* on the server.
 */

const PIE = ['#4f46e5', '#0ea5e9', '#16a34a', '#f59e0b', '#dc2626', '#8b5cf6', '#14b8a6', '#ec4899', '#64748b', '#84cc16', '#f97316', '#06b6d4', '#a855f7', '#22c55e', '#eab308'];
const AXIS = { fontSize: 12, fill: 'currentColor' };
const today = () => new Date().toISOString().slice(0, 10);
const short = (v) => (Math.abs(v) >= 100000 ? `${(v / 100000).toFixed(1)}L` : Math.abs(v) >= 1000 ? `${(v / 1000).toFixed(0)}k` : String(Math.round(v)));

function useCategories() {
  const q = usePlatformQuery('c2-fin-categories', '/platform/finance/categories');
  return { ...q, list: listOf(q.data) };
}

// ---------------------------------------------------------------- expenses

const blankExpense = () => ({
  date: today(), categoryId: '', vendor: '', description: '', amount: '', taxAmount: '', paymentMethod: '', reference: '', isPaid: true,
  costType: 'one_time', recurrence: 'monthly', recurrenceEnd: '', allocationType: '', schoolId: '', planId: '', isCapitalized: false, amortizationMonths: '', notes: '',
});

/** Form state → API body (exported for tests). */
// ---- E1 BEGIN ----
const CONFIDENCE_TONE = { high: 'green', medium: 'amber', low: 'gray' };
const METHOD_TEXT = {
  trailing: 'Average of the last three full months.',
  blended: 'Blend of the months recorded so far and the current monthly run-rate (live subscriptions, recurring and amortised costs).',
  'run-rate': 'Current monthly run-rate only: live subscription MRR against recurring and amortised costs. No full month of history yet.',
};
export function BreakEvenBasis({ k }) {
  if (!k) return null;
  return (
    <div className="rounded-lg border border-line bg-surface-subtle p-3 text-sm" data-testid="break-even-basis">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-semibold text-ink-strong">Break-even estimate</span>
        <Badge tone={CONFIDENCE_TONE[k.confidence] || 'gray'}>{k.confidence} confidence</Badge>
        <Badge tone="blue">{k.method}</Badge>
        <span className="text-xs text-ink-muted">{k.dataMonths} month{k.dataMonths === 1 ? '' : 's'} of history</span>
      </div>
      <p className="mt-1 text-xs text-ink-muted">{METHOD_TEXT[k.method] || ''}</p>
      {k.explanation && <p className="mt-1">{k.explanation}</p>}
      {k.runRate && (
        <p className="mt-1 text-xs text-ink-muted">
          Run-rate: MRR {money(k.runRate.mrr)} · fixed {money(k.runRate.fixedCosts)} · variable {money(k.runRate.variableCosts)} per month
          {k.trailing ? ` · Recorded average: revenue ${money(k.trailing.monthlyRevenue)}, costs ${money(k.trailing.monthlyFixedCosts + k.trailing.monthlyVariableCosts)}` : ''}
        </p>
      )}
    </div>
  );
}
// ---- E1 END ----

export function expensePayload(f) {
  const body = {
    date: f.date, categoryId: f.categoryId, vendor: f.vendor || undefined, description: f.description.trim(), amount: Number(f.amount), taxAmount: Number(f.taxAmount || 0),
    paymentMethod: f.paymentMethod || undefined, reference: f.reference || undefined, isPaid: Boolean(f.isPaid), costType: f.costType, notes: f.notes || undefined,
    allocationType: f.allocationType || null, schoolId: f.allocationType === 'school' ? f.schoolId || null : null, planId: f.allocationType === 'plan' ? f.planId || null : null,
    isCapitalized: Boolean(f.isCapitalized), amortizationMonths: f.isCapitalized ? Number(f.amortizationMonths) : null,
  };
  if (f.costType === 'recurring') {
    body.recurrence = f.recurrence;
    body.recurrenceEnd = f.recurrenceEnd || null;
  }
  return body;
}

function ExpenseModal({ onClose, categories }) {
  const [f, setF] = useState(blankExpense);
  useEffect(() => { if (!f.categoryId && categories[0]) setF((x) => ({ ...x, categoryId: categories[0].id })); }, [categories, f.categoryId]);
  const plans = usePlatformQuery('plans', '/platform/plans', undefined, f.allocationType === 'plan');
  const save = usePlatformMutation(() => api.post('/platform/finance/expenses', expensePayload(f)), {
    success: (d) => (d.data.approvalStatus === 'pending' ? 'Expense recorded — waiting for approval' : 'Expense recorded'), onSuccess: onClose,
  });
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const valid = f.categoryId && f.description.trim().length >= 2 && Number(f.amount) > 0 && (!f.isCapitalized || Number(f.amortizationMonths) > 0)
    && (f.allocationType !== 'school' || f.schoolId) && (f.allocationType !== 'plan' || f.planId);
  return (
    <Modal
      open
      size="lg"
      title="Record expense"
      onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={() => save.mutate()} loading={save.isPending} disabled={!valid}>Save</Button></>}
    >
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Date" required><input type="date" className={inputCls} value={f.date} onChange={set('date')} /></Field>
        <Field label="Category" required>
          <select className={inputCls} value={f.categoryId} onChange={set('categoryId')}>{categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
        </Field>
        <Field label="Vendor"><input className={inputCls} value={f.vendor} onChange={set('vendor')} /></Field>
        <Field label="Description" required className="sm:col-span-3"><input className={inputCls} value={f.description} onChange={set('description')} /></Field>
        <Field label="Amount ex-GST (₹)" required><input type="number" min="0" step="0.01" className={inputCls} value={f.amount} onChange={set('amount')} /></Field>
        <Field label="GST / input tax (₹)"><input type="number" min="0" step="0.01" className={inputCls} value={f.taxAmount} onChange={set('taxAmount')} /></Field>
        <Field label="Payment method"><input className={inputCls} value={f.paymentMethod} onChange={set('paymentMethod')} /></Field>
        <Field label="Reference"><input className={inputCls} value={f.reference} onChange={set('reference')} /></Field>
        <Field label="Cost type">
          <select className={inputCls} value={f.costType} onChange={set('costType')}><option value="one_time">One-time</option><option value="recurring">Recurring</option></select>
        </Field>
        {f.costType === 'recurring' ? (
          <>
            <Field label="Repeats"><select className={inputCls} value={f.recurrence} onChange={set('recurrence')}><option value="monthly">Monthly</option><option value="quarterly">Quarterly</option><option value="annual">Annually</option></select></Field>
            <Field label="Ends (optional)"><input type="date" className={inputCls} value={f.recurrenceEnd} onChange={set('recurrenceEnd')} /></Field>
          </>
        ) : <div className="hidden sm:block sm:col-span-1" />}
        <Field label="Allocate to">
          <select className={inputCls} value={f.allocationType} onChange={set('allocationType')}><option value="">Shared overhead</option><option value="school">A school</option><option value="plan">A plan</option></select>
        </Field>
        {f.allocationType === 'school' && (
          <Field label="School" required><SchoolPicker value={f.schoolId} onChange={(schoolId) => setF((x) => ({ ...x, schoolId }))} /></Field>
        )}
        {f.allocationType === 'plan' && (
          <Field label="Plan" required><select className={inputCls} value={f.planId} onChange={set('planId')}><option value="">Choose…</option>{listOf(plans.data?.plans ?? plans.data).map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></Field>
        )}
        <div className="flex flex-col gap-2 text-sm sm:col-span-3">
          <label className="inline-flex items-center gap-2"><input type="checkbox" checked={f.isPaid} onChange={set('isPaid')} /> Already paid</label>
          <label className="inline-flex items-center gap-2"><input type="checkbox" checked={f.isCapitalized} onChange={set('isCapitalized')} /> Capitalised project cost (spread over months in the P&amp;L)</label>
        </div>
        {f.isCapitalized && <Field label="Amortise over (months)" required><input type="number" min="1" max="120" className={inputCls} value={f.amortizationMonths} onChange={set('amortizationMonths')} /></Field>}
        <Field label="Notes" className="sm:col-span-3"><textarea rows={2} className={inputCls} value={f.notes} onChange={set('notes')} /></Field>
      </div>
    </Modal>
  );
}

function ReceiptButton({ expense, canManage }) {
  const [busy, setBusy] = useState(false);
  const upload = usePlatformMutation((file) => {
    const fd = new FormData();
    fd.append('receipt', file);
    return api.post(`/platform/finance/expenses/${expense.id}/receipt`, fd);
  }, { success: 'Receipt attached' });
  if (expense.hasAttachment) {
    return <Button size="sm" variant="ghost" aria-label={`Receipt for ${expense.code}`} onClick={async () => { setBusy(true); try { await download(`/platform/finance/expenses/${expense.id}/receipt`, { filename: `${expense.code}-receipt` }); } finally { setBusy(false); } }} loading={busy}><Paperclip size={15} /></Button>;
  }
  if (!canManage || expense.source) return null;
  return (
    <label className="inline-flex cursor-pointer items-center text-xs text-primary hover:underline">
      <input type="file" accept="application/pdf,image/png,image/jpeg,image/webp" className="sr-only" onChange={(e) => { const file = e.target.files?.[0]; if (file) upload.mutate(file); e.target.value = ''; }} />
      Attach
    </label>
  );
}

export function ExpensesPage() {
  const { can, me } = usePlatformAccess();
  const canManage = can('billing.expenses');
  const cats = useCategories();
  const [filters, setFilters] = useState({ from: '', to: '', categoryId: '', status: '', source: '', q: '' });
  const [creating, setCreating] = useState(false);
  const [deleting, setDeleting] = useState(null);
  const params = useMemo(() => Object.fromEntries(Object.entries({ ...filters, limit: 200 }).filter(([, v]) => v !== '')), [filters]);
  const query = usePlatformQuery('c2-expenses', '/platform/finance/expenses', params);
  const decide = usePlatformMutation(({ id, decision }) => api.post(`/platform/finance/expenses/${id}/decision`, { decision }), { success: (_d, v) => (v.decision === 'approve' ? 'Expense approved' : 'Expense rejected') });
  const remove = usePlatformMutation(({ id, reason }) => api.delete(`/platform/finance/expenses/${id}`, { data: { reason } }), { success: 'Expense deleted', onSuccess: () => setDeleting(null) });
  const rows = listOf(query.data);
  const totals = rows.reduce((t, e) => ({ amount: t.amount + e.amount, tax: t.tax + e.taxAmount }), { amount: 0, tax: 0 });
  const pending = rows.filter((e) => e.approvalStatus === 'pending').length;
  const set = (k) => (e) => setFilters({ ...filters, [k]: e.target.value });
  return (
    <div>
      <ConsoleHeader
        theme="rose"
        icon={Wallet}
        title="Expenses"
        subtitle="Running costs of the platform: hosting, salaries, providers, project cost and more"
        crumbs={[{ label: 'Home', to: '/app' }, { label: 'Finance' }, { label: 'Expenses' }]}
        loading={query.isLoading}
        stats={[
          { label: 'Shown (ex-GST)', value: money(totals.amount) },
          { label: 'Input GST', value: money(totals.tax) },
          { label: 'Entries', value: rows.length },
          { label: 'Waiting approval', value: pending },
        ]}
        actions={(
          <>
            <button type="button" className={consoleBtn.ghost} onClick={() => download('/platform/finance/expenses', { params, format: 'xlsx' })}><FileDown size={16} /> Excel</button>
            {canManage && <button type="button" className={consoleBtn.solid} onClick={() => setCreating(true)}><Plus size={16} /> Record expense</button>}
          </>
        )}
      />
      <Card padded={false} bodyClassName="p-3">
        <div className="mb-3 grid gap-2 sm:grid-cols-3 lg:grid-cols-6">
          <input aria-label="From date" type="date" className={inputCls} value={filters.from} onChange={set('from')} />
          <input aria-label="To date" type="date" className={inputCls} value={filters.to} onChange={set('to')} />
          <select aria-label="Category" className={inputCls} value={filters.categoryId} onChange={set('categoryId')}><option value="">All categories</option>{cats.list.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <select aria-label="Approval" className={inputCls} value={filters.status} onChange={set('status')}><option value="">Any approval</option><option value="pending">Pending</option><option value="approved">Approved</option><option value="rejected">Rejected</option></select>
          <select aria-label="Source" className={inputCls} value={filters.source} onChange={set('source')}><option value="">Any source</option><option value="manual">Manual</option><option value="recurring">Recurring</option><option value="gateway_fee">Gateway fees</option><option value="messaging">Messaging</option></select>
          <input aria-label="Search" placeholder="Search…" className={inputCls} value={filters.q} onChange={set('q')} />
        </div>
        <SimpleTable
          query={query}
          rows={rows}
          empty="No expenses recorded"
          columns={[
            { key: 'date', label: 'Date', render: (e) => formatDate(e.date) },
            { key: 'code', label: 'Code' },
            { key: 'categoryName', label: 'Category' },
            {
              key: 'description',
              label: 'Description',
              render: (e) => (
                <div>
                  <p>{e.description}</p>
                  <p className="text-xs text-ink-muted">
                    {[e.vendor, e.costType === 'recurring' ? `recurring ${e.recurrence}` : null, e.isCapitalized ? `capex / ${e.amortizationMonths} mo` : null, e.allocationType ? `→ ${e.allocationType}` : null, e.source ? `auto: ${e.source}` : null].filter(Boolean).join(' · ')}
                  </p>
                </div>
              ),
            },
            { key: 'amount', label: 'Amount', align: 'right', render: (e) => money(e.amount) },
            { key: 'taxAmount', label: 'GST', align: 'right', render: (e) => money(e.taxAmount) },
            { key: 'isPaid', label: 'Paid', render: (e) => (e.isPaid ? <Badge tone="green">Paid</Badge> : <Badge tone="amber">Unpaid</Badge>) },
            { key: 'approvalStatus', label: 'Approval', render: (e) => <StatusPill status={e.approvalStatus} /> },
            { key: 'receipt', label: 'Receipt', render: (e) => <ReceiptButton expense={e} canManage={canManage} /> },
            {
              key: 'a',
              label: '',
              render: (e) => (
                <div className="flex gap-1">
                  {canManage && e.approvalStatus === 'pending' && (e.createdById !== me?.user?.id || me?.roleKey === 'super_admin') && (
                    <>
                      <Button size="sm" variant="ghost" aria-label={`Approve ${e.code}`} onClick={() => decide.mutate({ id: e.id, decision: 'approve' })}><Check size={15} /></Button>
                      <Button size="sm" variant="ghost" aria-label={`Reject ${e.code}`} onClick={() => decide.mutate({ id: e.id, decision: 'reject' })}><X size={15} /></Button>
                    </>
                  )}
                  {canManage && !e.source && <Button size="sm" variant="ghost" aria-label={`Delete ${e.code}`} onClick={() => setDeleting(e)}><Trash2 size={15} /></Button>}
                </div>
              ),
            },
          ]}
        />
      </Card>
      {creating && <ExpenseModal categories={cats.list} onClose={() => setCreating(false)} />}
      {deleting && <DeleteExpenseModal expense={deleting} onClose={() => setDeleting(null)} onConfirm={(reason) => remove.mutate({ id: deleting.id, reason })} busy={remove.isPending} />}
    </div>
  );
}

function DeleteExpenseModal({ expense, onClose, onConfirm, busy }) {
  const [reason, setReason] = useState('');
  return (
    <Modal open title={`Delete ${expense.code}?`} description="The entry is removed from reports; the audit log keeps a copy." onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant="danger" onClick={() => onConfirm(reason)} loading={busy} disabled={reason.trim().length < 3}>Delete</Button></>}
    >
      <Field label="Reason" required><input className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
    </Modal>
  );
}

// ---------------------------------------------------------------- budgets

export function BudgetsPage() {
  const { can } = usePlatformAccess();
  const [month, setMonth] = useState(monthKeyOf());
  const cats = useCategories();
  const budgets = usePlatformQuery('c2-budgets', '/platform/finance/budgets', { from: `${month}-01`, to: `${month}-28` });
  const pnl = usePlatformQuery('c2-pnl-budget', '/platform/finance/pnl', { range: 'custom', from: `${month}-01`, to: lastDay(month) });
  const [draft, setDraft] = useState({});
  useEffect(() => {
    const m = {};
    for (const b of listOf(budgets.data)) if (b.monthKey === month) m[b.categoryId] = String(b.amount);
    setDraft(m);
  }, [budgets.data, month]);
  const save = usePlatformMutation(() => api.put('/platform/finance/budgets', {
    items: cats.list.map((c) => ({ categoryId: c.id, month, amount: draft[c.id] === '' || draft[c.id] == null ? null : Number(draft[c.id]) })),
  }), { success: 'Budgets saved' });
  const actual = Object.fromEntries((pnl.data?.breakdown || []).map((b) => [b.categoryId, b.amount]));
  return (
    <div>
      <ConsoleHeader
        theme="amber"
        icon={Scale}
        title="Budgets"
        subtitle="Monthly budget per expense category, compared with actual spend"
        crumbs={[{ label: 'Home', to: '/app' }, { label: 'Finance' }, { label: 'Budgets' }]}
        actions={<input aria-label="Month" type="month" className={`${inputCls} w-44 text-ink-strong`} value={month} onChange={(e) => setMonth(e.target.value)} />}
      />
      <Card>
        <SimpleTable
          query={cats}
          rows={cats.list}
          columns={[
            { key: 'name', label: 'Category' },
            { key: 'kind', label: 'Kind', render: (c) => (c.key === 'taxes' ? 'Taxes' : c.kind === 'direct' ? 'Direct (cost of revenue)' : 'Operating') },
            {
              key: 'budget',
              label: 'Budget (₹)',
              render: (c) => (
                <input aria-label={`Budget for ${c.name}`} type="number" min="0" disabled={!can('billing.expenses')} className={`${inputCls} w-36`} value={draft[c.id] ?? ''} onChange={(e) => setDraft({ ...draft, [c.id]: e.target.value })} />
              ),
            },
            { key: 'actual', label: 'Actual', align: 'right', render: (c) => money(actual[c.id] || 0) },
            {
              key: 'variance',
              label: 'Variance',
              align: 'right',
              render: (c) => {
                const b = Number(draft[c.id] || 0);
                if (!b) return '—';
                const v = b - (actual[c.id] || 0);
                return <span className={v < 0 ? 'font-semibold text-danger' : 'text-success-700'}>{money(v)}</span>;
              },
            },
          ]}
        />
        {can('billing.expenses') && <div className="mt-3"><Button onClick={() => save.mutate()} loading={save.isPending}>Save budgets</Button></div>}
      </Card>
    </div>
  );
}

function lastDay(month) {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10);
}

// ---------------------------------------------------------------- P&L

export function PnlPage() {
  const [range, setRange] = useState({ range: 'month' });
  const params = rangeQueryParams(range);
  const query = usePlatformQuery('c2-pnl', '/platform/finance/pnl', params, Boolean(params));
  const p = query.data;
  const k = p?.kpis;
  return (
    <div>
      <ConsoleHeader
        theme="emerald"
        icon={Landmark}
        title="Profit & Loss"
        subtitle="Revenue collected (ex-GST, net of refunds) minus expenses, with margins, cash flow and break-even"
        crumbs={[{ label: 'Home', to: '/app' }, { label: 'Finance' }, { label: 'Profit & Loss' }]}
        loading={query.isLoading}
        stats={p ? [
          { label: 'Revenue', value: money(p.revenue.recognized) },
          { label: 'Expenses', value: money(p.expenses.total) },
          { label: 'Net profit', value: money(p.netProfit) },
          { label: 'Net margin', value: pct(p.margins.net) },
          { label: 'Net cash flow', value: money(p.cashFlow.net) },
        ] : []}
        actions={params && (
          <>
            <button type="button" className={consoleBtn.ghost} onClick={() => download('/platform/finance/pnl', { params, format: 'pdf' })}><FileDown size={16} /> PDF</button>
            <button type="button" className={consoleBtn.ghost} onClick={() => download('/platform/finance/pnl', { params, format: 'xlsx' })}><FileDown size={16} /> Excel</button>
            <button type="button" className={consoleBtn.ghost} onClick={() => download('/platform/finance/pnl', { params, format: 'csv' })}><FileDown size={16} /> CSV</button>
          </>
        )}
      />
      <Card className="mb-4"><RangePicker value={range} onChange={setRange} inputCls={inputCls} /></Card>
      {query.isLoading && <Spinner />}
      {query.isError && <ErrorState error={query.error} onRetry={query.refetch} />}
      {p && (
        <div className="space-y-4">
          <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <Card title="Statement">
              <table className="w-full text-sm">
                <tbody>
                  <PnlRow label="Revenue (collected, ex-GST, net of refunds)" value={p.revenue.recognized} strong />
                  <PnlRow label="Direct costs (hosting, providers, gateway…)" value={-p.expenses.direct} />
                  <PnlRow label="Gross profit" value={p.grossProfit} strong hint={pct(p.margins.gross)} />
                  <PnlRow label="Operating expenses" value={-p.expenses.operating} hint={p.expenses.amortisation ? `incl. ${money(p.expenses.amortisation)} amortised project cost` : null} />
                  <PnlRow label="Operating profit" value={p.operatingProfit} strong hint={pct(p.margins.operating)} />
                  <PnlRow label="Taxes / compliance" value={-p.expenses.taxes} />
                  <PnlRow label="Net profit" value={p.netProfit} strong hint={pct(p.margins.net)} />
                </tbody>
              </table>
              <div className="mt-3 grid gap-2 text-xs text-ink-muted sm:grid-cols-2">
                <p>Billed (taxable, net of credit notes): <strong className="text-ink-body">{money(p.revenue.billed)}</strong></p>
                <p>Collection rate: <strong className="text-ink-body">{pct(p.revenue.collectionRate)}</strong></p>
                <p>GST collected (pass-through): <strong className="text-ink-body">{money(p.revenue.outputGst)}</strong></p>
                <p>Refunds paid: <strong className="text-ink-body">{money(p.revenue.refunds)}</strong></p>
              </div>
            </Card>
            <Card title="Expenses by category">
              {p.breakdown.filter((b) => b.amount > 0).length === 0 ? <p className="text-sm text-ink-muted">No expenses in this period.</p> : (
                <div className="h-72 text-ink-muted">
                  <ResponsiveContainer>
                    <PieChart>
                      <Pie data={p.breakdown.filter((b) => b.amount > 0)} dataKey="amount" nameKey="name" innerRadius={55} outerRadius={95} paddingAngle={1}>
                        {p.breakdown.filter((b) => b.amount > 0).map((b, i) => <Cell key={b.categoryId} fill={PIE[i % PIE.length]} />)}
                      </Pie>
                      <Tooltip formatter={(v) => money(v)} />
                      <Legend />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </Card>
          </div>
          <Card title="Monthly trend">
            <div className="h-72 text-ink-muted">
              <ResponsiveContainer>
                <BarChart data={p.trend}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                  <XAxis dataKey="month" tick={AXIS} />
                  <YAxis tickFormatter={short} tick={AXIS} />
                  <Tooltip formatter={(v) => money(v)} />
                  <Legend />
                  <Bar dataKey="revenue" name="Revenue" fill="#16a34a" />
                  <Bar dataKey="expenses" name="Expenses" fill="#dc2626" />
                  <Bar dataKey="profit" name="Profit" fill="#4f46e5" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
          {/* ---- E1 BEGIN: how the break-even estimate was made ---- */}
          <BreakEvenBasis k={k} />
          {/* ---- E1 END ---- */}
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Metric label="Gross burn / month" value={money(k.grossBurnRate)} hint={k.dataMonths ? `Over ${k.dataMonths} month${k.dataMonths === 1 ? '' : 's'} of history` : 'No full month of history yet'} />
            <Metric label="Net burn / month" value={money(k.netBurnRate)} tone={k.netBurnRate > 0 ? 'bad' : 'good'} />
            <Metric label="Schools to break even" value={k.schoolsToBreakEven ?? 'Not yet'} hint={k.additionalSchoolsNeeded != null ? `${k.additionalSchoolsNeeded} more than today (${k.payingSchools} paying)${k.arpuBasis === 'plan-price' ? ' · estimated from plan prices' : ''}` : 'Contribution per school is not positive yet'} />
            <Metric label="Months to break even" value={k.monthsToBreakEven ?? 'Not at this rate'} hint={k.projectedBreakEvenDate ? `Around ${k.projectedBreakEvenDate} · cumulative ${money(k.cumulativeResult)}` : `Cumulative result ${money(k.cumulativeResult)}`} tone={k.cumulativeResult < 0 ? 'bad' : 'good'} />
            <Metric label="Students to break even" value={k.studentsToBreakEven ?? '—'} hint={k.additionalStudentsNeeded != null ? `${k.additionalStudentsNeeded} more than today (${k.billableStudents} billable)` : 'Needs paying schools with students'} />
            <Metric label="ARPU / month" value={money(k.arpu)} />
            <Metric label="Variable cost / school" value={money(k.variableCostPerSchool)} />
            <Metric label="Contribution / school" value={money(k.contributionPerSchool)} />
            <Metric label="Fixed costs / month" value={money(k.monthlyFixedCosts)} />
          </div>
          <Card title="Budget vs actual">
            <SimpleTable
              rowKey={(r) => r.categoryId}
              rows={p.breakdown}
              empty="No expenses or budgets in this period"
              columns={[
                { key: 'name', label: 'Category' },
                { key: 'amount', label: 'Actual', align: 'right', render: (r) => money(r.amount) },
                { key: 'share', label: 'Share', align: 'right', render: (r) => pct(r.share) },
                { key: 'budget', label: 'Budget', align: 'right', render: (r) => (r.budget ? money(r.budget) : '—') },
                { key: 'variance', label: 'Variance', align: 'right', render: (r) => (r.budget ? <span className={r.overBudget ? 'font-semibold text-danger' : 'text-success-700'}>{money(r.variance)}</span> : '—') },
                { key: 'inputTax', label: 'Input GST', align: 'right', render: (r) => money(r.inputTax) },
              ]}
            />
          </Card>
          <Card title="Cash flow">
            <SimpleTable
              rowKey={(r) => r.month}
              rows={p.trend}
              columns={[
                { key: 'month', label: 'Month' },
                { key: 'collected', label: 'Collected (incl. GST)', align: 'right', render: (r) => money(r.collected) },
                { key: 'paidOut', label: 'Paid out (expenses + refunds)', align: 'right', render: (r) => money(r.paidOut) },
                { key: 'netCash', label: 'Net cash', align: 'right', render: (r) => <span className={r.netCash < 0 ? 'text-danger' : ''}>{money(r.netCash)}</span> },
              ]}
            />
          </Card>
        </div>
      )}
    </div>
  );
}

function PnlRow({ label, value, strong, hint }) {
  return (
    <tr className={strong ? 'border-t border-line font-semibold' : ''}>
      <td className="py-1.5">{label}{hint && <span className="ml-2 text-xs font-normal text-ink-muted">{hint}</span>}</td>
      <td className={`py-1.5 text-right tabular-nums ${value < 0 && strong ? 'text-danger' : ''}`}>{money(value)}</td>
    </tr>
  );
}

// ---------------------------------------------------------------- profitability

export function ProfitabilityPage() {
  const [range, setRange] = useState({ range: 'month' });
  const { params: groupScope } = useGlobalGroupFilter(); // FINAL4
  const baseParams = rangeQueryParams(range);
  const params = baseParams ? { ...baseParams, ...groupScope } : baseParams;
  const query = usePlatformQuery('c2-profitability', '/platform/finance/profitability', params, Boolean(params));
  const d = query.data;
  return (
    <div>
      <ConsoleHeader
        theme="cyan"
        icon={PieIcon}
        title="Profitability"
        subtitle="Revenue minus direct cost, plan cost and a student-weighted share of overhead, per school and per plan"
        crumbs={[{ label: 'Home', to: '/app' }, { label: 'Finance' }, { label: 'Profitability' }]}
        loading={query.isLoading}
        stats={d ? [
          { label: 'Schools', value: d.bySchool.length },
          { label: 'Students', value: d.totalStudents },
          { label: 'Shared overhead', value: money(d.overheadPool) },
          { label: 'Loss-making schools', value: d.bySchool.filter((r) => r.profit < 0).length },
        ] : []}
        actions={params && <button type="button" className={consoleBtn.ghost} onClick={() => download('/platform/finance/profitability', { params, format: 'xlsx' })}><FileDown size={16} /> Excel</button>}
      />
      <GroupFilterBar /> {/* FINAL4 */}
      <Card className="mb-4"><RangePicker value={range} onChange={setRange} inputCls={inputCls} /></Card>
      {d && (
        <Card title="By plan" className="mb-4">
          <SimpleTable
            rowKey={(r) => r.planId || 'none'}
            rows={d.byPlan}
            columns={[
              { key: 'planName', label: 'Plan' },
              { key: 'schools', label: 'Schools', align: 'right' },
              { key: 'students', label: 'Students', align: 'right' },
              { key: 'revenue', label: 'Revenue', align: 'right', render: (r) => money(r.revenue) },
              { key: 'totalCost', label: 'Cost', align: 'right', render: (r) => money(r.totalCost) },
              { key: 'profit', label: 'Profit', align: 'right', render: (r) => <span className={r.profit < 0 ? 'text-danger' : ''}>{money(r.profit)}</span> },
              { key: 'margin', label: 'Margin', align: 'right', render: (r) => pct(r.margin) },
              { key: 'revenuePerStudent', label: 'Revenue / student', align: 'right', render: (r) => (r.revenuePerStudent != null ? money(r.revenuePerStudent) : '—') },
            ]}
          />
        </Card>
      )}
      <Card title="By school">
        <SimpleTable
          query={query}
          rowKey={(r) => r.schoolId}
          rows={d?.bySchool}
          empty="No active or paying schools in this period"
          columns={[
            { key: 'name', label: 'School', render: (r) => <div><p>{r.name}</p><p className="text-xs text-ink-muted">{r.code} · {r.planName || 'No plan'}</p></div> },
            { key: 'students', label: 'Students', align: 'right' },
            { key: 'revenue', label: 'Revenue', align: 'right', render: (r) => money(r.revenue) },
            { key: 'directCost', label: 'Direct', align: 'right', render: (r) => money(r.directCost) },
            { key: 'planCost', label: 'Plan cost', align: 'right', render: (r) => money(r.planCost) },
            { key: 'overhead', label: 'Overhead', align: 'right', render: (r) => money(r.overhead) },
            { key: 'profit', label: 'Profit', align: 'right', render: (r) => <span className={r.profit < 0 ? 'font-semibold text-danger' : 'text-success-700'}>{money(r.profit)}</span> },
            { key: 'margin', label: 'Margin', align: 'right', render: (r) => pct(r.margin) },
          ]}
        />
      </Card>
    </div>
  );
}
