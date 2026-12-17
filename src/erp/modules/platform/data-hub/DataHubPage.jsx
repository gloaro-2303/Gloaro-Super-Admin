import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useSearchParams } from 'react-router-dom';
import {
  CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { Download, Eye, Layers, Network, Pencil, Plus, RefreshCw, Search, ShieldCheck, Trash2, Users } from 'lucide-react';
import { api, errorMessage } from '../../../api';
import {
  Badge, Button, Card, Drawer, EmptyState, ErrorState, Modal, Pagination, Spinner, StatCard, Tabs, useNotify,
} from '../../../components/ui';
import { ConsoleHeader, SchoolCell } from '../ui';
import { PLATFORM, listOf, money, rangeParams, usePlatformAccess, usePlatformQuery } from '../lib';
import {
  DateRangeFilter, Field, PrivilegedActionDialog, inputCls, usePlatformMutation,
} from '../components';
import { GroupFilterBar, useGlobalGroupFilter, useGroups } from './GroupFilterBar';
import {
  BULK_ACTIONS, GROUP_TYPES, LEADERBOARD_OPTIONS, bulkPayload, bulkScope, bytesText, groupTypeLabel, heatClass, pctText,
} from './lib';

/*
 * Schools Overview (track F2): the platform owner's cross-school hub.
 *   Analytics  – per-school / per-group comparison from the school_daily_metrics rollup
 *   Groups     – trusts, chains, regions, zones, franchises and tags (multi-membership, sub-groups)
 *   Explorer   – read-only, masked, audited search across every school's people
 *   Bulk       – plan / modules / communication / limits / maintenance / announcement by group
 * The global group filter (saved per admin) scopes analytics, explorer and the All Schools list.
 */

const AXIS = { fontSize: 11, fill: 'currentColor' };
const num = (v) => (v === null || v === undefined ? '—' : Number(v).toLocaleString('en-IN'));

async function download(url, params, filename, notify) {
  try {
    const res = await api.get(url, { params, responseType: 'blob' });
    const href = URL.createObjectURL(res.data);
    const a = document.createElement('a');
    a.href = href;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
  } catch (error) {
    notify.error(errorMessage(error));
  }
}

// ================================================================== analytics

const COLUMNS = [
  ['name', 'School'], ['studentsEnd', 'Students'], ['studentGrowth', 'Growth'], ['staffEnd', 'Staff'], ['admissions', 'Admissions'],
  ['attendanceRate', 'Attendance'], ['collectionRate', 'Fee collection'], ['feeOutstanding', 'Outstanding'],
  ['mobileAdoption', 'Mobile'], ['messagesSent', 'Messages'], ['ticketsOpened', 'Tickets'], ['platformRevenue', 'Revenue'],
];

function cellOf(key, row) {
  if (key === 'name') return <Link to={`/app/schools/${row.schoolId}`} className="hover:underline"><SchoolCell name={row.name} code={row.code} /></Link>;
  if (['attendanceRate', 'collectionRate', 'mobileAdoption'].includes(key)) return pctText(row[key]);
  if (['feeOutstanding', 'platformRevenue'].includes(key)) return money(row[key]);
  if (key === 'studentGrowth') return <span className={row[key] < 0 ? 'text-danger-700' : row[key] > 0 ? 'text-success-700' : ''}>{row[key] > 0 ? '+' : ''}{num(row[key])}</span>;
  return num(row[key]);
}

function AnalyticsTab({ scope }) {
  const { can } = usePlatformAccess();
  const notify = useNotify();
  const [range, setRange] = useState({ range: '30d' });
  const [metric, setMetric] = useState('studentsEnd');
  const [sort, setSort] = useState({ sortBy: 'studentsEnd', sortDir: 'desc' });
  const [page, setPage] = useState(1);
  const params = { ...rangeParams(range), ...scope, metric, ...sort, page, limit: 25 };
  const q = usePlatformQuery('data-hub-analytics', '/platform/data-hub/analytics', params);
  const refresh = usePlatformMutation(() => api.post('/platform/data-hub/metrics/refresh', { range: range.range === 'custom' ? undefined : range.range, from: range.from, to: range.to }), {
    success: (r) => `Rebuilt ${num(r?.data?.rows)} daily rows`,
  });
  const d = q.data;
  const t = d?.totals || {};
  const exportParams = { ...rangeParams(range), ...scope, sortBy: sort.sortBy, sortDir: sort.sortDir };

  const sortBy = (key) => { setPage(1); setSort((s) => ({ sortBy: key, sortDir: s.sortBy === key && s.sortDir === 'desc' ? 'asc' : 'desc' })); };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <DateRangeFilter value={range} onChange={(v) => { setRange(v); setPage(1); }} />
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" onClick={() => refresh.mutate()} loading={refresh.isPending}><RefreshCw size={14} /> Refresh numbers</Button>
          {can('data.export') && (
            <>
              <Button variant="secondary" size="sm" onClick={() => download('/platform/data-hub/analytics/export', { ...exportParams, format: 'csv' }, 'school-analytics.csv', notify)}><Download size={14} /> CSV</Button>
              <Button variant="secondary" size="sm" onClick={() => download('/platform/data-hub/analytics/export', { ...exportParams, format: 'xlsx' }, 'school-analytics.xlsx', notify)}><Download size={14} /> Excel</Button>
            </>
          )}
        </div>
      </div>
      {q.isError && <ErrorState error={q.error} onRetry={q.refetch} />}
      {q.isLoading ? <Spinner /> : d && (
        <>
          <p className="text-xs text-ink-muted">{d.range.from} → {d.range.to} · {num(t.schools)} schools{d.coverage?.filled ? ' · numbers were just computed' : ''}</p>
          <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
            <StatCard label="Students" value={num(t.studentsEnd)} hint={`${t.studentGrowth >= 0 ? '+' : ''}${num(t.studentGrowth)} in range`} />
            <StatCard label="Staff" value={num(t.staffEnd)} />
            <StatCard label="Attendance" value={pctText(t.attendanceRate)} hint={`Staff ${pctText(t.staffAttendanceRate)}`} />
            <StatCard label="Fees collected" value={money(t.feeCollected)} hint={`${pctText(t.collectionRate)} of ${money(t.feeBilled)}`} />
            <StatCard label="Mobile adoption" value={pctText(t.mobileAdoption)} hint={`${num(t.mobileActivePeak)} peak/day`} />
            <StatCard label="Platform revenue" value={money(t.platformRevenue)} hint="ex GST" />
          </div>

          {d.trend.length > 1 && (
            <Card title="Trend">
              <div className="h-64 text-ink-muted">
                <ResponsiveContainer>
                  <LineChart data={d.trend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis dataKey="date" tick={AXIS} />
                    <YAxis yAxisId="l" tick={AXIS} />
                    <YAxis yAxisId="r" orientation="right" domain={[0, 100]} tick={AXIS} />
                    <Tooltip />
                    <Legend />
                    <Line yAxisId="l" type="monotone" dataKey="students" name="Students" stroke="#4f46e5" dot={false} strokeWidth={2} />
                    <Line yAxisId="r" type="monotone" dataKey="attendanceRate" name="Attendance %" stroke="#16a34a" dot={false} strokeWidth={2} connectNulls />
                    <Line yAxisId="l" type="monotone" dataKey="admissions" name="Admissions" stroke="#f79009" dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>
          )}

          <div className="grid gap-4 xl:grid-cols-2">
            <Card title="Groups" subtitle="Roll-up of every group that has a school in scope">
              {d.groups.length ? (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead><tr className="text-left text-xs text-ink-muted"><th className="py-1.5">Group</th><th>Schools</th><th>Students</th><th>Attendance</th><th>Collection</th><th>Revenue</th></tr></thead>
                    <tbody>
                      {d.groups.map((g) => (
                        <tr key={g.groupId} className="border-t border-line-soft">
                          <td className="py-1.5">{g.name} <Badge tone="gray">{groupTypeLabel(g.type)}</Badge></td>
                          <td>{g.schools}</td><td>{num(g.studentsEnd)}</td><td>{pctText(g.attendanceRate)}</td><td>{pctText(g.collectionRate)}</td><td>{money(g.platformRevenue)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : <EmptyState icon={Layers} title="No groups in scope" description="Create groups in the Groups tab to compare trusts, regions or tags." />}
            </Card>
            <Card
              title="Leaderboard"
              actions={(
                <select className={`${inputCls} w-auto py-1.5 text-xs`} value={metric} onChange={(e) => setMetric(e.target.value)} aria-label="Leaderboard metric">
                  {LEADERBOARD_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
                </select>
              )}
            >
              <ol className="space-y-1.5 text-sm">
                {d.leaderboard.rows.map((r) => (
                  <li key={r.schoolId} className="flex items-center justify-between gap-2">
                    <span className="min-w-0 truncate"><span className="mr-2 inline-block w-6 text-right font-semibold text-ink-muted">{r.rank}.</span>{r.name}</span>
                    <span className="font-semibold">{['attendanceRate', 'collectionRate', 'mobileAdoption'].includes(metric) ? pctText(r.value) : ['feeOutstanding', 'platformRevenue'].includes(metric) ? money(r.value) : num(r.value)}</span>
                  </li>
                ))}
                {!d.leaderboard.rows.length && <li className="text-ink-muted">No data for this range.</li>}
              </ol>
            </Card>
          </div>

          <Card title="Compare schools" subtitle="Click a column to sort" padded={false}>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[960px] text-sm">
                <thead>
                  <tr className="text-left text-xs text-ink-muted">
                    {COLUMNS.map(([key, label]) => (
                      <th key={key} className="px-3 py-2">
                        <button type="button" className="font-semibold hover:text-primary" onClick={() => sortBy(key)} aria-sort={sort.sortBy === key ? (sort.sortDir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                          {label}{sort.sortBy === key ? (sort.sortDir === 'asc' ? ' ↑' : ' ↓') : ''}
                        </button>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {d.schools.map((row) => (
                    <tr key={row.schoolId} className="border-t border-line-soft">
                      {COLUMNS.map(([key]) => <td key={key} className="px-3 py-2">{cellOf(key, row)}</td>)}
                    </tr>
                  ))}
                </tbody>
              </table>
              {!d.schools.length && <EmptyState title="No schools in scope" />}
            </div>
            {d.pagination?.pages > 1 && <div className="p-3"><Pagination page={page} pageSize={d.pagination.limit} total={d.pagination.total} onPageChange={setPage} label="schools" /></div>}
          </Card>

          {d.heatmap.rows.length > 0 && (
            <Card title="Attendance heatmap" subtitle="Daily student attendance % for the largest schools in scope">
              <div className="overflow-x-auto">
                <table className="text-[11px]">
                  <thead><tr><th className="sticky left-0 bg-white pr-2 text-left">School</th>{d.heatmap.days.map((day) => <th key={day} className="px-0.5 font-normal text-ink-muted">{day.slice(8)}</th>)}</tr></thead>
                  <tbody>
                    {d.heatmap.rows.map((r) => (
                      <tr key={r.schoolId}>
                        <td className="sticky left-0 max-w-[180px] truncate bg-white pr-2">{r.name}</td>
                        {r.values.map((v, i) => <td key={d.heatmap.days[i]} title={`${d.heatmap.days[i]}: ${pctText(v)}`} className={`h-6 min-w-[26px] text-center ${heatClass(v)}`}>{v === null ? '' : Math.round(v)}</td>)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          )}
        </>
      )}
    </div>
  );
}

// ================================================================== groups

function GroupForm({ group, groups, onClose }) {
  const admins = usePlatformQuery('admins', '/platform/admins');
  const [form, setForm] = useState(() => ({
    name: group?.name || '', code: group?.code || '', type: group?.type || 'region', description: group?.description || '',
    color: group?.color || '', parentId: group?.parentId || '', managerIds: (group?.managers || []).map((m) => m.id),
  }));
  const save = usePlatformMutation(() => {
    const body = {
      name: form.name, type: form.type, description: form.description || null, color: form.color || null,
      parentId: form.parentId || null, managerIds: form.managerIds, ...(form.code ? { code: form.code } : {}),
    };
    return group ? api.patch(`/platform/data-hub/groups/${group.id}`, body) : api.post('/platform/data-hub/groups', body);
  }, { success: group ? 'Group updated' : 'Group created', onSuccess: onClose });
  const adminList = listOf(admins.data);
  return (
    <Modal
      open
      title={group ? `Edit ${group.name}` : 'New group'}
      onClose={onClose}
      footer={(<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button onClick={() => save.mutate()} loading={save.isPending} disabled={form.name.trim().length < 2}>Save</Button></>)}
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Name" required><input className={inputCls} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
        <Field label="Code" hint="Left empty, it is made from the name"><input className={inputCls} value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} /></Field>
        <Field label="Type">
          <select className={inputCls} value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>{GROUP_TYPES.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}</select>
        </Field>
        <Field label="Parent group">
          <select className={inputCls} value={form.parentId} onChange={(e) => setForm({ ...form, parentId: e.target.value })}>
            <option value="">None (top level)</option>
            {groups.filter((g) => g.id !== group?.id).map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
        </Field>
        <Field label="Colour"><input type="color" className="h-10 w-16" value={form.color || '#4f46e5'} onChange={(e) => setForm({ ...form, color: e.target.value })} /></Field>
        <Field label="Account managers" hint="Platform admins responsible for these schools">
          <select multiple className={`${inputCls} h-24`} value={form.managerIds} onChange={(e) => setForm({ ...form, managerIds: [...e.target.selectedOptions].map((o) => o.value) })}>
            {adminList.map((a) => <option key={a.id} value={a.id}>{`${a.firstName || ''} ${a.lastName || ''}`.trim() || a.email}</option>)}
          </select>
        </Field>
        <Field label="Description" className="sm:col-span-2"><textarea className={inputCls} rows={2} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></Field>
      </div>
    </Modal>
  );
}

function MembersDrawer({ group, onClose, canEdit }) {
  const [q, setQ] = useState('');
  const detail = useQuery({
    queryKey: [PLATFORM, 'data-hub', 'group', group.id],
    queryFn: async () => (await api.get(`/platform/data-hub/groups/${group.id}`, { params: { limit: 200, includeSubgroups: 'false' } })).data.data,
  });
  const picker = useQuery({
    queryKey: [PLATFORM, 'data-hub', 'member-picker', q],
    queryFn: async () => (await api.get('/platform/schools', { params: { q, page: 1, limit: 10 } })).data.data,
    enabled: canEdit && q.trim().length >= 2,
  });
  const change = usePlatformMutation(({ add = [], remove = [] }) => api.put(`/platform/data-hub/groups/${group.id}/members`, { add, remove, reason: 'Group membership' }), { success: 'Members updated' });
  const members = detail.data?.schools || [];
  const memberIds = new Set(members.map((s) => s.id));
  const options = listOf(picker.data).filter((s) => !memberIds.has(s.id));
  return (
    <Drawer open title={`${group.name} — schools`} onClose={onClose}>
      {canEdit && (
        <div className="mb-4">
          <Field label="Add a school"><input className={inputCls} placeholder="Search by name or code" value={q} onChange={(e) => setQ(e.target.value)} /></Field>
          <ul className="mt-2 space-y-1">
            {options.map((s) => (
              <li key={s.id} className="flex items-center justify-between rounded-lg border border-line-soft px-2 py-1.5 text-sm">
                <SchoolCell name={s.name} code={s.code} />
                <Button size="sm" variant="secondary" onClick={() => change.mutate({ add: [s.id] })}><Plus size={14} /> Add</Button>
              </li>
            ))}
          </ul>
        </div>
      )}
      {detail.isLoading ? <Spinner /> : (
        <ul className="space-y-1">
          {members.map((s) => (
            <li key={s.id} className="flex items-center justify-between rounded-lg px-2 py-1.5 text-sm hover:bg-surface-sunken">
              <Link to={`/app/schools/${s.id}`}><SchoolCell name={s.name} code={s.code} /></Link>
              {canEdit && <Button size="sm" variant="ghost" onClick={() => change.mutate({ remove: [s.id] })} aria-label={`Remove ${s.name}`}><Trash2 size={14} /></Button>}
            </li>
          ))}
          {!members.length && <EmptyState title="No schools in this group yet" />}
        </ul>
      )}
    </Drawer>
  );
}

function GroupsTab() {
  const { can } = usePlatformAccess();
  const canEdit = can('groups.manage');
  const [type, setType] = useState('');
  const groups = useGroups(type ? { type } : undefined);
  const all = useGroups();
  const [editing, setEditing] = useState(null); // group | 'new'
  const [members, setMembers] = useState(null);
  const [deleting, setDeleting] = useState(null);
  const del = usePlatformMutation(({ reason }) => api.delete(`/platform/data-hub/groups/${deleting.id}`, { data: { reason } }), { success: 'Group deleted' });
  const list = Array.isArray(groups.data) ? groups.data : [];
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <select className={`${inputCls} w-auto`} value={type} onChange={(e) => setType(e.target.value)} aria-label="Group type">
          <option value="">All types</option>
          {GROUP_TYPES.map((g) => <option key={g.value} value={g.value}>{g.label}</option>)}
        </select>
        {canEdit && <Button onClick={() => setEditing('new')}><Plus size={16} /> New group</Button>}
      </div>
      {groups.isError && <ErrorState error={groups.error} onRetry={groups.refetch} />}
      {groups.isLoading ? <Spinner /> : list.length ? (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {list.map((g) => (
            <Card key={g.id} bodyClassName="space-y-2">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 truncate font-semibold text-ink-strong"><span aria-hidden="true" className="inline-block h-2.5 w-2.5 shrink-0 rounded-full bg-primary" style={g.color ? { backgroundColor: g.color } : undefined} />{g.name}</p>
                  <p className="text-xs text-ink-muted">{g.code} · {groupTypeLabel(g.type)}{g.parent ? ` · under ${g.parent.name}` : ''}</p>
                </div>
                <Badge tone="blue">{g.schoolCount} schools</Badge>
              </div>
              {g.description && <p className="text-sm text-ink-soft">{g.description}</p>}
              {g.managers?.length > 0 && <p className="text-xs text-ink-muted">Managers: {g.managers.map((m) => m.name || m.email).join(', ')}</p>}
              <div className="flex flex-wrap gap-2 pt-1">
                <Button size="sm" variant="secondary" onClick={() => setMembers(g)}><Users size={14} /> Schools</Button>
                {canEdit && <Button size="sm" variant="ghost" onClick={() => setEditing(g)}><Pencil size={14} /> Edit</Button>}
                {canEdit && <Button size="sm" variant="ghost" onClick={() => setDeleting(g)}><Trash2 size={14} /> Delete</Button>}
              </div>
            </Card>
          ))}
        </div>
      ) : <EmptyState icon={Network} title="No groups yet" description="Group schools by trust, chain, region, zone, franchise or tag to filter and compare them." action={canEdit && <Button size="sm" onClick={() => setEditing('new')}><Plus size={14} /> New group</Button>} />}
      {editing && <GroupForm group={editing === 'new' ? null : editing} groups={Array.isArray(all.data) ? all.data : []} onClose={() => setEditing(null)} />}
      {members && <MembersDrawer group={members} canEdit={canEdit} onClose={() => setMembers(null)} />}
      <PrivilegedActionDialog
        open={Boolean(deleting)}
        title={`Delete ${deleting?.name || ''}?`}
        message="Schools stay as they are; only the grouping is removed. Sub-groups move up one level."
        confirmLabel="Delete group"
        onClose={() => setDeleting(null)}
        onConfirm={({ reason }) => del.mutateAsync({ reason })}
      />
    </div>
  );
}

// ================================================================== explorer

const TYPES = [{ value: 'all', label: 'Everyone' }, { value: 'student', label: 'Students' }, { value: 'staff', label: 'Staff' }, { value: 'parent', label: 'Parents' }, { value: 'user', label: 'School users' }];

function RecordDrawer({ target, onClose }) {
  const [reason, setReason] = useState('');
  const [submitted, setSubmitted] = useState('');
  const rec = useQuery({
    queryKey: [PLATFORM, 'data-hub', 'record', target.type, target.id, submitted],
    queryFn: async () => (await api.get(`/platform/data-hub/explorer/${target.type}/${target.id}`, { params: { reason: submitted } })).data.data,
    enabled: submitted.length >= 5,
    retry: false,
    staleTime: Infinity,
  });
  const r = rec.data;
  const rows = r ? Object.entries(r).filter(([k, v]) => !['readOnly', 'masked', 'school', 'id', 'type', 'name', 'guardians', 'classes', 'children', 'attendance30d', 'fees'].includes(k) && v !== null && v !== undefined && v !== '') : [];
  return (
    <Drawer open title={target.name || 'Record'} onClose={onClose}>
      {!submitted ? (
        <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); setSubmitted(reason.trim()); }}>
          <p className="flex gap-2 rounded-lg bg-warning-50 p-3 text-sm text-warning-700"><ShieldCheck size={16} className="mt-0.5 shrink-0" /> Opening a school's record is logged in the audit trail with your name, the reason and the school.</p>
          <Field label="Reason for viewing" required hint="At least 5 characters, e.g. a ticket number"><input className={inputCls} value={reason} onChange={(e) => setReason(e.target.value)} autoFocus /></Field>
          <Button type="submit" disabled={reason.trim().length < 5}><Eye size={14} /> Open read-only</Button>
        </form>
      ) : rec.isLoading ? <Spinner /> : rec.isError ? <ErrorState error={rec.error} onRetry={() => setSubmitted('')} /> : r && (
        <div className="space-y-4 text-sm">
          <div className="flex flex-wrap items-center gap-2"><Badge tone="gray">Read-only</Badge><Badge tone="gray">Contact details masked</Badge></div>
          <p><Link to={`/app/schools/${r.school.id}`} className="font-semibold text-primary hover:underline">{r.school.name}</Link> <span className="text-ink-muted">({r.school.code}{r.school.city ? `, ${r.school.city}` : ''})</span></p>
          <dl className="grid grid-cols-2 gap-x-3 gap-y-2">
            {rows.map(([k, v]) => (<div key={k}><dt className="text-xs text-ink-muted">{k.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase())}</dt><dd className="break-words">{/At$|Date$|On$/.test(k) && typeof v === 'string' ? new Date(v).toLocaleDateString('en-GB') : String(v)}</dd></div>))}
          </dl>
          {r.classes?.length > 0 && <p><span className="text-ink-muted">Class:</span> {r.classes.map((c) => `${c.class || ''} ${c.section || ''}`.trim()).join(', ')}</p>}
          {r.attendance30d && <p><span className="text-ink-muted">Attendance (30 days):</span> {pctText(r.attendance30d.rate)} · {r.attendance30d.present}/{r.attendance30d.marked} days</p>}
          {r.fees && <p><span className="text-ink-muted">Fees:</span> billed {money(r.fees.billed)}, paid {money(r.fees.paid)}, due {money(r.fees.outstanding)}</p>}
          {r.guardians?.length > 0 && (<div><p className="mb-1 text-xs font-semibold text-ink-muted">Guardians</p><ul className="space-y-1">{r.guardians.map((g) => <li key={g.parentId}>{g.name} ({g.relationship}) · {g.phone || '—'} · {g.email || '—'}</li>)}</ul></div>)}
          {r.children?.length > 0 && (<div><p className="mb-1 text-xs font-semibold text-ink-muted">Children</p><ul className="space-y-1">{r.children.map((c) => <li key={c.studentId}>{c.name} · {c.admissionNo} · {c.relationship}</li>)}</ul></div>)}
        </div>
      )}
    </Drawer>
  );
}

function ExplorerTab({ scope }) {
  const [form, setForm] = useState({ q: '', type: 'all' });
  const [search, setSearch] = useState(null);
  const [page, setPage] = useState(1);
  const [open, setOpen] = useState(null);
  const res = useQuery({
    queryKey: [PLATFORM, 'data-hub', 'explorer', search, page, scope],
    queryFn: async () => (await api.get('/platform/data-hub/explorer/search', { params: { ...search, ...scope, page, limit: 20 } })).data.data,
    enabled: Boolean(search),
    retry: false,
    staleTime: 30_000,
  });
  const d = res.data;
  return (
    <div className="space-y-3">
      <form className="flex flex-wrap items-end gap-2" onSubmit={(e) => { e.preventDefault(); setPage(1); setSearch({ q: form.q.trim(), type: form.type }); }}>
        <Field label="Search every school" className="min-w-[240px] flex-1"><input className={inputCls} placeholder="Name, admission / employee no., phone or email" value={form.q} onChange={(e) => setForm({ ...form, q: e.target.value })} /></Field>
        <Field label="Who"><select className={inputCls} value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>{TYPES.map((t) => <option key={t.value} value={t.value}>{t.label}</option>)}</select></Field>
        <Button type="submit" disabled={form.q.trim().length < 2}><Search size={14} /> Search</Button>
      </form>
      <p className="text-xs text-ink-muted">Read-only. Phone numbers and emails are partly hidden. Every search is recorded in the audit log.</p>
      {res.isError && <ErrorState error={res.error} onRetry={res.refetch} />}
      {res.isLoading && <Spinner />}
      {d && (
        <Card padded={false} title={`${num(d.totalHits)} match(es)`} subtitle={Object.entries(d.totals).map(([k, v]) => `${k}: ${v}`).join(' · ')}>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead><tr className="text-left text-xs text-ink-muted"><th className="px-3 py-2">Name</th><th>Type</th><th>School</th><th>Reference</th><th>Phone</th><th>Email</th><th>Status</th><th /></tr></thead>
              <tbody>
                {d.results.map((r) => (
                  <tr key={`${r.type}-${r.id}`} className="border-t border-line-soft">
                    <td className="px-3 py-2 font-medium">{r.name}</td>
                    <td><Badge tone="gray">{r.type}{r.role ? ` · ${r.role}` : ''}{r.designation ? ` · ${r.designation}` : ''}</Badge></td>
                    <td>{r.school?.name || '—'}</td>
                    <td>{r.reference || (r.children !== undefined ? `${r.children} child(ren)` : '—')}</td>
                    <td className="font-mono text-xs">{r.phone || '—'}</td>
                    <td className="font-mono text-xs">{r.email || '—'}</td>
                    <td>{r.status || '—'}</td>
                    <td className="pr-3 text-right"><Button size="sm" variant="ghost" onClick={() => setOpen(r)}><Eye size={14} /> View</Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!d.results.length && <EmptyState icon={Search} title="No matches" description="Try another spelling, or clear the group filter." />}
          </div>
          {d.pagination && d.pagination.total > d.pagination.limit && <div className="p-3"><Pagination page={page} pageSize={d.pagination.limit} total={d.pagination.total} onPageChange={setPage} label="matches" /></div>}
        </Card>
      )}
      {open && <RecordDrawer target={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

// ================================================================== bulk

function BulkFields({ action, f, set }) {
  const plans = usePlatformQuery('plans', '/platform/plans', undefined, action === 'assign_plan' || action === 'apply_version');
  const modules = usePlatformQuery('modules', '/platform/modules', undefined, action === 'module_override');
  const planList = listOf(plans.data);
  const moduleList = Array.isArray(modules.data) ? modules.data : modules.data?.modules || [];
  if (action === 'assign_plan' || action === 'apply_version') {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Plan" required><select className={inputCls} value={f.planId || ''} onChange={(e) => set({ planId: e.target.value })}><option value="">Choose…</option>{planList.filter((p) => p.status === 'active').map((p) => <option key={p.id} value={p.id}>{p.name}{p.currentVersion ? ` (v${p.currentVersion})` : ''}</option>)}</select></Field>
        {action === 'assign_plan' && <Field label="Billing cycle"><select className={inputCls} value={f.billingCycle || 'annual'} onChange={(e) => set({ billingCycle: e.target.value })}><option value="monthly">Monthly</option><option value="quarterly">Quarterly</option><option value="half_yearly">Half-yearly</option><option value="annual">Annual</option></select></Field>}
      </div>
    );
  }
  if (action === 'module_override') {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Module" required><select className={inputCls} value={f.moduleKey || ''} onChange={(e) => set({ moduleKey: e.target.value })}><option value="">Choose…</option>{moduleList.filter((m) => !m.isCore).map((m) => <option key={m.key} value={m.key}>{m.name}</option>)}</select></Field>
        <Field label="Set to"><select className={inputCls} value={f.mode || 'on'} onChange={(e) => set({ mode: e.target.value })}><option value="on">Enabled (override)</option><option value="off">Disabled (override)</option><option value="inherit">Back to plan default</option></select></Field>
      </div>
    );
  }
  if (action === 'communication') {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Channel" required><select className={inputCls} value={f.channel || ''} onChange={(e) => set({ channel: e.target.value })}><option value="">Choose…</option><option value="enabled">All communication</option><option value="smsEnabled">SMS</option><option value="emailEnabled">Email</option><option value="pushEnabled">Push</option><option value="whatsappEnabled">WhatsApp</option><option value="inAppEnabled">In-app</option><option value="parentEnabled">Parent messages</option><option value="staffEnabled">Staff messages</option><option value="studentEnabled">Student messages</option></select></Field>
        <Field label="Set to"><select className={inputCls} value={f.channelOn || 'off'} onChange={(e) => set({ channelOn: e.target.value })}><option value="on">On</option><option value="off">Off</option></select></Field>
      </div>
    );
  }
  if (action === 'limits') {
    return (
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Student limit" hint="Leave empty to keep each school's value"><input type="number" min="0" className={inputCls} value={f.studentLimit ?? ''} onChange={(e) => set({ studentLimit: e.target.value })} /></Field>
        <Field label="Staff limit"><input type="number" min="0" className={inputCls} value={f.staffLimit ?? ''} onChange={(e) => set({ staffLimit: e.target.value })} /></Field>
        <Field label="Student policy"><select className={inputCls} value={f.studentPolicy || ''} onChange={(e) => set({ studentPolicy: e.target.value })}><option value="">Keep</option><option value="hard">Block at limit</option><option value="soft">Warn only</option></select></Field>
        <Field label="Staff policy"><select className={inputCls} value={f.staffPolicy || ''} onChange={(e) => set({ staffPolicy: e.target.value })}><option value="">Keep</option><option value="hard">Block at limit</option><option value="soft">Warn only</option></select></Field>
      </div>
    );
  }
  if (action === 'maintenance') {
    return (
      <div className="space-y-3">
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={Boolean(f.clear)} onChange={(e) => set({ clear: e.target.checked })} /> End maintenance for these schools</label>
        {!f.clear && <Field label="Banner message"><input className={inputCls} value={f.message || ''} onChange={(e) => set({ message: e.target.value })} placeholder="We're upgrading your ERP. Back shortly." /></Field>}
      </div>
    );
  }
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label="Title" required className="sm:col-span-2"><input className={inputCls} value={f.title || ''} onChange={(e) => set({ title: e.target.value })} /></Field>
      <Field label="Message" required className="sm:col-span-2"><textarea rows={3} className={inputCls} value={f.body || ''} onChange={(e) => set({ body: e.target.value })} /></Field>
      <Field label="Channels">
        <div className="flex gap-3 text-sm">{['in_app', 'push', 'email'].map((c) => (
          <label key={c} className="flex items-center gap-1"><input type="checkbox" checked={(f.channels || ['in_app']).includes(c)} onChange={(e) => { const cur = f.channels || ['in_app']; set({ channels: e.target.checked ? [...cur, c] : cur.filter((x) => x !== c) }); }} /> {c.replace('_', '-')}</label>
        ))}</div>
      </Field>
      <Field label="Recipients"><select className={inputCls} value={f.recipients || 'admins'} onChange={(e) => set({ recipients: e.target.value })}><option value="admins">School admins</option><option value="staff">Admins & staff</option><option value="all">Everyone</option></select></Field>
    </div>
  );
}

function BulkTab({ filter }) {
  const { can } = usePlatformAccess();
  const notify = useNotify();
  const actions = BULK_ACTIONS.filter((a) => can(a.perm));
  const [action, setAction] = useState(actions[0]?.value || 'communication');
  const [f, setF] = useState({});
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [result, setResult] = useState(null);
  const scope = bulkScope(filter);
  const set = (patch) => { setF((cur) => ({ ...cur, ...patch })); setPreview(null); };
  const body = () => ({ action, scope, payload: bulkPayload(action, f) });

  if (!scope.groupIds.length) {
    return <EmptyState icon={Layers} title="Choose groups first" description="Use the group filter above to pick the trusts, regions or tags this change should apply to." />;
  }
  const runPreview = async () => {
    setBusy(true); setResult(null);
    try { setPreview((await api.post('/platform/data-hub/bulk/preview', body())).data.data); } catch (error) { notify.error(errorMessage(error)); } finally { setBusy(false); }
  };
  const apply = async ({ reason, mfaCode, typed }) => {
    const res = await api.post('/platform/data-hub/bulk/apply', { ...body(), reason, confirm: true, confirmText: typed, ...(mfaCode ? { mfaCode } : {}) });
    setResult(res.data.data);
    setPreview(null);
    notify.success(res.data.message || 'Done');
  };
  return (
    <div className="space-y-4">
      <Card title="Change" subtitle="Applies to every school in the selected groups">
        <div className="space-y-3">
          <Field label="Action"><select className={inputCls} value={action} onChange={(e) => { setAction(e.target.value); setF({}); setPreview(null); }}>{actions.map((a) => <option key={a.value} value={a.value}>{a.label}</option>)}</select></Field>
          <BulkFields action={action} f={f} set={set} />
          <Button onClick={runPreview} loading={busy}>Preview</Button>
        </div>
      </Card>
      {preview && (
        <Card title={`${preview.count} school(s) will change`} actions={preview.count > 0 && <Button variant="danger" onClick={() => setConfirming(true)}>Apply to {preview.count}</Button>}>
          <ul className="max-h-72 space-y-1 overflow-y-auto text-sm">
            {preview.schools.map((s) => <li key={s.id} className="flex justify-between gap-2"><SchoolCell name={s.name} code={s.code} /><span className="text-xs text-ink-muted">{s.plan || 'No plan'} · {s.status}{preview.notes?.find((n) => n.schoolId === s.id) ? ` · ${preview.notes.find((n) => n.schoolId === s.id).note}` : ''}</span></li>)}
          </ul>
        </Card>
      )}
      {result && (
        <Card title={`${result.succeeded} updated · ${result.skipped} skipped · ${result.failed} failed`}>
          <ul className="space-y-1 text-sm">
            {result.results.map((r) => <li key={r.schoolId} className={r.ok ? '' : 'text-danger-700'}>{r.school || r.schoolId}: {r.ok ? (r.skipped ? `skipped — ${r.message}` : 'done') : r.message}</li>)}
          </ul>
        </Card>
      )}
      <PrivilegedActionDialog
        open={confirming}
        title={`Apply to ${preview?.count || 0} schools?`}
        message="Each school gets its own audit entry. Users of these schools may see the change immediately."
        confirmLabel="Apply change"
        typeToConfirm={preview?.confirmText}
        onClose={() => setConfirming(false)}
        onConfirm={apply}
      />
    </div>
  );
}

// ================================================================== page

export function DataHubPage() {
  const { can, canAny } = usePlatformAccess();
  const { filter, params: scope } = useGlobalGroupFilter();
  const [search, setSearch] = useSearchParams();
  const groups = useGroups();
  const tabs = [
    can('data.view') && { key: 'analytics', label: 'Analytics' },
    canAny('groups.view') && { key: 'groups', label: 'Groups', badge: Array.isArray(groups.data) ? groups.data.length : undefined },
    can('data.view') && { key: 'explorer', label: 'Data explorer' },
    canAny('groups.view') && { key: 'bulk', label: 'Bulk by group' },
  ].filter(Boolean);
  const active = tabs.some((t) => t.key === search.get('tab')) ? search.get('tab') : tabs[0]?.key;
  return (
    <div className="min-w-0">
      <ConsoleHeader
        theme="indigo"
        icon={Network}
        title="Schools Overview"
        subtitle="Every school, group and region in one place — compare, search and act across the platform"
        crumbs={[{ label: 'Home', to: '/app' }, { label: 'Schools Overview' }]}
        stats={[
          { label: 'Groups', value: Array.isArray(groups.data) ? groups.data.length : '—' },
          { label: 'Filtered by', value: filter.groupIds?.length ? `${filter.groupIds.length} group(s)` : 'All schools' },
        ]}
      />
      <GroupFilterBar />
      {tabs.length ? (
        <Tabs tabs={tabs} value={active} onChange={(key) => setSearch({ tab: key })}>
          {(key) => (
            <>
              {key === 'analytics' && <AnalyticsTab scope={scope} />}
              {key === 'groups' && <GroupsTab />}
              {key === 'explorer' && <ExplorerTab scope={scope} />}
              {key === 'bulk' && <BulkTab filter={filter} />}
            </>
          )}
        </Tabs>
      ) : <EmptyState title="No access" description="Your platform role does not include the data hub." />}
    </div>
  );
}
