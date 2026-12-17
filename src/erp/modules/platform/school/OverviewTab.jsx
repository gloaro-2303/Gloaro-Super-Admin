import { Link } from 'react-router-dom';
import { Badge, Card, EmptyState, StatusPill } from '../../../components/ui';
import {
  STATUS_MAP, formatDate, formatWhen, statusLabel, usePlatformQuery,
} from '../lib';
import { InfoGrid, UtilizationBar } from '../components';

export const planOf = (school) => school?.subscription?.plan || school?.plan || null;

export function OverviewTab({ school }) {
  const modules = usePlatformQuery(['school-modules', school.id], `/platform/schools/${school.id}/modules`);
  const plan = planOf(school);
  const sub = school.subscription;
  const enabled = (modules.data?.modules || []).filter((m) => m.enabled);
  const disabled = (modules.data?.modules || []).filter((m) => !m.enabled);

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <Card title="School information" className="lg:col-span-2">
        <InfoGrid items={[
          ['School name', school.name],
          ['School code', school.code],
          ['Registration no.', school.registrationNo],
          ['Board', school.board],
          ['Type', school.type],
          ['Academic year', school.academicYearLabel],
          ['Email', school.email],
          ['Mobile', school.phone],
          ['Website', school.website ? <a href={school.website} target="_blank" rel="noreferrer" className="text-primary hover:underline">{school.website}</a> : null],
          ['Address', [school.address, school.city, school.state, school.country].filter(Boolean).join(', ')],
          ['Contact person', [school.contactPerson, school.contactPhone, school.contactEmail].filter(Boolean).join(' · ')],
          ['Created', formatDate(school.createdAt)],
        ]}
        />
      </Card>
      <Card title="Subscription">
        {sub ? (
          <div className="space-y-2 text-sm">
            <p className="flex items-center gap-2"><Badge tone="blue">{plan?.name || 'Plan'}</Badge> v{sub.entitlement?.planVersion ?? sub.version ?? '—'}</p>
            <p><StatusPill status={sub.status} map={STATUS_MAP} label={statusLabel(sub.status)} /></p>
            <p className="text-ink-muted">{formatDate(sub.startDate)} → {formatDate(sub.endDate)} · {String(sub.billingCycle || '').replace('_', '-')}</p>
            <Link to="?tab=subscription" className="text-xs font-medium text-primary hover:underline">Manage subscription</Link>
          </div>
        ) : <EmptyState title="No plan assigned" description="This school is unrestricted until a plan is assigned." className="py-4" />}
      </Card>
      <Card title="Capacity">
        <div className="space-y-4">
          <UtilizationBar label="Students" used={school.usage?.student?.used} limit={school.usage?.student?.limit} level={school.usage?.student?.level} />
          <UtilizationBar label="Staff" used={school.usage?.staff?.used} limit={school.usage?.staff?.limit} level={school.usage?.staff?.level} />
        </div>
      </Card>
      <Card title={`Modules (${enabled.length} enabled)`} className="lg:col-span-2">
        {modules.isLoading ? <p className="text-sm text-ink-muted">Loading modules…</p> : (
          <div className="space-y-2">
            <div className="flex flex-wrap gap-1.5">{enabled.map((m) => <Badge key={m.key} tone={m.override ? 'purple' : 'green'}>{m.name}</Badge>)}</div>
            {disabled.length > 0 && <div className="flex flex-wrap gap-1.5">{disabled.map((m) => <Badge key={m.key} tone="gray">{m.name}</Badge>)}</div>}
          </div>
        )}
      </Card>
      <Card title="Status history" className="lg:col-span-3">
        {(school.statusHistory || []).length === 0 ? <EmptyState title="No status changes yet" className="py-4" /> : (
          <ul className="divide-y divide-line">
            {school.statusHistory.map((h) => (
              <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span>
                  <StatusPill status={h.fromStatus} map={STATUS_MAP} label={statusLabel(h.fromStatus)} /> → <StatusPill status={h.toStatus} map={STATUS_MAP} label={statusLabel(h.toStatus)} />
                  {h.reason && <span className="ml-2 text-ink-muted">{h.reason}</span>}
                </span>
                <span className="text-xs text-ink-muted">{formatWhen(h.createdAt)}</span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
