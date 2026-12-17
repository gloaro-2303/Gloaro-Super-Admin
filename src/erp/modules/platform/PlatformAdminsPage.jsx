import { useEffect, useState } from 'react';
import {
  Plus, ShieldCheck, ShieldOff, UserCog,
} from 'lucide-react';
import { api, errorMessage } from '../../api';
import {
  Badge, Button, Card, DataTable, EmptyState, ErrorState, Modal, Spinner, StatusPill, Tabs, cx, useNotify, useServerTable,
} from '../../components/ui';
import { ConsoleHeader } from './ui';
import {
  PLATFORM, STATUS_MAP, formatWhen, usePlatformAccess, usePlatformQuery,
} from './lib';
import {
  Field, OneTimeSecret, PrivilegedActionDialog, inputCls, usePlatformMutation,
} from './components';

/*
 * Super Admin users and roles (§10): platform admin accounts with a platform role, the role ×
 * permission matrix, login history and self-service MFA (TOTP).
 */

/** Permission catalogue (§10), grouped for the matrix. Mirrors backend rbac.js PLATFORM_PERMISSIONS. */
export const PERMISSION_GROUPS = [
  ['Dashboard', ['view', 'reports']],
  ['Schools', ['schools.view', 'schools.manage', 'schools.suspend', 'schools.delete', 'schools.reset_admin', 'limits.manage']],
  ['Modules', ['modules.view', 'modules.manage', 'modules.override']],
  ['Plans', ['plans.view', 'plans.manage', 'plans.pricing']],
  ['Subscriptions & billing', ['subscriptions.view', 'subscriptions.manage', 'billing.view', 'billing.manage']],
  ['Communication', ['communication.view', 'communication.manage', 'announcements.view', 'announcements.manage']],
  ['Administration', ['audit', 'users', 'system', 'config']],
];

/** Flat { perm: true } map from a role's permissions JSON (accepts legacy nested shapes too). */
export function grantedSet(permissions) {
  const out = new Set();
  if (!permissions || typeof permissions !== 'object') return out;
  for (const [k, v] of Object.entries(permissions)) {
    if (v === true) out.add(k);
    else if (v && typeof v === 'object' && Object.values(v).some(Boolean)) out.add(k);
  }
  return out;
}

