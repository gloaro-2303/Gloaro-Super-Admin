import { useState } from 'react';
import { TrendingUp } from 'lucide-react';
import {
  Bar, BarChart, CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { Card, ErrorState, Spinner } from '../../../components/ui';
import { ConsoleHeader } from '../ui';
import { money, usePlatformQuery } from '../lib';
import { inputCls } from '../components';
import { pct } from './lib';
import { Metric, SimpleTable } from './parts';
import { GroupFilterBar, useGlobalGroupFilter } from '../data-hub/GroupFilterBar'; // FINAL4 global group filter

/*
 * C2 SaaS revenue analytics: MRR/ARR trend, MRR movements, ARPU / churn / LTV, collections
 * aging, revenue by plan / state, top schools and a 3-month forecast (GET /platform/billing/analytics).
 */

const AXIS = { fontSize: 12, fill: 'currentColor' };
const short = (v) => (Math.abs(v) >= 100000 ? `${(v / 100000).toFixed(1)}L` : Math.abs(v) >= 1000 ? `${(v / 1000).toFixed(0)}k` : String(v));

export function RevenueAnalyticsPage() {
  const [months, setMonths] = useState(12);
  const { params: groupScope } = useGlobalGroupFilter(); // FINAL4
  const query = usePlatformQuery('c2-analytics', '/platform/billing/analytics', { months, ...groupScope });
  const d = query.data;
  return (
    <div>
      <ConsoleHeader
        theme="violet"
        icon={TrendingUp}
        title="Revenue analytics"
        subtitle="Recurring revenue, growth, churn, collections and forecast from issued invoices and payments"
        crumbs={[{ label: 'Home', to: '/app' }, { label: 'Revenue analytics' }]}
        loading={query.isLoading}
        stats={d ? [
          { label: 'MRR', value: money(d.current.mrr) },
          { label: 'ARR', value: money(d.current.arr) },
          { label: 'Paying schools', value: d.current.payingSchools },
          { label: 'ARPU / month', value: money(d.current.arpu) },
          { label: 'Avg churn / month', value: pct(d.current.churnRate) },
        ] : []}
        actions={(
          <select aria-label="Months of history" className={`${inputCls} w-40 text-ink-strong`} value={months} onChange={(e) => setMonths(Number(e.target.value))}>
            {[6, 12, 24, 36].map((m) => <option key={m} value={m}>Last {m} months</option>)}
          </select>
        )}
      />
      <GroupFilterBar /> {/* FINAL4 */}
      {query.isLoading && <Spinner />}
      {query.isError && <ErrorState error={query.error} onRetry={query.refetch} />}
      {d && (
        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Metric label="Customer lifetime value" value={d.current.ltv != null ? money(d.current.ltv) : '—'} hint="ARPU ÷ average monthly churn" />
            <Metric label="Collected (ex-GST)" value={money(d.collected.exGst)} hint={`Refunds ${money(d.collected.refundsExGst)}`} />
            <Metric label="Net collected" value={money(d.collected.net)} />
            <Metric label="Outstanding" value={money(d.aging.total)} hint={`${d.aging.invoices} open invoice(s)`} tone={d.aging.d90_plus > 0 ? 'bad' : undefined} />
          </div>
          <div className="grid gap-4 xl:grid-cols-2">
            <Card title="MRR trend">
              <div className="h-64 text-ink-muted">
                <ResponsiveContainer>
                  <LineChart data={d.trend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis dataKey="month" tick={AXIS} />
                    <YAxis tickFormatter={short} tick={AXIS} />
                    <Tooltip formatter={(v) => money(v)} />
                    <Line type="monotone" dataKey="mrr" name="MRR" stroke="#4f46e5" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>
            <Card title="MRR movements">
              <div className="h-64 text-ink-muted">
                <ResponsiveContainer>
                  <BarChart data={d.trend.map((t) => ({ ...t, contractionNeg: -t.contractionMrr, churnNeg: -t.churnedMrr }))} stackOffset="sign">
                    <CartesianGrid strokeDasharray="3 3" stroke="#e5e7eb" />
                    <XAxis dataKey="month" tick={AXIS} />
                    <YAxis tickFormatter={short} tick={AXIS} />
                    <Tooltip formatter={(v) => money(Math.abs(v))} />
                    <Legend />
                    <Bar dataKey="newMrr" name="New" stackId="m" fill="#16a34a" />
                    <Bar dataKey="expansionMrr" name="Expansion" stackId="m" fill="#0ea5e9" />
                    <Bar dataKey="contractionNeg" name="Contraction" stackId="m" fill="#f59e0b" />
                    <Bar dataKey="churnNeg" name="Churned" stackId="m" fill="#dc2626" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>
          <div className="grid gap-4 xl:grid-cols-3">
            <Card title="Collections aging">
              <SimpleTable
                rowKey={(r) => r.bucket}
                rows={[
                  { bucket: 'Not yet due', amount: d.aging.current },
                  { bucket: '0–30 days', amount: d.aging.d0_30 },
                  { bucket: '31–60 days', amount: d.aging.d31_60 },
                  { bucket: '61–90 days', amount: d.aging.d61_90 },
                  { bucket: '90+ days', amount: d.aging.d90_plus },
                ]}
                columns={[{ key: 'bucket', label: 'Overdue' }, { key: 'amount', label: 'Balance', align: 'right', render: (r) => money(r.amount) }]}
              />
            </Card>
            <Card title="Collected by plan">
              <SimpleTable rowKey={(r) => r.name || r.key} rows={d.byPlan} empty="No collections in this period" columns={[{ key: 'name', label: 'Plan', render: (r) => r.name || r.key }, { key: 'revenue', label: 'Revenue', align: 'right', render: (r) => money(r.revenue) }]} />
            </Card>
            <Card title="Collected by state">
              <SimpleTable rowKey={(r) => r.name || r.key} rows={d.byState} empty="No collections in this period" columns={[{ key: 'name', label: 'State', render: (r) => r.name || r.key || 'Unknown' }, { key: 'revenue', label: 'Revenue', align: 'right', render: (r) => money(r.revenue) }]} />
            </Card>
          </div>
          <div className="grid gap-4 xl:grid-cols-2">
            <Card title="Top schools">
              <SimpleTable rowKey={(r) => r.schoolId || r.name} rows={d.topSchools} empty="No collections in this period" columns={[{ key: 'name', label: 'School' }, { key: 'revenue', label: 'Revenue', align: 'right', render: (r) => money(r.revenue) }]} />
            </Card>
            <Card title="3-month forecast">
              <SimpleTable
                rowKey={(r) => r.month}
                rows={d.forecast}
                columns={[
                  { key: 'month', label: 'Month' },
                  { key: 'recurringRevenue', label: 'Recurring', align: 'right', render: (r) => money(r.recurringRevenue) },
                  { key: 'atRiskRevenue', label: 'At risk (ending, no auto-renew)', align: 'right', render: (r) => money(r.atRiskRevenue) },
                  { key: 'expectedCollections', label: 'Expected collections', align: 'right', render: (r) => money(r.expectedCollections) },
                ]}
              />
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
