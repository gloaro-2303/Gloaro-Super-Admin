import { useState } from 'react';
import { RouteBoundary } from '../../../components/RouteBoundary';
import { useParams, useSearchParams } from 'react-router-dom';
import {
  Ban, Building2, CalendarX, LogOut, PlayCircle, ShieldOff,
} from 'lucide-react';
import { ErrorState, PageSkeleton, StatusPill, Tabs } from '../../../components/ui';
import { ConsoleHeader, consoleBtn } from '../ui';
import {
  STATUS_MAP, TENANT_STATUSES, formatDate, statusLabel, usePlatformAccess, usePlatformQuery,
} from '../lib';
import {
  Field, PrivilegedActionDialog, inputCls, privileged, usePlatformMutation,
} from '../components';
import { OverviewTab } from './OverviewTab';
import { SubscriptionTab } from './SubscriptionTab';
import { ModulesTab } from './ModulesTab';
import { LimitsTab } from './LimitsTab';
import { CommunicationTab } from './CommunicationTab';
import { MonitoringTab } from './MonitoringTab';
import { BillingTab } from './BillingTab';
import { AdminTab } from './AdminTab';
import { ActivityTab } from './ActivityTab';
import { SettingsTab } from './SettingsTab';
// ---- C1 BEGIN ----
import { SchoolSupportTab } from '../support/SchoolSupportTab';
// ---- C1 END ----
// ---- C3 BEGIN ----
import { SchoolOpsTab } from '../ops/SchoolOpsTab';
// ---- C3 END ----

/*
 * School detail (§14): ten tabs over GET /platform/schools/:id. Status actions (suspend, block,
 * reactivate, force logout) are always visible in the header. ?tab= keeps deep links working.
 */

export const SCHOOL_TABS = [
  { key: 'overview', label: 'Overview' },
  { key: 'subscription', label: 'Subscription' },
  { key: 'modules', label: 'Modules' },
  { key: 'limits', label: 'Students & Staff Limits' },
  { key: 'communication', label: 'Communication' },
  { key: 'monitoring', label: 'Monitoring' },
  { key: 'billing', label: 'Billing' },
  { key: 'admin', label: 'Admin Account' },
  { key: 'activity', label: 'Activity Logs' },
  { key: 'settings', label: 'Settings' },
  { key: 'support', label: 'Support & Onboarding' }, // C1
  { key: 'operations', label: 'Operations' }, // C3
];

const DENIED = ['suspended', 'blocked', 'expired'];
const REACTIVATE_TO = TENANT_STATUSES.filter((s) => ['active', 'trial', 'grace', 'payment_pending'].includes(s.value));

const ACTIONS = {
  suspend: {
    title: 'Suspend school', confirm: 'Suspend now', tone: 'danger', typed: true,
    message: 'All web and mobile sessions of this school end immediately, background sync stops and new sign-ins are refused until you reactivate it.',
  },
  block: {
    title: 'Block school', confirm: 'Block school', tone: 'danger', typed: true,
    message: 'Blocking denies all tenant access (stronger than suspension, used for abuse or contract termination). Sessions end immediately.',
  },
  reactivate: {
    title: 'Reactivate school', confirm: 'Reactivate', tone: 'primary', typed: false,
    message: 'Users can sign in again. Sessions from before the suspension stay invalid, so everyone signs in fresh.',
  },
  expire: {
    title: 'Mark subscription expired', confirm: 'Mark expired', tone: 'danger', typed: true,
    message: 'Applies the expired-status policy (by default access is denied and sessions end). Use Reactivate or extend the subscription to restore access.',
  },
  'force-logout': {
    title: 'Sign out every user', confirm: 'Sign everyone out', tone: 'danger', typed: false,
    message: 'Ends every web and mobile session of this school without changing its status. Users can sign in again straight away.',
  },
};

