import { useState } from 'react';
import { FileDown, FileMinus, Link2 } from 'lucide-react';
import { api } from '../../../api';
import { Button, useNotify } from '../../../components/ui';
import { money, usePlatformAccess } from '../lib';
import { usePlatformMutation } from '../components';
import { CreditNoteModal } from './BillingOpsPage';
import { balanceOf, download } from './lib';

/** C2 extra actions in the Super Admin invoice drawer: GST PDF, credit note / refund, pay link. */
export function InvoiceC2Actions({ invoice }) {
  const { can } = usePlatformAccess();
  const notify = useNotify();
  const [crediting, setCrediting] = useState(false);
  const [link, setLink] = useState(null);
  const payLink = usePlatformMutation(() => api.post(`/platform/billing/invoices/${invoice.id}/pay-link`), {
    invalidate: false,
    onSuccess: (d) => {
      const url = d.data.url || `${window.location.origin}${d.data.path}`;
      setLink(url);
      navigator.clipboard?.writeText(url).then(() => notify.success('Pay link copied'), () => {});
    },
  });
  const open = !['void', 'draft'].includes(invoice.status);
  return (
    <div className="space-y-2">
      {(Number(invoice.creditedAmount) > 0 || Number(invoice.refundedAmount) > 0) && (
        <p className="text-xs text-ink-muted">Credited {money(invoice.creditedAmount)} · refunded {money(invoice.refundedAmount)} · balance {money(balanceOf(invoice))}</p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => download(`/platform/billing/invoices/${invoice.id}/pdf`, { filename: `${invoice.code}.pdf` })}><FileDown size={15} /> Tax invoice PDF</Button>
        {can('billing.manage') && open && <Button variant="secondary" onClick={() => setCrediting(true)}><FileMinus size={15} /> Credit note / refund</Button>}
        {can('billing.manage') && open && balanceOf(invoice) > 0 && <Button variant="secondary" onClick={() => payLink.mutate()} loading={payLink.isPending}><Link2 size={15} /> Pay link</Button>}
      </div>
      {link && <p className="break-all rounded bg-surface-sunken p-2 text-xs">{link}</p>}
      {crediting && <CreditNoteModal invoice={invoice} onClose={() => setCrediting(false)} />}
    </div>
  );
}
