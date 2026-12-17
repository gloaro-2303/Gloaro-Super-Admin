import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { AlertTriangle, Info, MessageSquareOff, X } from 'lucide-react';
import { api } from '../api';
import { cx } from './ui';
import { BANNER_STATUSES, getTenantStatus, on } from '../lib/tenantSignals';

/*
 * School-side account banner (§7, §8, §15): trial / payment pending / grace period from
 * GET /school/status/me (refetched whenever the X-Tenant-Status header changes) and
 * communication restrictions reported by the API (COMMUNICATION_DISABLED / _LIMIT_REACHED).
 * Super-admin sessions never show it.
 */

const STYLE = {
  info: 'border-[#B2DDFF] bg-[#EFF8FF] text-[#175CD3]',
  warning: 'border-[#FEDF89] bg-warning-50 text-warning-700',
  danger: 'border-[#FECDCA] bg-danger-50 text-danger-700',
};

const FALLBACK = {
  trial: 'Your school is on a trial subscription.',
  payment_pending: 'A subscription payment is pending. Please complete it to avoid interruption.',
  grace: 'Your subscription has ended. Access continues during the grace period. Renew to avoid suspension.',
};

export function TenantBanner({ user }) {
  const enabled = Boolean(user?.schoolId && user.role !== 'super-admin');
  const queryClient = useQueryClient();
  const [headerStatus, setHeaderStatus] = useState(getTenantStatus());
  const [comm, setComm] = useState(null);
  const [dismissed, setDismissed] = useState(null);

  useEffect(() => on('tenant-status', (status) => {
    setHeaderStatus(status);
    queryClient.invalidateQueries({ queryKey: ['school-status-me'] });
  }), [queryClient]);
  useEffect(() => on('communication-restricted', (detail) => setComm(detail)), []);

  const query = useQuery({
    queryKey: ['school-status-me', user?.id],
    queryFn: async () => (await api.get('/school/status/me')).data.data,
    enabled,
    staleTime: 60_000,
  });
  if (!enabled) return null;

  const data = query.data;
  const status = data?.status || headerStatus;
  const showStatus = BANNER_STATUSES.includes(status) && dismissed !== status;
  const message = data?.message || FALLBACK[status];
  const level = data?.bannerLevel || (status === 'trial' ? 'info' : 'warning');
  const renewal = data?.renewalDue && data.subscription?.daysLeft != null && !showStatus && dismissed !== 'renewal';

  return (
    <div className="space-y-2" data-testid="tenant-banner">
      {showStatus && message && (
        <div role="status" className={cx('flex items-start gap-2 rounded-xl border px-4 py-2.5 text-sm', STYLE[level] || STYLE.warning)}>
          {level === 'info' ? <Info size={16} className="mt-0.5 shrink-0" /> : <AlertTriangle size={16} className="mt-0.5 shrink-0" />}
          <span className="flex-1">{message}</span>
          <button type="button" onClick={() => setDismissed(status)} aria-label="Dismiss" className="opacity-70 hover:opacity-100"><X size={15} /></button>
        </div>
      )}
      {renewal && (
        <div role="status" className={cx('flex items-start gap-2 rounded-xl border px-4 py-2.5 text-sm', STYLE.warning)}>
          <AlertTriangle size={16} className="mt-0.5 shrink-0" />
          <span className="flex-1">Your {data.subscription.plan || ''} subscription ends in {Math.max(0, data.subscription.daysLeft)} day(s). Contact the platform team to renew.</span>
          <button type="button" onClick={() => setDismissed('renewal')} aria-label="Dismiss" className="opacity-70 hover:opacity-100"><X size={15} /></button>
        </div>
      )}
      {comm && (
        <div role="alert" className={cx('flex items-start gap-2 rounded-xl border px-4 py-2.5 text-sm', STYLE.danger)}>
          <MessageSquareOff size={16} className="mt-0.5 shrink-0" />
          <span className="flex-1">{comm.message || `Messaging on ${comm.channel || 'this channel'} is restricted for your school.`}</span>
          <button type="button" onClick={() => setComm(null)} aria-label="Dismiss" className="opacity-70 hover:opacity-100"><X size={15} /></button>
        </div>
      )}
    </div>
  );
}