export function SchoolDetailPage() {
  const { id } = useParams();
  const [search, setSearch] = useSearchParams();
  const tab = SCHOOL_TABS.some((t) => t.key === search.get('tab')) ? search.get('tab') : 'overview';
  const query = usePlatformQuery(['school', id], `/platform/schools/${id}`);
  const [action, setAction] = useState(null);
  const { can } = usePlatformAccess();
  const [reactivateTo, setReactivateTo] = useState('active');

  const run = usePlatformMutation(
    ({ kind, reason, mfaCode }) => privileged(`/platform/schools/${id}/${kind}`, kind === 'reactivate' ? { status: reactivateTo } : {})({ reason, mfaCode }),
    {
      success: (_d, v) => ({
        suspend: 'School suspended. All sessions were signed out.',
        block: 'School blocked. All sessions were signed out.',
        reactivate: 'School reactivated',
        expire: 'School marked expired',
        'force-logout': 'All users were signed out',
      }[v.kind]),
      onError: () => true, // the dialog shows the error (and MFA prompts)
    },
  );

  if (query.isLoading) return <PageSkeleton />;
  if (query.error) return <ErrorState error={query.error} onRetry={() => query.refetch()} />;
  const school = query.data || {};
  const denied = DENIED.includes(school.status);
  const spec = action ? ACTIONS[action] : null;

  return (
    <div>
      <ConsoleHeader
        theme={denied ? 'rose' : 'indigo'}
        icon={Building2}
        title={school.name}
        subtitle={[school.code, school.board, [school.city, school.state].filter(Boolean).join(', ')].filter(Boolean).join(' · ')}
        crumbs={[{ label: 'All Schools', to: '/app/schools' }, { label: school.name }]}
        stats={[
          { label: 'Status', value: statusLabel(school.status) },
          { label: 'Plan', value: school.subscription?.plan?.name || 'No plan' },
          { label: 'Expires', value: formatDate(school.subscription?.endDate) },
          { label: 'Students', value: `${school.usage?.student?.used ?? 0} / ${school.usage?.student?.limit ?? '∞'}` },
          { label: 'Staff', value: `${school.usage?.staff?.used ?? 0} / ${school.usage?.staff?.limit ?? '∞'}` },
        ]}
        actions={can('schools.suspend') && (
          <>
            {denied ? (
              <button type="button" className={consoleBtn.solid} onClick={() => setAction('reactivate')}><PlayCircle size={16} /> Reactivate</button>
            ) : (
              <button type="button" className="inline-flex items-center gap-2 rounded-btn bg-danger px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-danger-700" onClick={() => setAction('suspend')}>
                <Ban size={16} /> Suspend school
              </button>
            )}
            {school.status !== 'blocked' && <button type="button" className={consoleBtn.ghost} onClick={() => setAction('block')}><ShieldOff size={16} /> Block</button>}
            {!denied && <button type="button" className={consoleBtn.ghost} onClick={() => setAction('expire')}><CalendarX size={16} /> Expire</button>}
            <button type="button" className={consoleBtn.ghost} onClick={() => setAction('force-logout')}><LogOut size={16} /> Force logout</button>
          </>
        )}
      />

      {school.statusReason && denied && (
        <p className="mb-4 rounded-xl border border-danger/30 bg-danger-50 p-3 text-sm text-danger-700">
          <StatusPill status={school.status} map={STATUS_MAP} label={statusLabel(school.status)} /> <span className="ml-2">{school.statusReason}</span>
        </p>
      )}

      <Tabs tabs={SCHOOL_TABS} value={tab} onChange={(key) => setSearch({ tab: key }, { replace: true })} className="mb-4">
        {(active) => (
          <RouteBoundary resetKey={active}>{/* D4: a crashing tab must not take down the header or the other tabs */}
            {active === 'overview' && <OverviewTab school={school} />}
            {active === 'subscription' && <SubscriptionTab school={school} />}
            {active === 'modules' && <ModulesTab schoolId={id} />}
            {active === 'limits' && <LimitsTab schoolId={id} />}
            {active === 'communication' && <CommunicationTab schoolId={id} />}
            {active === 'monitoring' && <MonitoringTab schoolId={id} />}
            {active === 'billing' && <BillingTab school={school} />}
            {active === 'admin' && <AdminTab school={school} />}
            {active === 'activity' && <ActivityTab schoolId={id} />}
            {active === 'settings' && <SettingsTab school={school} />}
            {active === 'support' && <SchoolSupportTab school={school} />}{/* C1 */}
            {active === 'operations' && <SchoolOpsTab school={school} />}{/* C3 */}
          </RouteBoundary>
        )}
      </Tabs>

      <PrivilegedActionDialog
        open={Boolean(spec)}
        title={spec ? `${spec.title}: ${school.name}` : ''}
        message={spec?.message}
        confirmLabel={spec?.confirm}
        tone={spec?.tone}
        typeToConfirm={spec?.typed ? school.code : undefined}
        onClose={() => setAction(null)}
        onConfirm={({ reason, mfaCode }) => run.mutateAsync({ kind: action, reason, mfaCode })}
      >
        {action === 'reactivate' && (
          <Field label="Reactivate as">
            <select className={inputCls} value={reactivateTo} onChange={(e) => setReactivateTo(e.target.value)}>
              {REACTIVATE_TO.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </Field>
        )}
      </PrivilegedActionDialog>
    </div>
  );
}
