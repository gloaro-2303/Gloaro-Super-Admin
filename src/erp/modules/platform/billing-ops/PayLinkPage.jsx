import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { CheckCircle2, CreditCard, FileDown } from 'lucide-react';
import { api, errorMessage } from '../../../api';
import { Button, Card, ErrorState, Spinner } from '../../../components/ui';
import { formatDate, money } from '../lib';
import { download, payLinkApi, payWithRazorpay } from './lib';

/*
 * C2 public pay link (/pay/:token): a school that cannot sign in (expired / suspended for
 * non-payment) pays an invoice from the signed link the platform sent. No login needed;
 * the token only allows viewing and paying that one invoice.
 */
export function PayLinkPage() {
  const { token } = useParams();
  const [error, setError] = useState(null);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const q = useQuery({
    queryKey: ['pay-link', token],
    queryFn: async () => (await api.get(`/public/billing/pay/${token}`)).data.data,
    retry: false,
  });
  const inv = q.data;
  const pay = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await payWithRazorpay({ createOrder: payLinkApi.order(token), verify: payLinkApi.verify(token), name: inv.schoolName, description: `Invoice ${inv.invoiceCode}` });
      if (r) { setDone(true); q.refetch(); }
    } catch (e) {
      setError(e?.response ? errorMessage(e) : e.message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <main className="grid min-h-screen place-items-center bg-surface-subtle p-4">
      <Card className="w-full max-w-md" title="Pay subscription invoice">
        {q.isLoading && <Spinner />}
        {q.isError && <ErrorState error={q.error} title="This payment link is invalid or has expired" />}
        {inv && (
          <div className="space-y-3 text-sm">
            <p><span className="text-ink-muted">School:</span> <strong>{inv.schoolName}</strong></p>
            <p><span className="text-ink-muted">Invoice:</span> {inv.invoiceCode} · due {formatDate(inv.dueAt)}</p>
            <table className="w-full">
              <tbody>
                <tr><td className="py-1 text-ink-muted">Total</td><td className="text-right">{money(inv.total)}</td></tr>
                {inv.credited > 0 && <tr><td className="py-1 text-ink-muted">Credits</td><td className="text-right">− {money(inv.credited)}</td></tr>}
                <tr><td className="py-1 text-ink-muted">Paid</td><td className="text-right">{money(inv.paid)}</td></tr>
                <tr className="font-semibold"><td className="py-1">Balance due</td><td className="text-right">{money(inv.balance)}</td></tr>
              </tbody>
            </table>
            {done && <p className="flex items-center gap-2 text-success-700"><CheckCircle2 size={16} /> Payment received. Access is restored automatically once every overdue invoice is paid.</p>}
            {error && <p role="alert" className="text-danger">{error}</p>}
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={() => download(`/public/billing/pay/${token}/pdf`, { filename: `${inv.invoiceCode}.pdf` })}><FileDown size={15} /> Invoice PDF</Button>
              {inv.payable && inv.gateway && <Button onClick={pay} loading={busy}><CreditCard size={15} /> Pay {money(inv.balance)}</Button>}
            </div>
            {inv.payable && !inv.gateway && <p className="text-xs text-ink-muted">Online payment is not enabled yet. Please pay by bank transfer and share the reference with the platform team.</p>}
            {!inv.payable && !done && <p className="text-ink-muted">Nothing is due on this invoice.</p>}
          </div>
        )}
      </Card>
    </main>
  );
}
