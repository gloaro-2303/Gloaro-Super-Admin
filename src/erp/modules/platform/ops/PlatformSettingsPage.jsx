import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { SlidersHorizontal, Upload } from 'lucide-react';
import { api, fileUrl } from '../../../api';
import { Card, ErrorState, Spinner, Tabs } from '../../../components/ui';
import { ConsoleHeader } from '../ui';
import { Field, inputCls, usePlatformMutation } from '../components';
import { usePlatformAccess, usePlatformQuery } from '../lib';
import { canAny } from './opsShared';

/*
 * Platform settings (C3): branding (name, logo, support contacts), security policy (password rules,
 * idle session timeouts, super-admin IP allowlist), data retention and storage-limit policy.
 */

export const SETTINGS_TABS = [
  { key: 'branding', label: 'Branding' },
  { key: 'security', label: 'Security policy' },
  { key: 'retention', label: 'Data retention' },
  { key: 'storage', label: 'Storage policy' },
];

function useSetting(name) {
  return usePlatformQuery(['settings', name], `/platform/settings/${name}`);
}

function Loaded({ query, children }) {
  if (query.isLoading) return <Spinner />;
  if (query.error) return <ErrorState error={query.error} onRetry={() => query.refetch()} />;
  return children(query.data);
}

function SaveBar({ busy, disabled }) {
  if (disabled) return <p className="text-xs text-ink-muted">You can view these settings; your role cannot change them.</p>;
  return <button type="submit" className="rounded-btn bg-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-60" disabled={busy}>Save</button>;
}

function BrandingForm({ initial, readOnly }) {
  const [form, setForm] = useState(() => ({
    name: initial.name || '', supportEmail: initial.supportEmail || '', supportPhone: initial.supportPhone || '', supportUrl: initial.supportUrl || '', footerText: initial.footerText || '',
  }));
  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const save = usePlatformMutation((body) => api.put('/platform/settings/branding', body), { success: 'Branding saved' });
  const upload = usePlatformMutation((file) => {
    const fd = new FormData();
    fd.append('logo', file);
    return api.post('/platform/settings/branding/logo', fd);
  }, { success: 'Logo uploaded' });
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save.mutate({ ...form, supportEmail: form.supportEmail || null, supportUrl: form.supportUrl || null }); }}>
      <div className="flex flex-wrap items-center gap-4">
        {initial.logoUrl ? <img src={fileUrl(initial.logoUrl)} alt="Platform logo" className="h-14 w-14 rounded-lg border border-line object-contain" /> : <div className="grid h-14 w-14 place-items-center rounded-lg border border-dashed border-line text-xs text-ink-muted">No logo</div>}
        {!readOnly && (
          <label className="inline-flex cursor-pointer items-center gap-2 rounded-btn border border-line px-3 py-2 text-sm font-semibold">
            <Upload size={14} /> {upload.isPending ? 'Uploading…' : 'Upload logo'}
            <input type="file" accept="image/png,image/jpeg,image/webp,image/svg+xml" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) upload.mutate(f); e.target.value = ''; }} />
          </label>
        )}
        <span className="text-xs text-ink-muted">PNG, JPG, WEBP or SVG, up to 1 MB.</span>
      </div>
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Platform name"><input className={inputCls} value={form.name} disabled={readOnly} onChange={set('name')} maxLength={80} /></Field>
        <Field label="Support email"><input type="email" className={inputCls} value={form.supportEmail} disabled={readOnly} onChange={set('supportEmail')} /></Field>
        <Field label="Support phone"><input className={inputCls} value={form.supportPhone} disabled={readOnly} onChange={set('supportPhone')} maxLength={30} /></Field>
        <Field label="Support / help URL"><input type="url" className={inputCls} value={form.supportUrl} disabled={readOnly} onChange={set('supportUrl')} /></Field>
        <Field label="Footer text" className="sm:col-span-2"><input className={inputCls} value={form.footerText} disabled={readOnly} onChange={set('footerText')} maxLength={200} /></Field>
      </div>
      <SaveBar busy={save.isPending} disabled={readOnly} />
    </form>
  );
}

const minutesOrNull = (v) => (v === '' || v == null ? null : Number(v));

