import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { BellRing, CalendarClock, Headset } from 'lucide-react';
import { api } from '../../../api';
import {
  Badge, DataTable, Drawer, ErrorState, Spinner, StatCard, StatusPill, useServerTable,
} from '../../../components/ui';
import { ConsoleHeader, consoleBtn } from '../ui';
import { PLATFORM, formatWhen, usePlatformAccess, usePlatformQuery } from '../lib';
import { Field, InfoGrid, inputCls, usePlatformMutation } from '../components';
import { ReplyBox, TicketThread } from './TicketThread';
import {
  PRIORITY_TONE, TICKET_CATEGORIES, TICKET_PRIORITIES, TICKET_STATUSES, TICKET_STATUS_MAP, formatBusinessMinutes, labelOf, slaBadge, ticketBody,
} from './supportLib';
import { SavedViews } from '../views/SavedViews'; // D2
import { GroupFilterBar, useGlobalGroupFilter } from '../data-hub/GroupFilterBar'; // FINAL4 global group filter

/*
 * Super Admin help desk (C1): queue with SLA, filters, assignment, threaded replies and internal
 * notes. GET/PATCH /platform/support/tickets, POST …/replies, GET /platform/support/stats.
 */

export function SlaBadge({ ticket }) {
  const b = slaBadge(ticket);
  return b ? <Badge tone={b.tone}>{b.text}</Badge> : null;
}

