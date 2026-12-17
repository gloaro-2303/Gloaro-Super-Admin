import { useState } from 'react';
import { Plus } from 'lucide-react';
import { Button, Card } from '../../../components/ui';
import { CreateInvoiceModal, InvoiceTable } from '../billing';

/** Billing tab: this school's invoices, payments and a new frozen invoice. */
export function BillingTab({ school }) {
  const [creating, setCreating] = useState(false);
  return (
    <Card title="Invoices & payments" subtitle="Invoices are snapshots: price or student-count changes never alter an issued invoice.">
      <InvoiceTable schoolId={school.id} toolbar={<Button size="sm" onClick={() => setCreating(true)}><Plus size={14} /> New invoice</Button>} />
      <CreateInvoiceModal open={creating} schoolId={school.id} onClose={() => setCreating(false)} />
    </Card>
  );
}
