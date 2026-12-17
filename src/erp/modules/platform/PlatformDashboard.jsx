import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertTriangle, Ban, BadgeCheck, Building2, CalendarClock, CircleDollarSign, Clock3, Hourglass,
  IndianRupee, Plus, TrendingUp, Users, UserSquare2, WalletCards,
} from 'lucide-react';
import {
  Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import {
  Card, EmptyState, ErrorState, KpiTile, StatusPill,
} from '../../components/ui';
import { useAuth } from '../../auth';
import {
  STATUS_MAP, formatDate, formatWhen, money, rangeParams, statusLabel, usePlatformQuery,
} from './lib';
import { ConsoleHeader, SchoolCell, consoleBtn } from './ui';
import { DateRangeFilter, UtilizationBar } from './components';
import { GroupFilterBar, useGlobalGroupFilter } from './data-hub/GroupFilterBar'; // FINAL4 global group filter

/*
 * Super Admin dashboard (§1). Every number comes from GET /platform/dashboard (B2) for the selected
 * period; nothing is computed from hard-coded data.
 */

const STATUS_COLORS = {
  active: '#16a34a', trial: '#2563eb', paymentPending: '#d97706', grace: '#f59e0b', suspended: '#dc2626', blocked: '#7f1d1d', expired: '#64748b',
};

export const compactMoney = (value) => {
  const n = Number(value || 0);
  if (n >= 1e7) return `₹${(n / 1e7).toFixed(1)}Cr`;
  if (n >= 1e5) return `₹${(n / 1e5).toFixed(1)}L`;
  if (n >= 1e3) return `₹${(n / 1e3).toFixed(1)}K`;
  return `₹${n.toLocaleString('en-IN')}`;
};

function greeting() {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

const n = (v) => Number(v || 0).toLocaleString('en-IN');

function NearLimitList({ title, rows = [], kind }) {
  return (
    <Card title={title} subtitle={`Schools at 70% or more of their ${kind} limit`}>
      {rows.length === 0 ? <EmptyState title="No school is near its limit" className="py-6" /> : (
        <ul className="space-y-3">
          {rows.slice(0, 6).map((row) => (
            <li key={row.schoolId}>
              <Link to={`/app/schools/${row.schoolId}?tab=limits`} className="block rounded-lg p-1 hover:bg-surface-subtle">
                <p className="mb-1 truncate text-sm font-medium text-ink-strong">{row.name}</p>
                <UtilizationBar used={row.used} limit={row.limit} level={row.level} compact />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

export function PlatformDashboard() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [period, setPeriod] = useState({ range: '30d' });
  const { params: groupScope } = useGlobalGroupFilter(); // FINAL4
  const params = { ...rangeParams(period), ...groupScope };
  const query = usePlatformQuery('dashboard', '/platform/dashboard', params);
  const d = query.data;
  const loading = query.isLoading;
  const schools = d?.schools || {};
  const revenue = d?.revenue || {};

  const statusData = Object.entries(STATUS_COLORS)
    .map(([key, color]) => ({ key, name: statusLabel(key === 'paymentPending' ? 'payment_pending' : key), value: Number(schools[key] || 0), color }))
    .filter((row) => row.value > 0);
  const moduleData = (d?.moduleUsage || []).slice().sort((a, b) => b.schools - a.schools).slice(0, 12);

  return (
    <div>
      <ConsoleHeader
        theme="indigo"
        icon={TrendingUp}
        title={`${greeting()}, ${user?.firstName || 'Admin'}`}
        subtitle="Platform health, revenue and school activity across every tenant"
        loading={loading}
        stats={[
          { label: 'Schools', value: n(schools.total) },
          { label: 'Students', value: n(d?.students?.total) },
          { label: 'Staff', value: n(d?.staff?.total) },
          { label: 'MRR', value: compactMoney(revenue.mrr) },
          { label: 'ARR', value: compactMoney(revenue.arr) },
        ]}
        actions={(
          <>
            <Link to="/app/hierarchy-monitoring" className={consoleBtn.ghost}>Hierarchy monitoring</Link>
            <Link to="/app/create-school" className={consoleBtn.solid}><Plus size={16} /> Add school</Link>
          </>
        )}
      />
      <GroupFilterBar /> {/* FINAL4 */}

      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <DateRangeFilter value={period} onChange={setPeriod} />
        {d?.range && <p className="text-xs text-ink-muted">Showing {formatDate(d.range.from)} – {formatDate(d.range.to)}</p>}
      </div>

      {query.error ? <ErrorState error={query.error} onRetry={() => query.refetch()} className="mb-4" /> : null}

      <section aria-label="School status" className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4 2xl:grid-cols-7">
        <KpiTile label="Total schools" value={n(schools.total)} icon={Building2} loading={loading} />
        <KpiTile label="Active" value={n(schools.active)} icon={BadgeCheck} tone="text-[#067647]" loading={loading} />
        <KpiTile label="Trial" value={n(schools.trial)} icon={Hourglass} tone="text-[#1d4ed8]" loading={loading} />
        <KpiTile label="Payment pending" value={n(schools.paymentPending)} icon={Clock3} tone="text-[#B54708]" loading={loading} />
        <KpiTile label="Suspended" value={n(schools.suspended)} icon={Ban} tone="text-[#B42318]" loading={loading} />
        <KpiTile label="Expired" value={n(schools.expired)} icon={CalendarClock} tone="text-[#475467]" loading={loading} />
        <KpiTile label={`New (${period.range === 'custom' ? 'range' : period.range})`} value={n(schools.newInRange)} icon={Plus} tone="text-[#5b21b6]" loading={loading} />
      </section>

      <section aria-label="Revenue" className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-3 2xl:grid-cols-6">
        <KpiTile label="MRR" value={money(revenue.mrr)} icon={IndianRupee} tone="text-[#067647]" loading={loading} />
        <KpiTile label="ARR" value={money(revenue.arr)} icon={TrendingUp} tone="text-[#067647]" loading={loading} />
        <KpiTile label="Collected (period)" value={money(revenue.collectedInRange)} icon={CircleDollarSign} loading={loading} />
        <KpiTile label="Total collected" value={money(revenue.totalCollected)} icon={WalletCards} loading={loading} />
        <KpiTile label="Pending payments" value={money(revenue.pendingAmount)} icon={Clock3} tone="text-[#B54708]" loading={loading} />
        <KpiTile label="Overdue" value={money(revenue.overdueAmount)} icon={AlertTriangle} tone="text-[#B42318]" loading={loading} />
      </section>

      <div className="mb-4 grid gap-4 lg:grid-cols-3">
        <Card title="Schools by status" className="lg:col-span-1">
          {statusData.length === 0 ? <EmptyState title={loading ? 'Loading…' : 'No schools yet'} className="py-6" /> : (
            <div className="h-64">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie data={statusData} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90} paddingAngle={2}>
                    {statusData.map((row) => <Cell key={row.key} fill={row.color} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
              <ul className="mt-2 flex flex-wrap justify-center gap-3 text-xs">
                {statusData.map((row) => (
                  <li key={row.key} className="flex items-center gap-1"><span className="h-2 w-2 rounded-full" style={{ background: row.color }} />{row.name}: {row.value}</li>
                ))}
              </ul>
            </div>
          )}
        </Card>
        <Card title="Module usage" subtitle="Schools with each module enabled" className="lg:col-span-2">
          {moduleData.length === 0 ? <EmptyState title={loading ? 'Loading…' : 'No module data'} className="py-6" /> : (
            <div className="h-72">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={moduleData} layout="vertical" margin={{ left: 24 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" allowDecimals={false} />
                  <YAxis type="category" dataKey="name" width={140} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="schools" fill="#4454c3" radius={[0, 4, 4, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </Card>
      </div>

      <div className="mb-4 grid gap-4 lg:grid-cols-3">
        <NearLimitList title="Approaching student limits" rows={d?.nearLimits?.students} kind="student" />
        <NearLimitList title="Approaching staff limits" rows={d?.nearLimits?.staff} kind="staff" />
        <Card title="Renewals due (30 days)">
          {(d?.renewals?.dueIn30Days || []).length === 0 ? <EmptyState title="No renewals due" className="py-6" /> : (
            <ul className="divide-y divide-line">
              {d.renewals.dueIn30Days.slice(0, 8).map((row) => (
                <li key={row.schoolId} className="flex items-center justify-between gap-2 py-2 text-sm">
                  <Link to={`/app/schools/${row.schoolId}?tab=subscription`} className="truncate font-medium text-ink-strong hover:text-primary">{row.name}</Link>
                  <span className="shrink-0 text-xs text-ink-muted">{row.plan} · {formatDate(row.endDate)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card title="Recently added schools">
          {(d?.recentSchools || []).length === 0 ? <EmptyState title="No schools in this period" className="py-6" /> : (
            <ul className="space-y-2">
              {d.recentSchools.map((s) => (
                <li key={s.id}>
                  <button type="button" onClick={() => navigate(`/app/schools/${s.id}`)} className="flex w-full items-center justify-between gap-2 rounded-lg p-1 text-left hover:bg-surface-subtle">
                    <SchoolCell name={s.name} code={s.code} />
                    <StatusPill status={s.status} map={STATUS_MAP} label={statusLabel(s.status)} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Recently suspended">
          {(d?.recentlySuspended || []).length === 0 ? <EmptyState title="No suspensions" icon={UserSquare2} className="py-6" /> : (
            <ul className="divide-y divide-line">
              {d.recentlySuspended.map((s) => (
                <li key={`${s.schoolId}-${s.at}`} className="py-2 text-sm">
                  <Link to={`/app/schools/${s.schoolId}`} className="font-medium text-ink-strong hover:text-primary">{s.name}</Link>
                  <p className="text-xs text-ink-muted">{formatWhen(s.at)}{s.reason ? ` · ${s.reason}` : ''}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card title="Recent activity" actions={<Link to="/app/audit-logs" className="text-xs font-medium text-primary hover:underline">View all</Link>}>
          {(d?.recentActivity || []).length === 0 ? <EmptyState title="No recent activity" icon={Users} className="py-6" /> : (
            <ul className="divide-y divide-line">
              {d.recentActivity.slice(0, 8).map((a) => (
                <li key={a.id} className="py-2 text-sm">
                  <p className="text-ink-strong [overflow-wrap:anywhere]">{a.summary || a.action}</p>
                  <p className="text-xs text-ink-muted">{a.action} · {formatWhen(a.createdAt)}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}