function SecurityForm({ initial, readOnly }) {
  const [pw, setPw] = useState(() => ({ ...initial.password }));
  const [timeouts, setTimeouts] = useState(() => ({ sa: initial.sessionTimeoutMinutes ?? '', school: initial.schoolSessionTimeoutMinutes ?? '' }));
  const [ips, setIps] = useState(() => (initial.superAdminIpAllowlist || []).join('\n'));
  const save = usePlatformMutation((body) => api.put('/platform/settings/security', body), { success: 'Security policy saved' });
  const flag = (k, label) => <label key={k} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={Boolean(pw[k])} disabled={readOnly} onChange={(e) => setPw((p) => ({ ...p, [k]: e.target.checked }))} /> {label}</label>;
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate({
          password: { ...pw, minLength: Number(pw.minLength) || 8 },
          sessionTimeoutMinutes: minutesOrNull(timeouts.sa),
          schoolSessionTimeoutMinutes: minutesOrNull(timeouts.school),
          superAdminIpAllowlist: ips.split(/[\s,]+/).map((x) => x.trim()).filter(Boolean),
        });
      }}
    >
      <fieldset className="space-y-2">
        <legend className="mb-1 text-sm font-semibold">Password policy</legend>
        <Field label="Minimum length" className="max-w-[160px]"><input type="number" min={6} max={64} className={inputCls} value={pw.minLength ?? 8} disabled={readOnly} onChange={(e) => setPw((p) => ({ ...p, minLength: e.target.value }))} /></Field>
        <div className="grid gap-1 sm:grid-cols-2">
          {flag('requireUpper', 'Require an uppercase letter')}
          {flag('requireLower', 'Require a lowercase letter')}
          {flag('requireDigit', 'Require a number')}
          {flag('requireSymbol', 'Require a symbol')}
        </div>
        <p className="text-xs text-ink-muted">Applies to every password change and reset, for school users and platform admins.</p>
      </fieldset>
      <fieldset className="grid gap-3 sm:grid-cols-2">
        <legend className="mb-1 text-sm font-semibold">Idle session timeout</legend>
        <Field label="Super Admin console (minutes)" hint="Blank = off. Minimum 5."><input type="number" min={5} className={inputCls} value={timeouts.sa} disabled={readOnly} onChange={(e) => setTimeouts((t) => ({ ...t, sa: e.target.value }))} /></Field>
        <Field label="School users (minutes)" hint="Blank = off. Applies to web and mobile."><input type="number" min={5} className={inputCls} value={timeouts.school} disabled={readOnly} onChange={(e) => setTimeouts((t) => ({ ...t, school: e.target.value }))} /></Field>
      </fieldset>
      <Field label="Super Admin IP allowlist" hint="One IP or CIDR range per line (e.g. 203.0.113.10 or 10.0.0.0/8). Empty = any address. Your current address must be included, otherwise saving is refused.">
        <textarea className={`${inputCls} font-mono`} rows={4} value={ips} disabled={readOnly} onChange={(e) => setIps(e.target.value)} />
      </Field>
      <SaveBar busy={save.isPending} disabled={readOnly} />
    </form>
  );
}

const RETENTION_FIELDS = [
  ['purgeDeletedSchoolsAfterDays', 'Purge deleted schools after (days)', 'A deleted school can be purged only after this many days, with the school code typed to confirm. Audit logs are always kept.'],
  ['exportRetentionDays', 'Keep data export files (days)', '1-90'],
  ['errorLogRetentionDays', 'Keep error logs (days)', ''],
  ['metricsRetentionDays', 'Keep performance samples (days)', '1-365'],
  ['activityRetentionDays', 'Keep user activity rollups (days)', 'Minimum 30 (MAU needs 30 days)'],
];

function RetentionForm({ initial, readOnly }) {
  const [form, setForm] = useState(() => ({ ...initial }));
  const save = usePlatformMutation((body) => api.put('/platform/settings/retention', body), { success: 'Retention saved' });
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save.mutate(Object.fromEntries(RETENTION_FIELDS.map(([k]) => [k, Number(form[k])]))); }}>
      <div className="grid gap-3 sm:grid-cols-2">
        {RETENTION_FIELDS.map(([k, label, hint]) => (
          <Field key={k} label={label} hint={hint || undefined}><input type="number" min={1} className={inputCls} value={form[k] ?? ''} disabled={readOnly} onChange={(e) => setForm((f) => ({ ...f, [k]: e.target.value }))} /></Field>
        ))}
      </div>
      <p className="text-xs text-ink-muted">Old rows are removed by the nightly ops job.</p>
      <SaveBar busy={save.isPending} disabled={readOnly} />
    </form>
  );
}

