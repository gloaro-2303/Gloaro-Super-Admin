import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Users, X } from 'lucide-react';
import { api } from '../api';
import { cx } from './ui';
import { on } from '../lib/tenantSignals';

/*
 * Student / staff capacity banner for School Admins (§6): GET /school/limits/me alerts
 * (approaching ≥70 %, critical ≥90 %, reached). A 409 LIMIT_REACHED from any create call refreshes it
 * and shows the blocking message straight away.
 */

const LEVEL_STYLE = {
  approaching: 'border-[#FEDF89] bg-warning-50 text-warning-700',
  critical: 'border-orange-200 bg-orange-50 text-orange-800',
  reached: 'border-[#FECDCA] bg-danger-50 text-danger-700',
};

export function LimitBanner({ user }) {
  const enabled = Boolean(user?.schoolId && user.role === 'admin');
  const queryClient = useQueryClient();
  const [hit, setHit] = useState(null);
  const [dismissed, setDismissed] = useState([]);
  const query = useQuery({
    queryKey: ['school-limits-me', user?.id],
    queryFn: async () => (await api.get('/school/limits/me')).data.data,
    enabled,
    staleTime: 120_000,
  });

  useEffect(() => on('limit-reached', (detail) => {
    setHit(detail);
    queryClient.invalidateQueries({ queryKey: ['school-limits-me'] });
  }), [queryClient]);

  if (!enabled) return null;
  const alerts = (query.data?.alerts || []).filter((a) => !dismissed.includes(`${a.kind}:${a.level}`) && !(hit && hit.kind === a.kind));
  if (!alerts.length && !hit) return null;

  return (
    <div className="space-y-2" data-testid="limit-banner">
      {hit && (
        <div role="alert" className={cx('flex items-start gap-2 rounded-xl border px-4 py-2.5 text-sm', LEVEL_STYLE.reached)}>
          <Users size={16} className="mt-0.5 shrink-0" />
          <span className="flex-1">
            {hit.message || `Your ${hit.kind || ''} limit is reached${hit.used != null ? ` (${hit.used}/${hit.limit})` : ''}.`} Existing records are unaffected; contact the platform administrator to increase the limit.
          </span>
          <button type="button" onClick={() => setHit(null)} aria-label="Dismiss" className="opacity-70 hover:opacity-100"><X size={15} /></button>
        </div>
      )}
      {alerts.map((a) => (
        <div key={`${a.kind}:${a.level}`} role={a.blocking ? 'alert' : 'status'} className={cx('flex items-start gap-2 rounded-xl border px-4 py-2.5 text-sm', LEVEL_STYLE[a.level] || LEVEL_STYLE.approaching)} data-level={a.level}>
          <Users size={16} className="mt-0.5 shrink-0" />
          <span className="flex-1">{a.message}</span>
          {!a.blocking && <button type="button" onClick={() => setDismissed((d) => [...d, `${a.kind}:${a.level}`])} aria-label="Dismiss" className="opacity-70 hover:opacity-100"><X size={15} /></button>}
        </div>
      ))}
    </div>
  );
}
