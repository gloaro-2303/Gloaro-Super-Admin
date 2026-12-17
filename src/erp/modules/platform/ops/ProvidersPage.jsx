import { useState } from 'react';
import { KeyRound, Send, ShieldCheck } from 'lucide-react';
import { api } from '../../../api';
import { Badge, Card, EmptyState, ErrorState, Spinner } from '../../../components/ui';
import { ConsoleHeader } from '../ui';
import { Field, inputCls, usePlatformMutation } from '../components';
import { formatWhen, listOf, usePlatformAccess, usePlatformQuery } from '../lib';
import { canAny } from './opsShared';

/*
 * Messaging providers (C3): platform SMTP, MSG91 / Twilio SMS, WhatsApp Cloud API, FCM HTTP v1, Expo.
 * Secrets are encrypted server-side (AES-256-GCM) and only ever come back masked; leaving a secret
 * field empty keeps the stored value, "Remove" clears it.
 */

const LABELS = {
  host: 'SMTP host', port: 'Port', encryption: 'Encryption (tls / ssl / none)', username: 'Username', fromEmail: 'From email', fromName: 'From name', password: 'Password',
  senderId: 'Default sender ID', templateId: 'Default DLT/flow template ID', defaultCountryCode: 'Default country code', baseUrl: 'API base URL (optional)', authKey: 'Auth key',
  accountSid: 'Account SID', fromNumber: 'From number', messagingServiceSid: 'Messaging service SID', authToken: 'Auth token',
  phoneNumberId: 'Phone number ID', businessAccountId: 'Business account ID', templateName: 'Template name', templateLanguage: 'Template language', apiVersion: 'Graph API version', accessToken: 'Access token',
  projectId: 'Firebase project ID', serviceAccountJson: 'Service account JSON',
};

const TEST_HINT = { email: 'Email address', sms: 'Mobile number (+91…)', whatsapp: 'WhatsApp number (+91…)', push: 'Device token (optional: blank tests the credentials only)' };

