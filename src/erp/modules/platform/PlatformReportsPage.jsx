import { useMemo, useState } from 'react';
import { BarChart3, Printer, Play } from 'lucide-react';
import {
  Card, DataTable, FilterBar, FilterInput, FilterSelect, useFilters,
} from '../../components/ui';
import { ConsoleHeader, consoleBtn } from './ui';
import { REPORT_TYPES, formatWhen, money, usePlatformQuery } from './lib';
import { SchoolPicker } from './SchoolPicker'; // F1

export function PlatformReportsPage() {
  const { filters, setFilter, reset, isDirty } = useFilters('platform.reports', {
    type: 'school', plan: '', status: '', from: '', to: '',
  });
  const [runType, setRunType] = useState('school');
  const params = useMemo(() => ({
    plan: filters.plan || undefined,
    status: filters.status || undefined,
    from: filters.from || undefined,
    to: filters.to || undefined,
  }), [filters.plan, filters.status, filters.from, filters.to]);

  const report = usePlatformQuery(['report', runType], `/platform/reports/${runType}`, params, Boolean(runType));
  const plans = usePlatformQuery('plans', '/platform/plans');

  const rows = report.data?.rows || [];
  const columns = (report.data?.columns || Object.keys(rows[0] || { note: 1 })).map((key) => ({
    key,
    header: key.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()),
    render: (row) => {
      const value = row[key];
      if (key.toLowerCase().includes('amount') || key === 'total' || key === 'gstAmount') return money(value);
      if (typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) return formatWhen(value);
      if (value && typeof value === 'object') return JSON.stringify(value);
      return value ?? '—';
    },
  }));

  return (
    <div>
      <ConsoleHeader
        theme="indigo"
        icon={BarChart3}
        title="Platform Reports"
        subtitle="School, subscription, revenue, activity and more"
        crumbs={[{ label: 'Home', to: '/app' }, { label: 'Reports' }]}
        loading={report.isLoading}
        stats={[
          { label: 'Report', value: REPORT_TYPES.find((t) => t.value === runType)?.label || runType },
          { label: 'Rows', value: rows.length },
        ]}
        actions={(
          <>
            <button type="button" className={consoleBtn.ghost} onClick={() => window.print()}><Printer size={16} /> Print preview</button>
            <button type="button" className={consoleBtn.solid} onClick={() => setRunType(filters.type || 'school')}><Play size={16} /> Run report</button>
          </>
        )}
      />

      <Card title="Report type" padded className="mb-4">
        <div className="flex flex-wrap gap-2">
          {REPORT_TYPES.map((item) => (
            <button
              key={item.value}
              type="button"
              onClick={() => { setFilter('type', item.value); setRunType(item.value); }}
              className={`rounded-full px-4 py-1.5 text-sm font-medium transition ${runType === item.value ? 'bg-primary text-white shadow-sm' : 'bg-surface-sunken text-ink hover:bg-primary-50 hover:text-primary'}`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </Card>

      <FilterBar onReset={reset} resetDisabled={!isDirty}>
        <label className="min-w-[220px] space-y-1 text-xs text-ink-muted">School
          <SchoolPicker value={filters.schoolId || ''} onChange={(v) => setFilter('schoolId', v)} />
        </label>
        <FilterSelect
          label="Plan"
          value={filters.plan}
          onChange={(v) => setFilter('plan', v)}
          options={(plans.data || []).map((p) => ({ value: p.name, label: p.name }))}
        />
        <FilterInput label="Status" value={filters.status} onChange={(v) => setFilter('status', v)} placeholder="active / pending…" />
        <FilterInput label="From" type="date" value={filters.from} onChange={(v) => setFilter('from', v)} />
        <FilterInput label="To" type="date" value={filters.to} onChange={(v) => setFilter('to', v)} />
      </FilterBar>

      <Card title={report.data?.title || 'Report'} subtitle="Export as CSV (Excel) from the table toolbar; use Print for PDF/print preview" padded>
        <DataTable
          mode="client"
          columns={columns}
          rows={rows}
          loading={report.isLoading || report.isFetching}
          error={report.error}
          onRetry={() => report.refetch()}
          searchable
          exportable
          exportFilename={`platform-${runType}-report.csv`}
          label="rows"
          emptyTitle="No rows for this report"
        />
      </Card>
    </div>
  );
}
