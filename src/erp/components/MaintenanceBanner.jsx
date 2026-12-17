import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { HardDrive, Wrench, X } from 'lucide-react';
import { api } from '../api';
import { on } from '../lib/tenantSignals';

/*
 * C3: maintenance + storage banner for school users.
 * - A 503 MAINTENANCE from any API call shows the live notice with the server message and ETA.
 * - GET /school/ops/me announces upcoming windows (and storage warnings for the school admin).
 * - Live sync (C4) invalidates ['platform-maintenance'] on maintenance.changed, so changes appear at once.
 */

const when = (iso) => (iso ? new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : null);

export function maintenanceText(m) {
  if (!m) return null;
  const eta = m.eta || m.endsAt;
  return `${m.message || 'Scheduled maintenance is in progress.'}${eta ? ` Expected back by ${when(eta)}.` : ''}`;
}

export function MaintenanceBanner({ user }) {
  const enabled = Boolean(user?.schoolId);
  const queryClient = useQueryClient();
  const [live, setLive] = useState(null);
  const [dismissed, setDismissed] = useState(false);
  const query = useQuery({
    queryKey: ['platform-maintenance', user?.id],
    queryFn: async () => (await api.get('/school/ops/me')).data.data,
    enabled,
    staleTime: 5 * 60_000,
    retry: false,
  });

  useEffect(() => on('maintenance', (detail) => setLive(detail || {})), []);
  // A successful refetch after the window ends clears the live notice.
  useEffect(() => { if (query.isSuccess && live && !query.isFetching) setLive(null); }, [query.dataUpdatedAt]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!enabled) return null;
  if (live) {
    return (
      <div role="alert" className="flex items-start gap-3 rounded-xl border border-[#FECDCA] bg-danger-50 px-4 py-3 text-sm text-danger-700">
        <Wrench size={18} className="mt-0.5 shrink-0" />
        <span className="flex-1"><strong>Maintenance in progress.</strong> {maintenanceText(live)}</span>
        <button type="button" className="text-xs font-semibold underline" onClick={() => queryClient.invalidateQueries({ queryKey: ['platform-maintenance'] })}>Check again</button>
      </div>
    );
  }
  const upcoming = query.data?.upcomingMaintenance;
  const storage = query.data?.storage;
  const storageAlert = user.role === 'admin' && storage && ['critical', 'reached'].includes(storage.level);
  if ((!upcoming && !storageAlert) || dismissed) return null;
  return (
    <div role="status" className="space-y-2">
      {upcoming && (
        <div className="flex items-start gap-3 rounded-xl border border-[#FEDF89] bg-warning-50 px-4 py-3 text-sm text-warning-700">
          <Wrench size={18} className="mt-0.5 shrink-0" />
          <span className="flex-1"><strong>Planned maintenance{upcoming.startsAt ? ` from ${when(upcoming.startsAt)}` : ''}{upcoming.eta ? ` to ${when(upcoming.eta)}` : ''}.</strong> {upcoming.message || 'The system will be briefly unavailable.'}</span>
          <button type="button" aria-label="Dismiss" onClick={() => setDismissed(true)}><X size={16} /></button>
        </div>
      )}
      {storageAlert && (
        <div className="flex items-start gap-3 rounded-xl border border-orange-200 bg-orange-50 px-4 py-3 text-sm text-orange-800">
          <HardDrive size={18} className="mt-0.5 shrink-0" />
          <span className="flex-1">
            <strong>{storage.level === 'reached' ? 'Storage limit reached.' : 'Storage almost full.'}</strong>{' '}
            {storage.percent != null ? `${storage.percent}% of ${storage.limitGb} GB used.` : ''}{' '}
            {storage.level === 'reached' && storage.mode === 'hard' ? 'New uploads are blocked until storage is freed or your plan is upgraded.' : 'Contact support to increase your storage.'}
          </span>
        </div>
      )}
    </div>
  );
}