function AdminsTab({ roles }) {
  const { can } = usePlatformAccess();
  const canEdit = can('users');
  const list = usePlatformQuery('admins', '/platform/admins');
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ email: '', firstName: '', lastName: '', platformRoleId: '', setPassword: false, password: '' });
  const [created, setCreated] = useState(null);
  const [changing, setChanging] = useState(null); // { admin, platformRoleId?, status? }
  const create = usePlatformMutation(
    () => api.post('/platform/admins', {
      email: form.email, firstName: form.firstName, lastName: form.lastName, platformRoleId: form.platformRoleId, ...(form.setPassword ? { password: form.password } : {}),
    }),
    { success: 'Platform admin created', onSuccess: (res) => { setCreated(res.data); setCreating(false); } },
  );
  const update = usePlatformMutation(
    ({ reason, mfaCode }) => api.patch(`/platform/admins/${changing.admin.id}`, {
      ...(changing.platformRoleId ? { platformRoleId: changing.platformRoleId } : {}), ...(changing.status ? { status: changing.status } : {}), reason, confirm: true, ...(mfaCode ? { mfaCode } : {}),
    }),
    { success: 'Admin updated', onError: () => true },
  );
  const rows = Array.isArray(list.data) ? list.data : [];
  return (
    <div className="space-y-4">
      {created?.temporaryPassword && <OneTimeSecret value={created.temporaryPassword} note={`Temporary password for ${created.email || 'the new admin'} — shown only once.`} />}
      <Card title="Platform admins" actions={canEdit && <Button size="sm" onClick={() => { setForm({ email: '', firstName: '', lastName: '', platformRoleId: roles[0]?.id || '', setPassword: false, password: '' }); setCreating(true); }}><Plus size={14} /> Add admin</Button>}>
        {list.isLoading ? <Spinner /> : list.error ? <ErrorState error={list.error} onRetry={() => list.refetch()} /> : rows.length === 0 ? <EmptyState title="No platform admins" /> : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead><tr className="border-b border-line text-left text-xs text-ink-muted"><th className="py-2">Admin</th><th>Role</th><th>MFA</th><th>Last sign-in</th><th>Status</th><th /></tr></thead>
              <tbody>
                {rows.map((a) => (
                  <tr key={a.id} className="border-b border-line last:border-0">
                    <td className="py-2"><p className="font-medium text-ink-strong">{a.name}</p><p className="text-xs text-ink-muted">{a.email}</p></td>
                    <td>
                      <select disabled={!canEdit} className={cx(inputCls, 'w-auto py-1 text-xs')} value={a.role?.id || ''} onChange={(e) => setChanging({ admin: a, platformRoleId: e.target.value })} aria-label={`Role for ${a.email}`}>
                        {!a.role && <option value="">Super Admin (default)</option>}
                        {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                      </select>
                    </td>
                    <td>{a.mfaEnabled ? <Badge tone="green">On</Badge> : <Badge tone="amber">Off</Badge>}</td>
                    <td className="text-xs text-ink-muted">{formatWhen(a.lastLoginAt)}</td>
                    <td><StatusPill status={a.status} map={{ ...STATUS_MAP, disabled: 'gray' }} /></td>
                    <td className="text-right">
                      <Button size="sm" variant="ghost" disabled={!canEdit} onClick={() => setChanging({ admin: a, status: a.status === 'active' ? 'disabled' : 'active' })}>{a.status === 'active' ? 'Disable' : 'Enable'}</Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
      <Modal
        open={creating}
        title="Add platform admin"
        onClose={() => setCreating(false)}
        footer={<><Button variant="secondary" onClick={() => setCreating(false)}>Cancel</Button><Button onClick={() => create.mutate()} loading={create.isPending} disabled={!form.email || !form.firstName || !form.platformRoleId || (form.setPassword && form.password.length < 8)}>Create</Button></>}
      >
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="First name" required><input className={inputCls} value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} /></Field>
          <Field label="Last name"><input className={inputCls} value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} /></Field>
          <Field label="Email" required className="sm:col-span-2"><input type="email" className={inputCls} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
          <Field label="Platform role" required className="sm:col-span-2">
            <select className={inputCls} value={form.platformRoleId} onChange={(e) => setForm({ ...form, platformRoleId: e.target.value })}>
              <option value="">Select role</option>
              {roles.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          </Field>
          <label className="flex items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={form.setPassword} onChange={(e) => setForm({ ...form, setPassword: e.target.checked })} /> Set a password (otherwise one is generated and shown once)</label>
          {form.setPassword && <Field label="Password" className="sm:col-span-2"><input type="password" autoComplete="new-password" className={inputCls} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /></Field>}
        </div>
      </Modal>
      <PrivilegedActionDialog
        open={Boolean(changing)}
        title={changing?.status ? `${changing.status === 'active' ? 'Enable' : 'Disable'} ${changing?.admin.email}?` : `Change role of ${changing?.admin.email || ''}?`}
        message="Role and status changes take effect on the admin's next request and are audited."
        confirmLabel="Confirm"
        onClose={() => setChanging(null)}
        onConfirm={({ reason, mfaCode }) => update.mutateAsync({ reason, mfaCode })}
      />
    </div>
  );
}

function RolesTab({ roles, refetch }) {
  const notify = useNotify();
  const { can } = usePlatformAccess();
  const canEdit = can('users');
  const [saving, setSaving] = useState(null);
  const [drafts, setDrafts] = useState({});
  const [newRole, setNewRole] = useState('');
  useEffect(() => { setDrafts(Object.fromEntries(roles.map((r) => [r.id, grantedSet(r.permissions)]))); }, [roles]);
  const save = usePlatformMutation(
    ({ role, reason, mfaCode }) => api.patch(`/platform/roles/${role.id}`, {
      permissions: Object.fromEntries([...drafts[role.id]].map((p) => [p, true])), reason, confirm: true, ...(mfaCode ? { mfaCode } : {}),
    }),
    { success: (_d, { role }) => `${role.name} permissions saved`, onError: () => true },
  );
  const create = usePlatformMutation(() => api.post('/platform/roles', { name: newRole.trim(), permissions: { view: true } }), { success: 'Role created', onSuccess: () => { setNewRole(''); refetch(); } });
  const flip = (roleId, perm) => setDrafts((d) => {
    const next = new Set(d[roleId]);
    if (next.has(perm)) next.delete(perm); else next.add(perm);
    return { ...d, [roleId]: next };
  });
  const dirty = (role) => {
    const before = grantedSet(role.permissions);
    const after = drafts[role.id] || new Set();
    return before.size !== after.size || [...after].some((p) => !before.has(p));
  };
  if (!roles.length) return <EmptyState title="No roles" />;
  return (
    <div className="space-y-3">
      <div className="overflow-x-auto rounded-card border border-line bg-white shadow-card">
        <table className="w-full min-w-[760px] text-sm">
          <thead>
            <tr className="border-b border-line bg-surface-subtle text-left text-xs text-ink-muted">
              <th className="px-3 py-2">Permission</th>
              {roles.map((r) => <th key={r.id} className="px-3 py-2 text-center">{r.name}{r.isSystem && <span className="block text-[10px] font-normal">system</span>}</th>)}
            </tr>
          </thead>
          <tbody>
            {PERMISSION_GROUPS.map(([group, perms]) => [
              <tr key={group}><td colSpan={roles.length + 1} className="bg-surface-subtle/50 px-3 py-1 text-xs font-semibold uppercase tracking-wide text-ink-muted">{group}</td></tr>,
              ...perms.map((perm) => (
                <tr key={perm} className="border-b border-line">
                  <td className="px-3 py-1.5 font-mono text-xs">{perm}</td>
                  {roles.map((r) => (
                    <td key={r.id} className="px-3 py-1.5 text-center">
                      <input type="checkbox" checked={Boolean(drafts[r.id]?.has(perm))} disabled={r.key === 'super_admin' || !canEdit} onChange={() => flip(r.id, perm)} aria-label={`${r.name}: ${perm}`} />
                    </td>
                  ))}
                </tr>
              )),
            ])}
            <tr>
              <td className="px-3 py-2" />
              {roles.map((r) => (
                <td key={r.id} className="px-3 py-2 text-center">
                  <Button size="sm" disabled={!dirty(r) || r.key === 'super_admin' || !canEdit} loading={save.isPending && save.variables?.role?.id === r.id} onClick={() => setSaving(r)}>Save</Button>
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <PrivilegedActionDialog
        open={Boolean(saving)}
        title={`Save permissions for ${saving?.name || ''}?`}
        message="Permission changes apply to every admin with this role on their next request and are audited."
        confirmLabel="Save permissions"
        tone="primary"
        onClose={() => setSaving(null)}
        onConfirm={({ reason, mfaCode }) => save.mutateAsync({ role: saving, reason, mfaCode })}
      />
      {canEdit && <div className="flex flex-wrap gap-2">
        <input className={cx(inputCls, 'w-64')} placeholder="New role name" value={newRole} onChange={(e) => setNewRole(e.target.value)} aria-label="New role name" />
        <Button variant="secondary" onClick={() => (newRole.trim().length >= 2 ? create.mutate() : notify.error('Enter a role name'))} loading={create.isPending}><Plus size={14} /> Add role</Button>
      </div>}
    </div>
  );
}

function LoginHistoryTab() {
  const table = useServerTable({ key: [PLATFORM, 'login-history'], url: '/platform/login-history' });
  return (
    <DataTable
      {...table.tableProps}
      searchable={false}
      columns={[
        { key: 'createdAt', header: 'When', render: (r) => formatWhen(r.createdAt) },
        { key: 'email', header: 'Account' },
        { key: 'success', header: 'Result', render: (r) => (r.success ? <Badge tone="green">Success</Badge> : <Badge tone="red">Failed</Badge>) },
        { key: 'mfaUsed', header: 'MFA', render: (r) => (r.mfaUsed ? 'Yes' : 'No') },
        { key: 'reason', header: 'Reason', render: (r) => r.reason || '—' },
        { key: 'ip', header: 'IP' },
        { key: 'userAgent', header: 'Device', render: (r) => <span className="line-clamp-1 max-w-[240px] text-xs text-ink-muted">{r.userAgent || '—'}</span> },
      ]}
      label="sign-ins"
      emptyTitle="No sign-ins recorded"
    />
  );
}

/** Self-service TOTP enrolment. The QR image is shown when the API returns qrDataUrl; otherwise the key. */
export function MfaPanel() {
  const notify = useNotify();
  const me = usePlatformAccess();
  const [setup, setSetup] = useState(null);
  const [code, setCode] = useState('');
  const [recovery, setRecovery] = useState(null);
  const [busy, setBusy] = useState(false);
  const call = async (fn) => {
    setBusy(true);
    try { await fn(); } catch (err) { notify.error(errorMessage(err)); } finally { setBusy(false); }
  };
  const enabled = me.me?.mfaEnabled;
  return (
    <Card title="Two-factor authentication (TOTP)" subtitle="Privileged actions ask for a code from your authenticator app when MFA is on.">
      {recovery && <OneTimeSecret label="Recovery codes" value={recovery} note="Store these somewhere safe. Each code works once if you lose your phone." />}
      {enabled && !setup ? (
        <div className="space-y-3">
          <p className="flex items-center gap-2 text-sm text-success-700"><ShieldCheck size={16} /> MFA is enabled for your account.</p>
          <div className="flex max-w-sm gap-2">
            <input className={inputCls} inputMode="numeric" maxLength={6} placeholder="Current code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} aria-label="Current code" />
            <Button variant="danger" loading={busy} disabled={code.length !== 6} onClick={() => call(async () => { await api.post('/platform/me/mfa/disable', { code }); setCode(''); notify.success('MFA disabled'); me.refetch(); })}><ShieldOff size={14} /> Disable</Button>
          </div>
        </div>
      ) : !setup ? (
        <Button loading={busy} onClick={() => call(async () => { const { data } = await api.post('/platform/me/mfa/setup'); setSetup(data.data); })}><ShieldCheck size={14} /> Set up MFA</Button>
      ) : (
        <div className="space-y-3">
          <ol className="list-decimal space-y-1 pl-5 text-sm text-ink-body">
            <li>Open Google Authenticator, Microsoft Authenticator or a similar app.</li>
            <li>{setup.qrDataUrl ? 'Scan this QR code' : 'Add an account with this setup key'}.</li>
            <li>Enter the 6-digit code it shows.</li>
          </ol>
          {setup.qrDataUrl && <img src={setup.qrDataUrl} alt="MFA QR code" className="h-44 w-44 rounded-lg border border-line" />}
          <OneTimeSecret label="Setup key" value={setup.secret} note="Shown once. Treat it like a password." />
          <details className="text-xs text-ink-muted"><summary>otpauth link</summary><code className="break-all">{setup.otpauthUrl}</code></details>
          <div className="flex max-w-sm gap-2">
            <input className={inputCls} inputMode="numeric" maxLength={6} placeholder="6-digit code" value={code} onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))} aria-label="Verification code" />
            <Button loading={busy} disabled={code.length !== 6} onClick={() => call(async () => { const { data } = await api.post('/platform/me/mfa/enable', { code }); setRecovery(data.data?.recoveryCodes || null); setSetup(null); setCode(''); notify.success('MFA enabled'); me.refetch(); })}>Verify & enable</Button>
          </div>
        </div>
      )}
    </Card>
  );
}

export function PlatformAdminsPage() {
  const rolesQuery = usePlatformQuery('roles', '/platform/roles');
  const roles = (rolesQuery.data?.roles || (Array.isArray(rolesQuery.data) ? rolesQuery.data : []));
  return (
    <div>
      <ConsoleHeader
        theme="slate"
        icon={UserCog}
        title="Platform Admins & Roles"
        subtitle="Who can operate the Super Admin console, and what each role may do"
        crumbs={[{ label: 'Home', to: '/app' }, { label: 'Platform admins' }]}
      />
      {rolesQuery.error ? <ErrorState error={rolesQuery.error} onRetry={() => rolesQuery.refetch()} /> : (
        <Tabs tabs={[{ key: 'admins', label: 'Admins' }, { key: 'roles', label: 'Roles & permissions' }, { key: 'logins', label: 'Login history' }, { key: 'mfa', label: 'My security' }]}>
          {(active) => (
            <>
              {active === 'admins' && <AdminsTab roles={roles} />}
              {active === 'roles' && (rolesQuery.isLoading ? <Spinner /> : <RolesTab roles={roles} refetch={rolesQuery.refetch} />)}
              {active === 'logins' && <LoginHistoryTab />}
              {active === 'mfa' && <div id="mfa"><MfaPanel /></div>}
            </>
          )}
        </Tabs>
      )}
    </div>
  );
}
