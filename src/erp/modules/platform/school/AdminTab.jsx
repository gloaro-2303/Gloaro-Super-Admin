import { useState } from 'react';
import { KeyRound, Mail } from 'lucide-react';
import {
  Badge, Button, Card, EmptyState,
} from '../../../components/ui';
import { formatWhen, usePlatformAccess } from '../lib';
import {
  Field, InfoGrid, OneTimeSecret, PrivilegedActionDialog, privileged, usePlatformMutation,
} from '../components';

/*
 * School Admin account (§2): details and the secure reset workflow. The existing password is never
 * shown; a reset either generates a one-time temporary password or emails a reset link, forces a
 * password change and signs the admin out everywhere.
 */
export function AdminTab({ school }) {
  const { can } = usePlatformAccess();
  const admin = school.admin;
  const [open, setOpen] = useState(false);
  const [mode, setMode] = useState('generate');
  const [result, setResult] = useState(null);

  const reset = usePlatformMutation(
    ({ reason, mfaCode }) => privileged(`/platform/schools/${school.id}/reset-admin-password`, { mode, ...(admin?.id ? { userId: admin.id } : {}) })({ reason, mfaCode }),
    {
      success: () => (mode === 'generate' ? 'Temporary password generated' : 'Reset link sent'),
      onSuccess: (res) => setResult(res.data),
      onError: () => true,
    },
  );

  if (!admin) return <Card><EmptyState title="No school admin account" description="This school has no primary admin user." /></Card>;

  return (
    <div className="space-y-4">
      <Card
        title="Primary school admin"
        actions={can('schools.reset_admin') && <Button size="sm" variant="danger" onClick={() => { setResult(null); setOpen(true); }}><KeyRound size={14} /> Reset password</Button>}
      >
        <InfoGrid items={[
          ['Name', `${admin.firstName || ''} ${admin.lastName || ''}`.trim()],
          ['Login email', admin.email],
          ['Last sign-in', formatWhen(admin.lastLoginAt)],
          ['Password change required', admin.mustChangePassword ? <Badge key="m" tone="amber">Yes, at next sign-in</Badge> : 'No'],
        ]}
        />
        <p className="mt-4 text-xs text-ink-muted">Passwords are stored as one-way hashes. Nobody, including Super Admin, can see the current password.</p>
      </Card>

      {result && (
        <Card title="Reset complete">
          {result.temporaryPassword
            ? <OneTimeSecret value={result.temporaryPassword} note="Shown only once. The admin must set a new password at sign-in; all their sessions were ended." />
            : <p className="flex items-center gap-2 text-sm"><Mail size={16} className="text-primary" /> A password reset link was sent to {admin.email}. Their sessions were ended.</p>}
        </Card>
      )}

      <PrivilegedActionDialog
        open={open}
        title={`Reset password for ${admin.email}?`}
        message="The admin is signed out on every device and must set a new password at next sign-in."
        confirmLabel="Reset password"
        onClose={() => setOpen(false)}
        onConfirm={({ reason, mfaCode }) => reset.mutateAsync({ reason, mfaCode })}
      >
        <Field label="Reset method">
          <div className="flex flex-col gap-2 text-sm">
            <label className="flex items-center gap-2"><input type="radio" checked={mode === 'generate'} onChange={() => setMode('generate')} /> Generate a temporary password (shown once)</label>
            <label className="flex items-center gap-2"><input type="radio" checked={mode === 'link'} onChange={() => setMode('link')} /> Email a reset link to the admin</label>
          </div>
        </Field>
      </PrivilegedActionDialog>
    </div>
  );
}
