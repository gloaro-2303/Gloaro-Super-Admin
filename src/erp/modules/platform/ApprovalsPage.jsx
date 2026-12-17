import { useMutation, useQueryClient } from '@tanstack/react-query';
import { BadgeCheck } from 'lucide-react';
import { api, errorMessage } from '../../api';
import {
  Button, DataTable, FilterBar, FilterSelect, StatusPill, useFilters, useLinkedFilters, useNotify,
} from '../../components/ui';
import { ConsoleHeader, SchoolCell, countWhere, sumBy } from './ui';
import { formatDate, money, usePlatformQuery } from './lib';

const STATUS = [
  { value: 'pending', label: 'Pending' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
];

export function ApprovalsPage() {
  const notify = useNotify();
  const queryClient = useQueryClient();
  const { filters, setFilter, setFilters, reset, isDirty } = useFilters('platform.approvals', { status: 'pending' });
  // Dashboard links: ?status=pending.
  useLinkedFilters(['status'], (values) => setFilters(values));
  const params = Object.fromEntries(Object.entries(filters).filter(([, v]) => v));
  const query = usePlatformQuery('approvals', '/platform/subscription-requests', params);

  const decide = useMutation({
    mutationFn: ({ id, action }) => api.post(`/platform/subscription-requests/${id}/${action}`, {}),
    onSuccess: (res) => {
      notify.success(res.data?.message || 'Updated');
      queryClient.invalidateQueries({ queryKey: ['platform'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (error) => notify.error(errorMessage(error)),
  });

  const rows = query.data || [];
  const columns = [
    { key: 'code', header: 'Request', sortable: true },
    {
      key: 'schoolName',
      header: 'School',
      render: (row) => <SchoolCell name={row.schoolName} code={row.schoolCode} />,
    },
    { key: 'currentPlan', header: 'Current plan' },
    {
      key: 'requestedPlan',
      header: 'Requested plan & duration',
      render: (row) => `${row.requestedPlan} · ${row.durationMonths} months`,
    },
    { key: 'expiresAt', header: 'Expiry', render: (row) => formatDate(row.expiresAt) },
    { key: 'amount', header: 'Amount', render: (row) => money(row.amount) },
    { key: 'status', header: 'Status', render: (row) => <StatusPill status={row.status} /> },
  ];

  return (
    <div>
      <ConsoleHeader
        theme="amber"
        icon={BadgeCheck}
        title="Subscription Approvals"
        subtitle="Review plan change and renewal requests"
        crumbs={[{ label: 'Home', to: '/app' }, { label: 'Approvals' }]}
        loading={query.isLoading}
        stats={[
          { label: 'Requests shown', value: rows.length },
          { label: 'Awaiting decision', value: countWhere(rows, (r) => r.status === 'pending') },
          { label: 'Value shown', value: money(sumBy(rows, (r) => r.amount)) },
        ]}
      />
      <FilterBar onReset={reset} resetDisabled={!isDirty}>
        <FilterSelect label="Status" value={filters.status} onChange={(v) => setFilter('status', v)} options={STATUS} />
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
        exportFilename="approvals.csv"
        label="requests"
        emptyTitle="No pending requests"
        rowActions={(row) => row.status === 'pending'
          ? [
              { label: 'Approve', onClick: () => decide.mutate({ id: row.id, action: 'approve' }) },
              { label: 'Reject', onClick: () => decide.mutate({ id: row.id, action: 'reject' }) },
            ]
          : []}
      />
      {decide.isPending && <p className="mt-2 text-sm text-ink-muted"><Button variant="ghost" loading>Updating…</Button></p>}
    </div>
  );
}