function ProviderCard({ p, canEdit }) {
  const [settings, setSettings] = useState(() => ({ ...p.settings }));
  const [secrets, setSecrets] = useState({});
  const [enabled, setEnabled] = useState(p.enabled);
  const [to, setTo] = useState('');
  const save = usePlatformMutation((body) => api.put(`/platform/providers/${p.provider}`, body), { success: `${p.label} saved`, onSuccess: () => setSecrets({}) });
  const test = usePlatformMutation((body) => api.post(`/platform/providers/${p.provider}/test`, body), { success: (d) => d?.message || 'Test finished' });

  const submit = (e) => {
    e.preventDefault();
    const changedSecrets = Object.fromEntries(Object.entries(secrets).filter(([, v]) => v !== undefined && v !== ''));
    save.mutate({ enabled, settings: Object.fromEntries(Object.entries(settings).map(([k, v]) => [k, v === '' ? null : v])), ...(Object.keys(changedSecrets).length ? { secrets: changedSecrets } : {}) });
  };

  return (
    <Card
      title={p.label}
      subtitle={p.lastTestAt ? `Last test ${formatWhen(p.lastTestAt)}: ${p.lastTestStatus}${p.lastTestMessage ? ` — ${p.lastTestMessage}` : ''}` : 'Never tested'}
      actions={(
        <span className="flex min-w-0 flex-wrap items-center justify-end gap-2">
          <Badge tone={p.configured ? 'green' : 'amber'} title={p.configured ? undefined : `Missing: ${p.missing.join(', ')}`}>{p.configured ? 'configured' : `${p.missing.length} field${p.missing.length === 1 ? '' : 's'} missing`}</Badge>
          <Badge tone={p.enabled ? 'blue' : 'gray'}>{p.enabled ? 'enabled' : 'disabled'}</Badge>
        </span>
      )}
    >
      {!p.configured && p.missing.length > 0 && <p className="mb-3 break-words text-xs text-amber-700">Missing: {p.missing.join(', ')}</p>}
      {p.secretsError && <p className="mb-3 rounded-lg bg-danger-50 p-2 text-xs text-danger-700">Stored secrets cannot be decrypted ({p.secretsError}). Check PLATFORM_SECRETS_KEY or re-enter them.</p>}
      <form className="space-y-3" onSubmit={submit}>
        <label className="flex items-center gap-2 text-sm font-medium"><input type="checkbox" checked={enabled} disabled={!canEdit} onChange={(e) => setEnabled(e.target.checked)} /> Use this provider for {p.kind}</label>
        <div className="grid gap-3 sm:grid-cols-2">
          {p.settingFields.map((k) => (
            <Field key={k} label={LABELS[k] || k}>
              <input className={inputCls} value={settings[k] ?? ''} disabled={!canEdit} onChange={(e) => setSettings((s) => ({ ...s, [k]: e.target.value }))} />
            </Field>
          ))}
          {p.secretFields.map((k) => (
            <Field key={k} label={<span className="inline-flex items-center gap-1"><KeyRound size={12} /> {LABELS[k] || k}</span>} hint={p.secrets[k] ? `Stored: ${p.secrets[k]}. Leave blank to keep it.` : 'Not set'} className={k === 'serviceAccountJson' ? 'sm:col-span-2' : ''}>
              {k === 'serviceAccountJson' ? (
                <textarea className={inputCls} rows={3} autoComplete="off" spellCheck={false} disabled={!canEdit} value={secrets[k] || ''} onChange={(e) => setSecrets((s) => ({ ...s, [k]: e.target.value }))} placeholder='{"type":"service_account", ...}' />
              ) : (
                <input type="password" autoComplete="new-password" className={inputCls} disabled={!canEdit} value={secrets[k] || ''} onChange={(e) => setSecrets((s) => ({ ...s, [k]: e.target.value }))} />
              )}
              {canEdit && p.secrets[k] && <button type="button" className="mt-1 text-xs font-semibold text-danger" onClick={() => save.mutate({ secrets: { [k]: '' } })}>Remove stored value</button>}
            </Field>
          ))}
        </div>
        {canEdit && <button type="submit" className="rounded-btn bg-primary px-4 py-2 text-sm font-semibold text-white disabled:opacity-60" disabled={save.isPending}>Save</button>}
      </form>
      {canEdit && (
        <div className="mt-4 flex flex-wrap items-end gap-2 border-t border-line pt-3">
          <Field label="Send test to" className="min-w-[220px] flex-1"><input className={inputCls} value={to} placeholder={TEST_HINT[p.kind] || ''} onChange={(e) => setTo(e.target.value)} /></Field>
          <button type="button" className="inline-flex items-center gap-1 rounded-btn border border-line px-3 py-2 text-sm font-semibold disabled:opacity-60" disabled={test.isPending} onClick={() => test.mutate(to ? { to } : {})}><Send size={14} /> {test.isPending ? 'Sending…' : 'Send test'}</button>
        </div>
      )}
    </Card>
  );
}

export function ProvidersPage() {
  const query = usePlatformQuery(['providers'], '/platform/providers');
  const { can } = usePlatformAccess();
  const canEdit = canAny(can, 'providers.manage', 'system', 'config');
  return (
    <div>
      <ConsoleHeader
        theme="violet"
        icon={ShieldCheck}
        title="Messaging providers"
        subtitle="Email, SMS, WhatsApp and push credentials for the whole platform. Secrets are encrypted and never shown again."
        crumbs={[{ label: 'Home', to: '/app' }, { label: 'Providers' }]}
      />
      {query.isLoading ? <Spinner /> : query.error ? <ErrorState error={query.error} onRetry={() => query.refetch()} /> : (
        listOf(query.data).length === 0 ? <EmptyState title="No providers available" /> : (
          <div className="grid gap-4 xl:grid-cols-2">
            {listOf(query.data).map((p) => <ProviderCard key={`${p.provider}:${p.updatedAt || ''}`} p={p} canEdit={canEdit} />)}
          </div>
        )
      )}
      <p className="mt-4 text-xs text-ink-faint">Per-school SMS sender IDs and DLT templates are set on each school's Operations tab. Without an enabled, configured provider, SMS and push deliveries are skipped as not configured.</p>
    </div>
  );
}
