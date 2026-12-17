import { WalletCards } from 'lucide-react';
import { DataTable, FilterBar, FilterSelect, StatusPill, useFilters, useLinkedFilters } from '../../components/ui';
import { ConsoleHeader, SchoolCell, countWhere, sumBy } from './ui';
import { formatDate, money, usePlatformQuery } from './lib';
import { GroupFilterBar, useGlobalGroupFilter } from './data-hub/GroupFilterBar'; // FINAL4 global group filter

const STATUS = [
  { value: 'active', label: 'Active' },
  { value: 'pending', label: 'Pending' },
  { value: 'expired', label: 'Expired' },
];

export function SubscriptionsPage() {
  const { filters, setFilter, setFilters, reset, isDirty } = useFilters('platform.subscriptions', { status: '' });
  // Dashboard links: ?status=active|expired|trial|... (subscription health donut).
  useLinkedFilters(['status'], (values) => setFilters({ status: '', ...values }));
  // A linked status outside the usual three (e.g. trial) still shows in the control.
  const statusOptions = filters.status && !STATUS.some((o) => o.value === filters.status)
    ? [...STATUS, { value: filters.status, label: filters.status.charAt(0).toUpperCase() + filters.status.slice(1) }]
    : STATUS;
  const { params: groupScope } = useGlobalGroupFilter(); // FINAL4
  const params = { ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v)), ...groupScope };
  const query = usePlatformQuery('subscriptions', '/platform/subscriptions', params);

  const rows = query.data || [];
  const columns = [
    {
      key: 'schoolName',
      header: 'School',
      sortable: true,
      render: (row) => <SchoolCell name={row.schoolName} code={row.schoolCode} />,
    },
    { key: 'plan', header: 'Plan', sortable: true },
    { key: 'status', header: 'Status', render: (row) => <StatusPill status={row.status} /> },
    { key: 'startDate', header: 'Start', render: (row) => formatDate(row.startDate) },
    { key: 'endDate', header: 'Expiry', render: (row) => formatDate(row.endDate) },
    { key: 'amount', header: 'Amount', render: (row) => money(row.amount) },
    {
      key: 'renewalCode',
      header: 'Renewal lifecycle',
      render: (row) => row.renewalCode || '—',
    },
  ];

  return (
    <div>
      <ConsoleHeader
        theme="teal"
        icon={WalletCards}
        title="All Subscriptions"
        subtitle="School subscription table and renewal lifecycle"
        crumbs={[{ label: 'Home', to: '/app' }, { label: 'Subscriptions' }]}
        loading={query.isLoading}
        stats={[
          { label: 'Subscriptions', value: rows.length },
          { label: 'Active', value: countWhere(rows, (r) => r.status === 'active') },
          { label: 'Pending', value: countWhere(rows, (r) => r.status === 'pending') },
          { label: 'Expired', value: countWhere(rows, (r) => r.status === 'expired') },
          { label: 'Active value', value: money(sumBy(rows.filter((r) => r.status === 'active'), (r) => r.amount)) },
        ]}
      />
      <GroupFilterBar /> {/* FINAL4 */}
      <FilterBar onReset={reset} resetDisabled={!isDirty}>
        <FilterSelect label="Status" value={filters.status} onChange={(v) => setFilter('status', v)} options={statusOptions} />
      </FilterBar>
      <DataTable
        mode="client"
        columns={columns}
        rows={rows}
        loading={query.isLoading}
        error={query.error}
        onRetry={() => query.refetch()}
        searchable
        exportable
        exportFilename="subscriptions.csv"
        label="subscriptions"
        emptyTitle="No subscriptions"
      />
    </div>
  );
}
