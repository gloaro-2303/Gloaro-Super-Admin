import { useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { api } from '../../../api';
import {
  Badge, Button, Card, ErrorState, Spinner,
} from '../../../components/ui';
import { usePlatformAccess, usePlatformQuery } from '../lib';
import {
  ModuleMatrix, PrivilegedActionDialog, moduleState, usePlatformMutation,
} from '../components';

/** School module permission matrix (§5): plan defaults vs. school overrides, per-channel switches. */
export function ModulesTab({ schoolId }) {
  const { can } = usePlatformAccess();
  const query = usePlatformQuery(['school-modules', schoolId], `/platform/schools/${schoolId}/modules`);
  const [resetOpen, setResetOpen] = useState(false);

  const patch = usePlatformMutation(
    (changes) => api.patch(`/platform/schools/${schoolId}/modules`, { changes }),
    { success: 'Module access updated' },
  );
  const reset = usePlatformMutation(
    ({ reason }) => api.post(`/platform/schools/${schoolId}/modules/reset`, { reason }),
    { success: 'Reset to plan defaults', onError: () => true },
  );

  if (query.isLoading) return <Spinner />;
  if (query.error) return <ErrorState error={query.error} onRetry={() => query.refetch()} />;
  const data = query.data || {};
  const modules = data.modules || [];
  const customised = modules.filter((m) => moduleState(m).customised).length;

  return (
    <Card
      title="Module access"
      subtitle={data.plan ? `Plan: ${data.plan.name}${data.plan.version ? ` v${data.plan.version}` : ''}. Rows highlighted in violet are customised for this school.` : 'No plan assigned: modules are unrestricted unless switched off here.'}
      actions={(
        <div className="flex items-center gap-2">
          {customised > 0 && <Badge tone="purple">{customised} customised</Badge>}
          <Button size="sm" variant="secondary" disabled={customised === 0 || !can('modules.override')} onClick={() => setResetOpen(true)}><RotateCcw size={14} /> Reset to plan defaults</Button>
        </div>
      )}
    >
      <ModuleMatrix modules={modules} busy={patch.isPending} readOnly={!can('modules.override')} onChange={(changes) => patch.mutate(changes)} />
      <p className="mt-2 text-xs text-ink-muted">Changes apply immediately on web, mobile and the API. Every change is written to the audit log.</p>
      <PrivilegedActionDialog
        open={resetOpen}
        title="Reset to plan defaults?"
        message={`Deletes all ${customised} school-specific override(s). The school gets exactly the modules of its plan.`}
        confirmLabel="Reset"
        onClose={() => setResetOpen(false)}
        onConfirm={({ reason }) => reset.mutateAsync({ reason })}
      />
    </Card>
  );
}
