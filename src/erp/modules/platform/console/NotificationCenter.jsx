import { useEffect, useRef, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Info, ShieldAlert, XOctagon } from 'lucide-react';
import { api } from '../../../api';
import { cx } from '../../../components/ui';
import { on as onSignal } from '../../../lib/tenantSignals'; // D2

// ---- D2 BEGIN: personal support alerts (stored inbox) merged into the bell ----
export const PERSONAL_KEY = ['platform', 'support-alerts', 'bell'];
export function personalToItem(n) {
  return { id: `me:${n.id}`, personalId: n.id, level: n.level || 'info', title: n.title, body: n.body || '', href: n.href, at: n.createdAt, unread: !n.readAt, personal: true };
}
// ---- D2 END ----

/*
 * Super Admin notification center (C4): signups, payments received/failed, overdue invoices,
 * limit alerts, failed deliveries and support SLA breaches from GET /platform/console/feed.
 * Refreshes every 60 s and immediately on live events (lib/liveSync.js invalidates 'platform').
 * "Seen" is remembered per browser so the badge only counts new items.
 */

const LEVEL = {
  critical: { icon: XOctagon, cls: 'text-danger-700 bg-danger-50' },
  warning: { icon: AlertTriangle, cls: 'text-warning-700 bg-warning-50' },
  success: { icon: CheckCircle2, cls: 'text-success-700 bg-success-50' },
  info: { icon: Info, cls: 'text-info-700 bg-info-50' },
};
const SEEN_KEY = 'edusphere.platformFeedSeen';

function readSeen() {
  try { return Number(localStorage.getItem(SEEN_KEY)) || 0; } catch { return 0; }
}

/** Items newer than the last time the panel was opened (pure). */
export function unseenCount(items = [], seenAt = 0) {
  return items.filter((i) => new Date(i.at).getTime() > seenAt && i.level !== 'info').length;
}

function ago(iso) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
}

export function NotificationCenter() {
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [seenAt, setSeenAt] = useState(readSeen);
  const ref = useRef(null);
  const feed = useQuery({
    queryKey: ['platform', 'console-feed'],
    queryFn: async () => (await api.get('/platform/console/feed')).data.data,
    refetchInterval: 60_000,
  });
  // ---- D2 BEGIN ----
  const qc = useQueryClient();
  const mine = useQuery({
    queryKey: PERSONAL_KEY,
    queryFn: async () => (await api.get('/platform/me/notifications', { params: { limit: 10 } })).data,
    refetchInterval: 120_000,
  });
  useEffect(() => onSignal('live-event', (event) => {
    if (event?.type === 'support.alert') qc.invalidateQueries({ queryKey: ['platform', 'support-alerts'] });
  }), [qc]);
  const personal = (mine.data?.data || []).map(personalToItem);
  const unreadMine = mine.data?.meta?.unread || 0;
  const markRead = (id) => api.post('/platform/me/notifications/read', { ids: [id] })
    .then(() => qc.invalidateQueries({ queryKey: ['platform', 'support-alerts'] })).catch(() => {});
  // ---- D2 END ----
  const items = [...personal, ...(feed.data?.items || [])];
  const count = unseenCount(feed.data?.items || [], seenAt) + unreadMine;

  useEffect(() => {
    if (!open) return undefined;
    const close = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false);
    const esc = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [open]);

  const toggle = () => {
    setOpen((o) => !o);
    const now = Date.now();
    setSeenAt(now);
    try { localStorage.setItem(SEEN_KEY, String(now)); } catch { /* storage unavailable */ }
  };

  return (
    <div className="relative shrink-0" ref={ref}>
      <button
        type="button"
        aria-label={count ? `${count} new platform alerts` : 'Platform alerts'}
        aria-expanded={open}
        title="Platform alerts"
        className="relative grid h-11 w-11 place-items-center rounded-full text-[#667085] hover:bg-[#F7F9FC]"
        onClick={toggle}
      >
        <ShieldAlert size={18} />
        {count > 0 && <span className="absolute right-1 top-1 grid h-4 min-w-4 place-items-center rounded-full bg-[#EF4444] px-1 text-[10px] font-semibold text-white">{count > 99 ? '99+' : count}</span>}
      </button>
      {open && (
        <div className="menu-pop absolute right-0 z-30 mt-2 w-[min(24rem,calc(100vw-1.5rem))] overflow-hidden rounded-2xl border border-line bg-white shadow-pop" role="dialog" aria-label="Platform alerts">
          <div className="flex items-center justify-between border-b border-line-soft px-4 py-3">
            <h2 className="text-sm font-semibold text-ink-strong">Platform alerts</h2>
            <span className="text-xs text-ink-muted">{feed.data?.counts?.critical || 0} critical · {feed.data?.counts?.warning || 0} warnings</span>
          </div>
          <ul className="max-h-[60vh] overflow-y-auto">
            {feed.isLoading && <li className="px-4 py-6 text-center text-sm text-ink-muted">Loading…</li>}
            {feed.isError && <li role="alert" className="px-4 py-6 text-center text-sm text-danger-700">Could not load alerts. <button type="button" className="underline" onClick={() => feed.refetch()}>Retry</button></li>}
            {!feed.isLoading && !feed.isError && items.length === 0 && <li className="px-4 py-6 text-center text-sm text-ink-muted">All clear — nothing needs attention.</li>}
            {items.map((item) => {
              const meta = LEVEL[item.level] || LEVEL.info;
              const Icon = meta.icon;
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    className="flex w-full items-start gap-3 px-4 py-3 text-left hover:bg-surface-subtle"
                    onClick={() => { setOpen(false); if (item.personal && item.unread) markRead(item.personalId); if (item.href) navigate(item.href); }}
                  >
                    <span className={cx('mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-lg', meta.cls)}><Icon size={15} aria-hidden="true" /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold text-ink-strong">{item.unread && <span className="mr-1.5 inline-block h-2 w-2 rounded-full bg-[#2563EB]" aria-label="unread" />}{item.title}</span>
                      <span className="block truncate text-xs text-ink-body">{item.schoolName ? `${item.schoolName} · ` : ''}{item.body}</span>
                      <span className="block text-[11px] text-ink-faint">{ago(item.at)}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
