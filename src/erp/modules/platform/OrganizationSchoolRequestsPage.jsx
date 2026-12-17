import { useState } from 'react';
import { ClipboardList } from 'lucide-react';
import { api } from '../../api';
import {
  Button, Card, DataTable, ErrorState, Modal, StatusPill, inputClasses,
} from '../../components/ui';
import { ConsoleHeader } from './ui';
import { formatWhen, usePlatformAccess, usePlatformQuery } from './lib';
import { usePlatformMutation } from './components';
import { PlatformOnly } from '../school-organization/guards';

export function OrganizationSchoolRequestsPage() {
  return (
    <PlatformOnly>
      <QueueBody />
    </PlatformOnly>
  );
}

function QueueBody() {
  const { can } = usePlatformAccess();
  const manage = can('schools.manage');
  const [status, setStatus] = useState('pending');
  const params = status ? { status } : {};
  const query = usePlatformQuery(['organization-school-requests', params], '/platform/organization-school-requests', params);
  const rows = Array.isArray(query.data) ? query.data : [];
  const [review, setReview] = useState(null);
  const [note, setNote] = useState('');
  const decide = usePlatformMutation(
    ({ id, action, reviewNote }) => api.post(`/platform/organization-school-requests/${id}/${action}`, reviewNote ? { reviewNote } : {}),
    {
      success: (_data, vars) => (vars.action === 'approve' ? 'School creation request approved' : 'School creation request rejected'),
      onSuccess: () => { setReview(null); setNote(''); },
    },
  );

  return (
    <section className="min-w-0 space-y-4">
      <ConsoleHeader
        icon={ClipboardList}
        title="School creation requests"
        subtitle="Approve a pending request to create the school in the requesting organization. Rejecting does not create a school."
        crumbs={[{ label: 'School creation requests' }]}
      />
      <Card
        actions={(
          <select className={inputClasses(false)} value={status} onChange={(event) => setStatus(event.target.value)} aria-label="Filter by status">
            <option value="">All statuses</option>
            <option value="pending">Pending</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
          </select>
        )}
      >
        {query.isError && <ErrorState error={query.error} title="Could not load school creation requests" onRetry={() => query.refetch()} />}
        {!query.isError && (
          <DataTable
            mode="client"
            loading={query.isLoading}
            rows={rows}
            emptyTitle="No school creation requests"
            emptyDescription="Requests raised by School Super Admins appear here."
            columns={[
              { key: 'organization', header: 'Organization', render: (row) => row.organization?.name || row.organizationId },
              { key: 'name', header: 'School', render: (row) => row.payload?.name || '—' },
              { key: 'code', header: 'Code', render: (row) => row.payload?.code || '—' },
              { key: 'status', header: 'Status', render: (row) => <StatusPill status={row.status} /> },
              { key: 'createdAt', header: 'Submitted', render: (row) => formatWhen(row.createdAt) },
              { key: 'reviewNote', header: 'Review note', render: (row) => row.reviewNote || '—' },
              {
                key: 'actions',
                header: 'Review',
                render: (row) => (manage && row.status === 'pending' ? (
                  <div className="flex gap-2">
                    <Button size="sm" onClick={() => { setReview({ id: row.id, action: 'approve', name: row.payload?.name }); setNote(''); }}>Approve</Button>
                    <Button size="sm" variant="danger" onClick={() => { setReview({ id: row.id, action: 'reject', name: row.payload?.name }); setNote(''); }}>Reject</Button>
                  </div>
                ) : '—'),
              },
            ]}
          />
        )}
      </Card>
      <Modal
        open={Boolean(review)}
        title={review?.action === 'approve' ? 'Approve school request' : 'Reject school request'}
        onClose={() => setReview(null)}
        footer={(
          <>
            <Button variant="secondary" onClick={() => setReview(null)}>Cancel</Button>
            <Button
              variant={review?.action === 'reject' ? 'danger' : 'primary'}
              loading={decide.isPending}
              onClick={() => decide.mutate({ id: review.id, action: review.action, reviewNote: note.trim() })}
            >
              {review?.action === 'approve' ? 'Approve and create school' : 'Reject request'}
            </Button>
          </>
        )}
      >
        <p className="mb-3 text-sm text-ink-body">
          {review?.action === 'approve'
            ? `Approving creates ${review?.name || 'the requested school'} in the requesting organization.`
            : `Rejecting ${review?.name || 'this request'} does not create a school.`}
        </p>
        <label className="block text-sm">
          <span className="mb-1 block font-medium">Review note (optional)</span>
          <textarea className={inputClasses(false)} rows={3} maxLength={1000} value={note} onChange={(event) => setNote(event.target.value)} />
        </label>
      </Modal>
    </section>
  );
}
