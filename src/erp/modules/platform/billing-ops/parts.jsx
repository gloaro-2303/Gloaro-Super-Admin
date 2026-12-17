import { EmptyState, ErrorState, Spinner, cx } from '../../../components/ui';

/*
 * Small presentational pieces for the C2 pages. Data always comes from the API through
 * react-query; nothing here holds or invents numbers.
 */

/** Plain responsive table: columns = [{ key, label, render?, align? }]. */
export function SimpleTable({ columns, rows, query, empty = 'Nothing to show yet', rowKey = (r) => r.id, onRowClick }) {
  if (query?.isLoading) return <Spinner />;
  if (query?.isError) return <ErrorState error={query.error} onRetry={query.refetch} />;
  if (!rows?.length) return <EmptyState title={empty} />;
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-sm">
        <thead>
          <tr className="border-b border-line text-left text-xs uppercase tracking-wide text-ink-muted">
            {columns.map((c) => <th key={c.key} className={cx('px-3 py-2 font-semibold', c.align === 'right' && 'text-right')}>{c.label}</th>)}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => (
            <tr
              key={rowKey(row) ?? i}
              className={cx('border-b border-line last:border-0', onRowClick && 'cursor-pointer hover:bg-surface-sunken')}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
            >
              {columns.map((c) => (
                <td key={c.key} className={cx('px-3 py-2 align-top', c.align === 'right' && 'text-right tabular-nums')}>
                  {c.render ? c.render(row) : (row[c.key] ?? '—')}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** Compact metric card used on dashboards. */
export function Metric({ label, value, hint, tone }) {
  return (
    <div className="rounded-card border border-line bg-white p-4 shadow-card">
      <p className="text-xs font-medium uppercase tracking-wide text-ink-muted">{label}</p>
      <p className={cx('mt-1 text-xl font-bold tabular-nums', tone === 'bad' ? 'text-danger' : tone === 'good' ? 'text-success-700' : 'text-ink-strong')}>{value}</p>
      {hint && <p className="mt-0.5 text-xs text-ink-muted">{hint}</p>}
    </div>
  );
}

/** Range picker shared by P&L, profitability and analytics. */
export const RANGES = [
  { value: 'month', label: 'This month' },
  { value: 'quarter', label: 'This quarter' },
  { value: 'year', label: 'This year' },
  { value: 'last_12', label: 'Last 12 months' },
  { value: 'custom', label: 'Custom' },
];

export function RangePicker({ value, onChange, inputCls }) {
  return (
    <div className="flex flex-wrap items-end gap-2">
      <label className="text-sm">
        <span className="mb-1 block text-xs text-ink-muted">Period</span>
        <select aria-label="Period" className={inputCls} value={value.range} onChange={(e) => onChange({ ...value, range: e.target.value })}>
          {RANGES.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
        </select>
      </label>
      {value.range === 'custom' && (
        <>
          <label className="text-sm"><span className="mb-1 block text-xs text-ink-muted">From</span><input type="date" className={inputCls} value={value.from || ''} onChange={(e) => onChange({ ...value, from: e.target.value })} /></label>
          <label className="text-sm"><span className="mb-1 block text-xs text-ink-muted">To</span><input type="date" className={inputCls} value={value.to || ''} onChange={(e) => onChange({ ...value, to: e.target.value })} /></label>
        </>
      )}
    </div>
  );
}

export const rangeQueryParams = (r) => (r.range === 'custom' ? (r.from && r.to ? { range: 'custom', from: r.from, to: r.to } : null) : { range: r.range });
