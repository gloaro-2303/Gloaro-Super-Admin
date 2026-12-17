import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { CreditCard, Plus } from 'lucide-react';
import { api, errorMessage } from '../../api';
import {
  Badge, Button, DataTable, FilterBar, FilterSelect, Modal, useFilters, useLinkedFilters, useNotify,
} from '../../components/ui';
import { ConsoleHeader, SchoolCell, consoleBtn } from './ui';
import { PAYMENT_METHODS, formatWhen, money, usePlatformQuery } from './lib';
import { SchoolPicker } from './SchoolPicker'; // F1
import { GroupFilterBar, useGlobalGroupFilter } from './data-hub/GroupFilterBar'; // FINAL4 global group filter

const STATUS = [
  { value: 'successful', label: 'Successful' },
  { value: 'pending', label: 'Pending' },
  { value: 'failed', label: 'Failed' },
  { value: 'refunded', label: 'Refunded' },
];

const inputClass = 'w-full rounded-btn border border-line bg-white px-3 py-2 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/20';

export function PaymentsPage() {
  const notify = useNotify();
  const queryClient = useQueryClient();
  const { filters, setFilter, setFilters, reset, isDirty } = useFilters('platform.payments', { status: '', plan: '', method: '' });
  // Dashboard links: ?status=successful|pending, ?plan=, ?method= (replace any saved filter).
  useLinkedFilters(['status', 'plan', 'method'], (values) => setFilters({ status: '', plan: '', method: '', ...values }));
  const { params: groupScope } = useGlobalGroupFilter(); // FINAL4
  const params = { ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v)), ...groupScope };
  const query = usePlatformQuery('payments', '/platform/payments', params);
  const plans = usePlatformQuery('plans', '/platform/plans');
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ schoolId: '', planName: 'Premium', amount: 14999, method: 'Manual', status: 'successful' });

  const record = useMutation({
    mutationFn: () => api.post('/platform/payments', { ...form, amount: Number(form.amount) }),
    onSuccess: (body) => {
      notify.success(body.data?.message || body.message || 'Payment recorded');
      setOpen(false);
      queryClient.invalidateQueries({ queryKey: ['platform'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (error) => notify.error(errorMessage(error)),
  });

  const metrics = query.data?.metrics || {};
  const rows = query.data?.rows || [];

  const columns = [
    { key: 'code', header: 'Txn', sortable: true },
    {
      key: 'schoolName',
      header: 'School',
      render: (row) => <SchoolCell name={row.schoolName} code={row.schoolCode} />,
    },
    { key: 'planName', header: 'Plan' },
    { key: 'amount', header: 'Amount', render: (row) => money(row.amount) },
    { key: 'gstAmount', header: 'GST', render: (row) => money(row.gstAmount) },
    { key: 'total', header: 'Total', render: (row) => money(row.total) },
    { key: 'method', header: 'Method' },
    { key: 'invoiceCode', header: 'Invoice' },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <Badge tone={row.status === 'successful' ? 'green' : row.status === 'failed' ? 'red' : 'amber'}>{row.status}</Badge>,
    },
    { key: 'paidAt', header: 'Paid at', render: (row) => formatWhen(row.paidAt) },
  ];

  return (
    <div>
      <ConsoleHeader
        theme="emerald"
        icon={CreditCard}
        title="Payment History"
        subtitle="Platform subscription payments with GST. Until a gateway exists, record payments after manual verification."
        crumbs={[{ label: 'Home', to: '/app' }, { label: 'Payments' }]}
        loading={query.isLoading}
        stats={[
          { label: 'Successful', value: metrics.successful ?? '—' },
          { label: 'Pending', value: metrics.pending ?? '—' },
          { label: 'Failed', value: metrics.failed ?? '—' },
          { label: 'Total revenue', value: money(metrics.totalRevenue) },
        ]}
        actions={<button type="button" className={consoleBtn.solid} onClick={() => setOpen(true)}><Plus size={16} /> Record payment</button>}
      />
      <GroupFilterBar /> {/* FINAL4 */}
      <FilterBar onReset={reset} resetDisabled={!isDirty}>
        <FilterSelect label="Status" value={filters.status} onChange={(v) => setFilter('status', v)} options={STATUS} />
        <FilterSelect label="Plan" value={filters.plan} onChange={(v) => setFilter('plan', v)} options={(plans.data || []).map((p) => ({ value: p.name, label: p.name }))} />
        <FilterSelect label="Method" value={filters.method} onChange={(v) => setFilter('method', v)} options={PAYMENT_METHODS.map((m) => ({ value: m, label: m }))} />
      </FilterBar>
      <DataTable
        mode="client"
        columns={columns}
        rows={rows}
        loading={query.isLoading}
        error={query.error}
        onRetry={() => query.refetch()}
        searchable
        exportable
        exportFilename="platform-payments.csv"
        label="payments"
        emptyTitle="No payments recorded"
      />

      {open && (
        <Modal open title="Record payment" description="Manual verification entry" onClose={() => setOpen(false)}
          footer={(
            <>
              <Button variant="outline" onClick={() => setOpen(false)}>Cancel</Button>
              <Button loading={record.isPending} onClick={() => record.mutate()}>Save</Button>
            </>
          )}
        >
          <div className="grid gap-3">
            <label className="space-y-1 text-sm">School
              <SchoolPicker value={form.schoolId} onChange={(schoolId) => setForm({ ...form, schoolId })} />
            </label>
            <label className="space-y-1 text-sm">Plan
              <select className={inputClass} value={form.planName} onChange={(e) => setForm({ ...form, planName: e.target.value })}>
                {(plans.data || []).map((p) => <option key={p.id} value={p.name}>{p.name}</option>)}
              </select>
            </label>
            <label className="space-y-1 text-sm">Amount (ex GST)
              <input className={inputClass} type="number" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
            </label>
            <label className="space-y-1 text-sm">Method
              <select className={inputClass} value={form.method} onChange={(e) => setForm({ ...form, method: e.target.value })}>
                {PAYMENT_METHODS.map((m) => <option key={m}>{m}</option>)}
              </select>
            </label>
            <label className="space-y-1 text-sm">Status
              <select className={inputClass} value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                {STATUS.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
              </select>
            </label>
          </div>
        </Modal>
      )}
    </div>
  );
}
