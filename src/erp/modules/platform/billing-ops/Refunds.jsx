import { useState } from 'react';
import { HandCoins, RefreshCw, Undo2 } from 'lucide-react';
import { api } from '../../../api';
import {
  Badge, Button, Modal, Spinner,
} from '../../../components/ui';
import { Field, inputCls, usePlatformMutation } from '../components';
import {
  formatWhen, listOf, money, usePlatformAccess, usePlatformQuery,
} from '../lib';
import { SimpleTable } from './parts';

/*
 * D1 — refund payouts behind credit notes. A credit note stays immutable; each payout is a
 * PlatformRefund row: Razorpay (pending → processed / failed via webhook or "Sync") or manual.
 * P&L counts only processed + manual payouts.
 */

export const REFUND_METHODS = [
  { value: '', label: 'No refund / not decided' },
  { value: 'Razorpay', label: 'Razorpay (online refund to the original payment)' },
  { value: 'Bank transfer', label: 'Bank transfer (manual)' },
  { value: 'UPI', label: 'UPI (manual)' },
  { value: 'Cheque', label: 'Cheque (manual)' },
  { value: 'Cash', label: 'Cash (manual)' },
];

const TONE = { processed: 'green', manual: 'blue', pending: 'amber', failed: 'red' };
export function RefundStatus({ status }) {
  return <Badge tone={TONE[status] || 'gray'}>{status === 'manual' ? 'paid manually' : status}</Badge>;
}

/** Plain-language explanation of what happened to the payout right after a credit note is issued. */
export function payoutMessage(payout) {
  if (!payout) return null;
  if (payout.error) return `Refund not sent: ${payout.error}`;
  const rows = payout.refunds || [];
  if (!rows.length) return null;
  const parts = rows.map((r) => (r.method === 'razorpay'
    ? `${money(r.amount)} via Razorpay — ${r.status}`
    : `${money(r.amount)} to pay manually${r.error ? ` (${r.error})` : ''}`));
  return parts.join(' · ');
}

function RefundActions({ row, onDone }) {
  const sync = usePlatformMutation(() => api.post(`/platform/billing/refunds/${row.id}/sync`), { success: (d) => `Refund ${d?.data?.status || 'synced'}`, onSuccess: onDone });
  if (row.method !== 'razorpay' || !['pending', 'failed'].includes(row.status)) return null;
  return (
    <Button size="sm" variant="secondary" loading={sync.isPending} onClick={() => sync.mutate()}>
      <RefreshCw size={13} aria-hidden="true" /> {row.status === 'failed' ? 'Retry' : 'Sync'}
    </Button>
  );
}

