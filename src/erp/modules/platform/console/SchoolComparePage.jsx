import { useMemo, useState } from 'react';
import { useQueries, useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import { GitCompare, Plus, X } from 'lucide-react';
import { api } from '../../../api';
import { Badge, Card, StatusPill } from '../../../components/ui';
import { ConsoleHeader } from '../ui';
import { STATUS_MAP, formatDate, money, statusLabel } from '../lib';
import { UtilizationBar } from '../components';

/*
 * School comparison (C4): up to four schools side by side — status, plan, subscription,
 * capacity, modules and communication — from GET /platform/schools/:id and /:id/modules.
 * Selection lives in the URL (?ids=a,b,c) so a comparison can be shared or bookmarked.
 */

export const MAX_COMPARE = 4;

export function parseIds(raw) {
  return [...new Set(String(raw || '').split(',').map((s) => s.trim()).filter(Boolean))].slice(0, MAX_COMPARE);
}

function Row({ label, schools, render }) {
  return (
    <tr className="border-t border-line-soft align-top">
      <th scope="row" className="sticky left-0 z-[1] w-40 bg-white px-3 py-2.5 text-left text-xs font-semibold text-ink-muted">{label}</th>
      {schools.map((s, i) => <td key={s?.id || i} className="min-w-[180px] px-3 py-2.5 text-sm">{s ? render(s) : '…'}</td>)}
    </tr>
  );
}

export function SchoolComparePage() {
  const [params, setParams] = useSearchParams();
  const ids = parseIds(params.get('ids'));
  const [q, setQ] = useState('');
  const setIds = (next) => setParams(next.length ? { ids: next.join(',') } : {});

  const details = useQueries({
    queries: ids.map((id) => ({
      queryKey: ['platform', 'school', id],
      queryFn: async () => (await api.get(`/platform/schools/${id}`)).data.data,
    })),
  });
  const modules = useQueries({
    queries: ids.map((id) => ({
      queryKey: ['platform', 'school-modules', id],
      queryFn: async () => (await api.get(`/platform/schools/${id}/modules`)).data.data,
    })),
  });
  const picker = useQuery({
    queryKey: ['platform', 'compare-picker', q],
    queryFn: async () => (await api.get('/platform/schools', { params: { q: q || undefined, page: 1, limit: 8 } })).data.data,
    enabled: ids.length < MAX_COMPARE,
  });

  const schools = details.map((d) => d.data);
  const modsBySchool = modules.map((m) => new Set(m.data?.web || m.data?.enabled || []));
  const allModules = useMemo(() => {
    const names = new Map();
    modules.forEach((m) => (m.data?.modules || []).forEach((row) => { if (!row.isCore) names.set(row.key, row.name); }));
    return [...names.entries()].sort((a, b) => a[1].localeCompare(b[1]));
  }, [modules]);
  const options = (Array.isArray(picker.data) ? picker.data : picker.data?.data || []).filter((s) => !ids.includes(s.id));

  return (
    <div className="min-w-0">
      <ConsoleHeader
        theme="indigo"
        icon={GitCompare}
        title="Compare schools"
        subtitle={`Side-by-side view of up to ${MAX_COMPARE} schools`}
        crumbs={[{ label: 'Home', to: '/app' }, { label: 'All Schools', to: '/app/schools' }, { label: 'Compare' }]}
      />

      {ids.length < MAX_COMPARE && (
        <Card className="mb-4" title="Add a school">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <input
              className="h-10 min-w-0 flex-1 rounded-lg border border-line bg-white px-3 text-sm"
              placeholder="Search by name, code or city"
              aria-label="Search schools to compare"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {picker.isLoading && <span className="text-sm text-ink-muted">Loading…</span>}
            {options.map((s) => (
              <button key={s.id} type="button" className="inline-flex items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-sm hover:bg-surface-subtle" onClick={() => setIds([...ids, s.id])}>
                <Plus size={13} aria-hidden="true" /> {s.name} <span className="text-xs text-ink-muted">{s.code}</span>
              </button>
            ))}
            {!picker.isLoading && options.length === 0 && <span className="text-sm text-ink-muted">No more schools match.</span>}
          </div>
        </Card>
      )}

      {ids.length === 0 ? (
        <Card><p className="py-8 text-center text-sm text-ink-muted">Pick two or more schools above, or select them on <Link className="text-primary underline" to="/app/schools">All Schools</Link> and choose “Compare”.</p></Card>
      ) : (
        <Card padded={false}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] border-collapse">
              <thead>
                <tr>
                  <th className="sticky left-0 z-[1] bg-white px-3 py-3" aria-label="Field" />
                  {schools.map((s, i) => (
                    <th key={ids[i]} scope="col" className="px-3 py-3 text-left align-top">
                      <div className="flex items-start justify-between gap-2">
                        <Link to={`/app/schools/${ids[i]}`} className="min-w-0 text-sm font-semibold text-ink-strong hover:text-primary">
                          <span className="block truncate">{s?.name || (details[i].isError ? 'Unavailable' : 'Loading…')}</span>
                          <span className="block text-xs font-normal text-ink-muted">{s?.code}</span>
                        </Link>
                        <button type="button" aria-label={`Remove ${s?.name || 'school'}`} className="grid h-7 w-7 shrink-0 place-items-center rounded-md text-ink-muted hover:bg-surface-subtle" onClick={() => setIds(ids.filter((x) => x !== ids[i]))}><X size={14} /></button>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                <Row label="Status" schools={schools} render={(s) => <StatusPill status={s.status} map={STATUS_MAP} label={statusLabel(s.status)} />} />
                <Row label="Plan" schools={schools} render={(s) => (s.subscription?.plan ? <Badge tone="blue">{s.subscription.plan.name}</Badge> : <span className="text-ink-muted">No plan</span>)} />
                <Row label="Plan version" schools={schools} render={(s) => (s.subscription?.entitlement?.planVersion ? `v${s.subscription.entitlement.planVersion}` : '—')} />
                <Row label="Billing" schools={schools} render={(s) => (s.subscription ? `${String(s.subscription.billingCycle || '').replace('_', '-')} · ${money(s.subscription.amount)}` : '—')} />
                <Row label="Valid until" schools={schools} render={(s) => formatDate(s.subscription?.endDate)} />
                <Row label="Students" schools={schools} render={(s) => <UtilizationBar used={s.usage?.student?.used} limit={s.usage?.student?.limit} level={s.usage?.student?.level} compact />} />
                <Row label="Staff" schools={schools} render={(s) => <UtilizationBar used={s.usage?.staff?.used} limit={s.usage?.staff?.limit} level={s.usage?.staff?.level} compact />} />
                <Row label="Board / city" schools={schools} render={(s) => [s.board, s.city].filter(Boolean).join(' · ') || '—'} />
                <Row label="Communication" schools={schools} render={(s) => (s.communication && s.communication.enabled === false ? <Badge tone="red">All off</Badge> : <Badge tone="green">Allowed</Badge>)} />
                <Row label="Admin last login" schools={schools} render={(s) => formatDate(s.admin?.lastLoginAt)} />
                <Row label="Created" schools={schools} render={(s) => formatDate(s.createdAt)} />
                {allModules.map(([key, name]) => (
                  <tr key={key} className="border-t border-line-soft">
                    <th scope="row" className="sticky left-0 z-[1] bg-white px-3 py-2 text-left text-xs font-medium text-ink-body">{name}</th>
                    {ids.map((id, i) => (
                      <td key={id} className="px-3 py-2 text-sm">
                        {modules[i].data ? (modsBySchool[i].has(key) ? <Badge tone="green">On</Badge> : <Badge tone="gray">Off</Badge>) : '…'}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </div>
  );
}
