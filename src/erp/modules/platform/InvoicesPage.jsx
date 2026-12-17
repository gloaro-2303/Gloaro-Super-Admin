import { useEffect, useState } from 'react';
import { Plus, Receipt, Settings2 } from 'lucide-react';
import { api } from '../../api';
import { Button, Card, Modal } from '../../components/ui';
import { ConsoleHeader, consoleBtn } from './ui';
import { money, usePlatformAccess, usePlatformQuery } from './lib';
import { CreateInvoiceModal, InvoiceTable } from './billing';
import { Field, inputCls, usePlatformMutation } from './components';
import { GroupFilterBar, useGlobalGroupFilter } from './data-hub/GroupFilterBar'; // FINAL4 global group filter

/** Billing settings (GST, prefix, due days) — PUT /platform/settings/billing. */
function BillingSettingsModal({ open, onClose }) {
  const query = usePlatformQuery('billing-settings', '/platform/settings/billing', undefined, open);
  const [form, setForm] = useState({});
  useEffect(() => { if (query.data) setForm(query.data); }, [query.data]);
  const save = usePlatformMutation(
    () => api.put('/platform/settings/billing', {
      gstRate: Number(form.gstRate), gstin: form.gstin || undefined, invoicePrefix: form.invoicePrefix || undefined, currency: form.currency || undefined, dueDays: form.dueDays ? Number(form.dueDays) : undefined,
    }),
    { success: 'Billing settings saved', onSuccess: onClose },
  );
  return (
    <Modal
      open={open}
      title="Billing settings"
      description="Applies to new invoices only. Issued invoices keep the tax rate they were issued with."
      onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={() => save.mutate()} loading={save.isPending} disabled={!(Number(form.gstRate) >= 0)}>Save</Button></>}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="GST rate (%)" required><input type="number" min="0" step="0.01" className={inputCls} value={form.gstRate ?? ''} onChange={(e) => setForm({ ...form, gstRate: e.target.value })} /></Field>
        <Field label="GSTIN"><input className={inputCls} value={form.gstin || ''} onChange={(e) => setForm({ ...form, gstin: e.target.value })} /></Field>
        <Field label="Invoice prefix"><input className={inputCls} value={form.invoicePrefix || ''} onChange={(e) => setForm({ ...form, invoicePrefix: e.target.value })} /></Field>
        <Field label="Currency"><input className={inputCls} value={form.currency || 'INR'} onChange={(e) => setForm({ ...form, currency: e.target.value })} /></Field>
        <Field label="Payment due (days)"><input type="number" min="0" className={inputCls} value={form.dueDays ?? ''} onChange={(e) => setForm({ ...form, dueDays: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}

export function InvoicesPage() {
  const { can } = usePlatformAccess();
  const { params: groupScope } = useGlobalGroupFilter(); // FINAL4
  const dashboard = usePlatformQuery('dashboard', '/platform/dashboard', { range: 'month', ...groupScope });
  const [creating, setCreating] = useState(false);
  const [settings, setSettings] = useState(false);
  const revenue = dashboard.data?.revenue || {};
  return (
    <div>
      <ConsoleHeader
        theme="emerald"
        icon={Receipt}
        title="Invoices"
        subtitle="Frozen subscription invoices with GST, discounts and payments"
        crumbs={[{ label: 'Home', to: '/app' }, { label: 'Invoices' }]}
        loading={dashboard.isLoading}
        stats={[
          { label: 'Collected this month', value: money(revenue.collectedInRange) },
          { label: 'Pending', value: money(revenue.pendingAmount) },
          { label: 'Overdue', value: money(revenue.overdueAmount) },
          { label: 'MRR', value: money(revenue.mrr) },
        ]}
        actions={can('billing.manage') && (
          <>
            <button type="button" className={consoleBtn.ghost} onClick={() => setSettings(true)}><Settings2 size={16} /> Billing settings</button>
            <button type="button" className={consoleBtn.solid} onClick={() => setCreating(true)}><Plus size={16} /> New invoice</button>
          </>
        )}
      />
      <GroupFilterBar /> {/* FINAL4 */}
      <Card padded={false} bodyClassName="p-3">
        <InvoiceTable />
      </Card>
      <CreateInvoiceModal open={creating} onClose={() => setCreating(false)} />
      <BillingSettingsModal open={settings} onClose={() => setSettings(false)} />
    </div>
  );
}