function StorageForm({ initial, readOnly }) {
  const [mode, setMode] = useState(initial.mode || 'soft');
  const [shared, setShared] = useState(initial.sharedLegacy || 'equal'); // E1
  const save = usePlatformMutation((body) => api.put('/platform/settings/storage-policy', body), { success: 'Storage policy saved' });
  return (
    <form className="space-y-3" onSubmit={(e) => { e.preventDefault(); save.mutate({ mode, sharedLegacy: shared }); }}>
      {[['soft', 'Soft limit', 'Uploads continue past the plan storage limit; school admins and Super Admin see a warning.'], ['hard', 'Hard limit', 'Uploads are refused (413 STORAGE_LIMIT_REACHED) once a school reaches its plan storage limit. Existing files stay available.']].map(([value, label, hint]) => (
        <label key={value} className="flex items-start gap-2 rounded-lg border border-line p-3 text-sm">
          <input type="radio" name="storage-mode" value={value} checked={mode === value} disabled={readOnly} onChange={() => setMode(value)} className="mt-1" />
          <span><span className="font-semibold">{label}</span><span className="block text-xs text-ink-muted">{hint}</span></span>
        </label>
      ))}
      <p className="text-xs text-ink-muted">The limit is the plan's Maximum storage (or the school's entitlement snapshot). Usage is rescanned nightly and on demand.</p>
      {/* ---- E1 BEGIN: how an old /uploads file used by several schools is charged ---- */}
      <fieldset className="space-y-2 pt-2">
        <legend className="text-sm font-semibold text-ink-strong">Shared old uploads</legend>
        <p className="text-xs text-ink-muted">Some files in the old /uploads folder are referenced by more than one school. Choose how their size counts towards each school's storage.</p>
        {[
          ['equal', 'Split equally (recommended)', 'The size is divided between the schools that use the file, so all schools together add up to the real disk usage.'],
          ['first-owner', 'Oldest school pays', 'The whole size counts for the school created first; the others are not charged for it.'],
          ['count-full', 'Count in full for each school', 'Every school is charged the full size. School totals then add up to more than the disk usage.'],
        ].map(([value, label, hint]) => (
          <label key={value} className="flex items-start gap-2 rounded-lg border border-line p-3 text-sm">
            <input type="radio" name="shared-legacy" value={value} checked={shared === value} disabled={readOnly} onChange={() => setShared(value)} className="mt-1" />
            <span><span className="font-semibold">{label}</span><span className="block text-xs text-ink-muted">{hint}</span></span>
          </label>
        ))}
      </fieldset>
      {/* ---- E1 END ---- */}
      <SaveBar busy={save.isPending} disabled={readOnly} />
    </form>
  );
}

export function PlatformSettingsPage() {
  const [search, setSearch] = useSearchParams();
  const tab = SETTINGS_TABS.some((t) => t.key === search.get('tab')) ? search.get('tab') : 'branding';
  const { can } = usePlatformAccess();
  const readOnly = !canAny(can, 'settings.manage', 'config', 'system');
  const branding = useSetting('branding');
  const security = useSetting('security');
  const retention = useSetting('retention');
  const storage = useSetting('storage-policy');
  return (
    <div>
      <ConsoleHeader
        theme="slate"
        icon={SlidersHorizontal}
        title="Platform Settings"
        subtitle="Branding, security policy, data retention and storage limits"
        crumbs={[{ label: 'Home', to: '/app' }, { label: 'Platform settings' }]}
      />
      <Tabs tabs={SETTINGS_TABS} value={tab} onChange={(key) => setSearch({ tab: key }, { replace: true })} className="mb-4">
        {(active) => (
          <Card>
            {active === 'branding' && <Loaded query={branding}>{(d) => <BrandingForm key={d.logoUrl || 'b'} initial={d} readOnly={readOnly} />}</Loaded>}
            {active === 'security' && <Loaded query={security}>{(d) => <SecurityForm initial={d} readOnly={readOnly} />}</Loaded>}
            {active === 'retention' && <Loaded query={retention}>{(d) => <RetentionForm initial={d} readOnly={readOnly} />}</Loaded>}
            {active === 'storage' && <Loaded query={storage}>{(d) => <StorageForm initial={d} readOnly={readOnly} />}</Loaded>}
          </Card>
        )}
      </Tabs>
    </div>
  );
}