/** Payout status of one credit note, with send / sync / settle-manually actions. */
export function RefundPanel({ creditNote, onClose }) {
  const { can } = usePlatformAccess();
  const manage = can('billing.manage');
  const query = usePlatformQuery(['credit-note-refunds', creditNote.id], `/platform/billing/credit-notes/${creditNote.id}/refunds`);
  const [reference, setReference] = useState('');
  const send = usePlatformMutation(() => api.post(`/platform/billing/credit-notes/${creditNote.id}/refund`, { method: 'razorpay' }), { success: 'Refund sent to Razorpay' });
  const settle = usePlatformMutation(() => api.post(`/platform/billing/credit-notes/${creditNote.id}/refund/manual`, { reference }), { success: 'Manual refund recorded', onSuccess: () => setReference('') });
  const s = query.data || { refunds: [] };
  const target = Number(creditNote.refundAmount || 0);
  const covered = Number(s.processed || 0) + Number(s.pending || 0) + Number(s.manual || 0);
  const remaining = Math.max(0, Math.round((target - covered) * 100) / 100);
  return (
    <Modal open size="lg" title={`Refund for ${creditNote.code}`} description={`Refund owed ${money(target)} · paid ${money(Number(s.processed || 0) + Number(s.manual || 0))} · in progress ${money(s.pending || 0)}`} onClose={onClose} footer={<Button variant="secondary" onClick={onClose}>Close</Button>}>
      {query.isLoading ? <Spinner /> : (
        <div className="space-y-4">
          {s.refunds.length === 0 ? <p className="text-sm text-ink-muted">No payout recorded yet.</p> : (
            <div className="overflow-x-auto">
              <table className="min-w-full text-sm">
                <thead><tr className="text-left text-xs text-ink-muted"><th className="p-2">Code</th><th className="p-2">Method</th><th className="p-2 text-right">Amount</th><th className="p-2">Status</th><th className="p-2">Gateway / reference</th><th className="p-2">When</th><th className="p-2" /></tr></thead>
                <tbody>
                  {s.refunds.map((r) => (
                    <tr key={r.id} className="border-t border-line align-top">
                      <td className="p-2 font-mono text-xs">{r.code}</td>
                      <td className="p-2">{r.method}</td>
                      <td className="p-2 text-right">{money(r.amount)}</td>
                      <td className="p-2"><RefundStatus status={r.status} />{r.error && <p className="mt-1 max-w-[220px] text-xs text-ink-muted">{r.error}</p>}</td>
                      <td className="break-all p-2 text-xs">{r.gatewayRefundId || r.reference || r.gatewayPaymentId || '—'}</td>
                      <td className="p-2 text-xs">{formatWhen(r.processedAt || r.createdAt)}</td>
                      <td className="p-2">{manage && <RefundActions row={r} onDone={() => query.refetch()} />}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {manage && remaining > 0 && (
            <div className="space-y-3 rounded-lg border border-line p-3">
              <p className="text-sm font-medium">Still to refund: {money(remaining)}</p>
              <div className="flex flex-wrap items-end gap-2">
                <Button loading={send.isPending} onClick={() => send.mutate()}><Undo2 size={14} aria-hidden="true" /> Refund via Razorpay</Button>
                <Field label="…or record a manual payout (UTR / cheque no.)" className="min-w-[220px] flex-1">
                  <input className={inputCls} value={reference} onChange={(e) => setReference(e.target.value)} aria-label="Manual refund reference" />
                </Field>
                <Button variant="secondary" disabled={!reference.trim()} loading={settle.isPending} onClick={() => settle.mutate()}><HandCoins size={14} aria-hidden="true" /> Mark paid</Button>
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

/** All refund payouts (Billing → Refunds tab). */
export function RefundsTab() {
  const [status, setStatus] = useState('');
  const query = usePlatformQuery(['d1-refunds', status], '/platform/billing/refunds', { limit: 100, ...(status ? { status } : {}) });
  const { can } = usePlatformAccess();
  return (
    <div className="space-y-3">
      <label className="flex items-center gap-2 text-sm">
        Status
        <select className={inputCls} style={{ maxWidth: 200 }} value={status} onChange={(e) => setStatus(e.target.value)} aria-label="Refund status">
          <option value="">All</option>
          <option value="pending">Pending</option>
          <option value="processed">Processed</option>
          <option value="failed">Failed</option>
          <option value="manual">Paid manually</option>
        </select>
      </label>
      <SimpleTable
        query={query}
        rows={listOf(query.data)}
        empty="No refunds yet"
        columns={[
          { key: 'code', label: 'Refund' },
          { key: 'creditNoteCode', label: 'Credit note' },
          { key: 'invoiceCode', label: 'Invoice' },
          { key: 'schoolName', label: 'School' },
          { key: 'method', label: 'Method' },
          { key: 'amount', label: 'Amount', align: 'right', render: (r) => money(r.amount) },
          { key: 'status', label: 'Status', render: (r) => <RefundStatus status={r.status} /> },
          { key: 'gatewayRefundId', label: 'Gateway ref', render: (r) => r.gatewayRefundId || r.reference || '—' },
          { key: 'createdAt', label: 'Created', render: (r) => formatWhen(r.createdAt) },
          { key: 'actions', label: '', render: (r) => (can('billing.manage') ? <RefundActions row={r} onDone={() => query.refetch()} /> : null) },
        ]}
      />
    </div>
  );
}