export function TicketDrawer({ id, onClose }) {
  const { can } = usePlatformAccess();
  const query = usePlatformQuery(['support-ticket', id], `/platform/support/tickets/${id}`, undefined, Boolean(id));
  const agents = usePlatformQuery('support-agents', '/platform/support/agents', undefined, Boolean(id));
  const t = query.data;
  const update = usePlatformMutation((patch) => api.patch(`/platform/support/tickets/${id}`, patch), { success: 'Ticket updated' });
  const reply = usePlatformMutation(
    ({ body, files, isInternal }) => api.post(`/platform/support/tickets/${id}/replies`, ticketBody({ body, isInternal }, files)),
    { success: (_d, v) => (v.isInternal ? 'Note added' : 'Reply sent') },
  );
  const manage = can('support.manage');
  return (
    <Drawer open={Boolean(id)} size="xl" title={t ? `${t.code} · ${t.subject}` : 'Ticket'} onClose={onClose}>
      {query.isLoading && <Spinner />}
      {query.error && <ErrorState error={query.error} onRetry={query.refetch} />}
      {t && (
        <div className="grid gap-5 lg:grid-cols-[1fr_260px]">
          <div className="min-w-0 space-y-4">
            <TicketThread ticket={t} viewer="platform" />
            {manage && t.status !== 'closed' && (
              <ReplyBox allowInternal busy={reply.isPending} onSend={(v) => reply.mutateAsync(v)} />
            )}
            {t.status === 'closed' && <p className="text-center text-xs text-ink-muted">Closed. Reopen it from the status menu to reply.</p>}
          </div>
          <aside className="space-y-3 text-sm">
            <div className="flex flex-wrap gap-1.5">
              <StatusPill status={t.status} map={TICKET_STATUS_MAP} label={labelOf(TICKET_STATUSES, t.status)} />
              <Badge tone={PRIORITY_TONE[t.priority]}>{labelOf(TICKET_PRIORITIES, t.priority)}</Badge>
              <SlaBadge ticket={t} />
            </div>
            <InfoGrid className="sm:grid-cols-1 lg:grid-cols-1" items={[
              ['School', t.school ? <Link className="text-primary hover:underline" to={`/app/schools/${t.school.id}?tab=support`}>{t.school.name}</Link> : '—'],
              ['Raised by', `${t.raisedBy?.name} (${t.raisedBy?.role})`],
              ['Support level', t.supportLevel],
              ['Module', t.module || '—'],
              ['First reply due', formatWhen(t.firstResponseDueAt)],
              ['Resolve by', formatWhen(t.resolutionDueAt)],
              // D2: business time left, in the support calendar of the school's support level
              ['Business time left', businessLeft(t)],
              ['CSAT', t.csat ? `${t.csat.rating}/5${t.csat.comment ? ` — ${t.csat.comment}` : ''}` : '—'],
            ]}
            />
            {manage && (
              <div className="space-y-2">
                <Field label="Status">
                  <select className={inputCls} value={t.status} onChange={(e) => update.mutate({ status: e.target.value })} disabled={update.isPending}>
                    {TICKET_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                  </select>
                </Field>
                <Field label="Priority" hint="Changing it recalculates the SLA from when the ticket was raised.">
                  <select className={inputCls} value={t.priority} onChange={(e) => update.mutate({ priority: e.target.value })} disabled={update.isPending}>
                    {TICKET_PRIORITIES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
                  </select>
                </Field>
                <Field label="Category">
                  <select className={inputCls} value={t.category} onChange={(e) => update.mutate({ category: e.target.value })} disabled={update.isPending}>
                    {TICKET_CATEGORIES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                </Field>
                <Field label="Assigned to">
                  <select className={inputCls} value={t.assignedTo?.id || ''} onChange={(e) => update.mutate({ assignedToId: e.target.value || null })} disabled={update.isPending}>
                    <option value="">Unassigned</option>
                    {(agents.data || []).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </select>
                </Field>
              </div>
            )}
          </aside>
        </div>
      )}
    </Drawer>
  );
}

// ---- D2 BEGIN ----
export function businessLeft(t) {
  const s = t?.sla || {};
  if (['resolved', 'closed'].includes(t?.status)) return '—';
  if (s.paused) return 'Paused while waiting on the school';
  const mins = !t.firstRespondedAt ? s.firstResponseRemainingMin : s.resolutionRemainingMin;
  if (typeof mins !== 'number') return '—';
  const what = !t.firstRespondedAt ? 'first reply' : 'resolution';
  const tz = s.businessHours?.is24x7 ? '24×7' : s.businessHours?.timezone || '';
  return mins > 0 ? `${formatBusinessMinutes(mins)} to ${what} (${tz})` : `${what} overdue by ${formatBusinessMinutes(-mins)}`;
}
const DEFAULT_TICKET_FILTERS = { status: 'open,in_progress,waiting_on_school', priority: '', assignedToId: '', breached: '', sort: '' };
// ---- D2 END ----

export function SupportQueuePage({ schoolId, embedded = false }) {
  const [filters, setFilters] = useState(DEFAULT_TICKET_FILTERS);
  const [openId, setOpenId] = useState(null);
  // D2: alerts and the notification center link here with ?ticket=<id>
  const [searchParams, setSearchParams] = useSearchParams();
  const linkedTicket = searchParams.get('ticket');
  useEffect(() => { if (linkedTicket) setOpenId(linkedTicket); }, [linkedTicket]);
  const closeDrawer = () => {
    setOpenId(null);
    if (linkedTicket) { const next = new URLSearchParams(searchParams); next.delete('ticket'); setSearchParams(next, { replace: true }); }
  };
  const stats = usePlatformQuery(['support-stats', schoolId || 'all'], '/platform/support/stats', schoolId ? { schoolId } : undefined);
  const agents = usePlatformQuery('support-agents', '/platform/support/agents');
  const { params: groupScope } = useGlobalGroupFilter(); // FINAL4
  const params = { ...Object.fromEntries(Object.entries({ ...filters, schoolId }).filter(([, v]) => v)), ...(schoolId ? {} : groupScope) };
  const table = useServerTable({ key: [PLATFORM, 'support-tickets'], url: '/platform/support/tickets', params });
  const s = stats.data;
  const setF = (k) => (e) => setFilters({ ...filters, [k]: e.target.value });

  return (
    <div className="space-y-4">
      {!embedded && (
        <>
        <ConsoleHeader
          theme="sky"
          icon={Headset}
          title="Support Desk"
          subtitle="Tickets from every school, with SLA by plan support level"
          crumbs={[{ label: 'Home', to: '/app' }, { label: 'Support Desk' }]}
          actions={(
            <>
              <Link className={consoleBtn.ghost} to="/app/support-alerts"><BellRing size={16} /> My alerts</Link>
              <Link className={consoleBtn.ghost} to="/app/support-settings"><CalendarClock size={16} /> Business hours &amp; SLA</Link>
            </>
          )}
        />
        <GroupFilterBar /> {/* FINAL4 */}
        </>
      )}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <StatCard label="Open tickets" value={s?.open ?? '—'} loading={stats.isLoading} />
        <StatCard label="SLA breached" value={s?.breached ?? '—'} tone={s?.breached ? 'text-danger-700' : undefined} loading={stats.isLoading} onClick={() => setFilters({ ...filters, breached: 'true', status: '' })} />
        <StatCard label="Unassigned" value={s?.unassigned ?? '—'} loading={stats.isLoading} onClick={() => setFilters({ ...filters, assignedToId: 'unassigned' })} />
        <StatCard label="Avg. resolution" value={s?.avgResolutionHours != null ? `${s.avgResolutionHours} h` : '—'} loading={stats.isLoading} />
        <StatCard label="CSAT" value={s?.csat?.average != null ? `${s.csat.average} / 5` : '—'} hint={s ? `${s.csat.responses} rating(s)` : undefined} loading={stats.isLoading} />
      </div>
      {!embedded && <SavedViews scope="tickets" filters={filters} onApply={(saved) => setFilters({ ...DEFAULT_TICKET_FILTERS, status: '', ...saved })} />}
      <DataTable
        {...table.tableProps}
        searchPlaceholder="Search subject, code or person…"
        toolbar={(
          <div className="flex flex-wrap gap-2">
            <select className={`${inputCls} w-auto py-1.5`} value={filters.status} onChange={setF('status')} aria-label="Status">
              <option value="open,in_progress,waiting_on_school">All open</option>
              <option value="">Any status</option>
              {TICKET_STATUSES.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}
            </select>
            <select className={`${inputCls} w-auto py-1.5`} value={filters.priority} onChange={setF('priority')} aria-label="Priority">
              <option value="">Any priority</option>
              {TICKET_PRIORITIES.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}
            </select>
            <select className={`${inputCls} w-auto py-1.5`} value={filters.assignedToId} onChange={setF('assignedToId')} aria-label="Assignee">
              <option value="">Anyone</option>
              <option value="unassigned">Unassigned</option>
              {(agents.data || []).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
            <select className={`${inputCls} w-auto py-1.5`} value={filters.sort} onChange={setF('sort')} aria-label="Sort">
              <option value="">Latest activity</option>
              <option value="due">Due soonest</option>
              <option value="priority">Highest priority</option>
            </select>
            <label className="flex items-center gap-1.5 text-xs text-ink-soft">
              <input type="checkbox" checked={filters.breached === 'true'} onChange={(e) => setFilters({ ...filters, breached: e.target.checked ? 'true' : '' })} /> SLA breached only
            </label>
          </div>
        )}
        columns={[
          { key: 'code', header: 'Ticket', render: (r) => <span className="font-mono text-xs">{r.code}</span> },
          { key: 'subject', header: 'Subject', render: (r) => <span className="font-medium text-ink-strong">{r.subject}</span> },
          ...(schoolId ? [] : [{ key: 'school', header: 'School', render: (r) => r.school?.name || '—' }]),
          { key: 'priority', header: 'Priority', render: (r) => <Badge tone={PRIORITY_TONE[r.priority]}>{labelOf(TICKET_PRIORITIES, r.priority)}</Badge> },
          { key: 'status', header: 'Status', render: (r) => <StatusPill status={r.status} map={TICKET_STATUS_MAP} label={labelOf(TICKET_STATUSES, r.status)} /> },
          { key: 'sla', header: 'SLA', render: (r) => <SlaBadge ticket={r} /> },
          { key: 'assignee', header: 'Assignee', render: (r) => r.assignedTo?.name || <span className="text-ink-muted">Unassigned</span> },
          { key: 'activity', header: 'Last activity', render: (r) => `${formatWhen(r.lastActivityAt)} · ${r.lastActivityBy}` },
        ]}
        onRowClick={(r) => setOpenId(r.id)}
        label="tickets"
        emptyTitle="No tickets match these filters"
      />
      <TicketDrawer id={openId} onClose={closeDrawer} />
    </div>
  );
}
