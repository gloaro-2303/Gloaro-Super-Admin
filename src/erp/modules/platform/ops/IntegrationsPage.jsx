import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Copy, KeyRound, PlugZap, RefreshCw, Send, ShieldCheck,
} from 'lucide-react';
import { api } from '../../../api';
import {
  Badge, Button, Card, ErrorState, Spinner, Tabs, useNotify,
} from '../../../components/ui';
import { ConsoleHeader } from '../ui';
import {
  Field, OneTimeSecret, PrivilegedActionDialog, inputCls, usePlatformMutation,
} from '../components';
import { formatWhen, usePlatformAccess, usePlatformQuery } from '../lib';
import { canAny } from './opsShared';

/*
 * D1 — Platform Settings & Integrations. One page for every credential and platform setting:
 * the database registry is the source of truth (env vars only seed it on first boot), changes
 * apply to the running server without a restart, secrets only ever come back masked, and saving
 * or replacing a secret goes through the privileged-confirmation dialog (reason + MFA).
 */

export const INTEGRATION_TABS = [
  { key: 'payments', label: 'Payments' },
  { key: 'email', label: 'Email' },
  { key: 'sms', label: 'SMS' },
  { key: 'whatsapp', label: 'WhatsApp' },
  { key: 'push', label: 'Push' },
  { key: 'billing', label: 'Billing identity' },
  { key: 'costs', label: 'Costs' },
  { key: 'infrastructure', label: 'Infrastructure' },
  { key: 'security', label: 'Security key' },
];

/** Same permission map as the API (settings.routes.js GROUP_PERMS). */
export const GROUP_PERMS = {
  payments: ['settings.manage', 'system'],
  email: ['providers.manage', 'settings.manage', 'system'],
  sms: ['providers.manage', 'settings.manage', 'system'],
  whatsapp: ['providers.manage', 'settings.manage', 'system'],
  push: ['providers.manage', 'settings.manage', 'system'],
  billing: ['settings.manage', 'billing.manage', 'system'],
  costs: ['settings.manage', 'billing.manage', 'system'],
  infrastructure: ['settings.manage', 'system'],
  security: ['settings.manage', 'system'],
};

const LABELS = {
  keyId: 'Key ID', mode: 'Mode (test / live)', keySecret: 'Key secret', webhookSecret: 'Webhook secret',
  host: 'SMTP host', port: 'Port', encryption: 'Encryption (tls / ssl / none)', username: 'Username', fromEmail: 'From email', fromName: 'From name', password: 'Password',
  senderId: 'Default sender ID', templateId: 'Default DLT/flow template ID', defaultCountryCode: 'Default country code', baseUrl: 'API base URL (optional)', authKey: 'Auth key',
  accountSid: 'Account SID', fromNumber: 'From number', messagingServiceSid: 'Messaging service SID', authToken: 'Auth token',
  phoneNumberId: 'Phone number ID', businessAccountId: 'Business account ID', templateName: 'Template name', templateLanguage: 'Template language', apiVersion: 'Graph API version', accessToken: 'Access token',
  projectId: 'Firebase project ID', serviceAccountJson: 'Service account JSON', redisUrl: 'Redis URL',
};

const TEST_HINT = { email: 'Email address (blank = verify login only)', sms: 'Mobile number (+91…)', whatsapp: 'WhatsApp number (+91…)', push: 'Device token (blank = credentials only)' };

const SOURCE_TONE = { console: 'blue', env: 'amber', default: 'gray' };
export function SourceBadge({ source }) {
  if (!source) return <Badge tone="gray">not set</Badge>;
  return <Badge tone={SOURCE_TONE[source] || 'gray'} title={source === 'env' ? 'Read from the server environment; save here to manage it from the console' : undefined}>{source === 'console' ? 'control panel' : source}</Badge>;
}

/** Drop empty secret inputs (blank = keep the stored value). */
export function changedSecrets(secrets) {
  return Object.fromEntries(Object.entries(secrets || {}).filter(([, v]) => v !== undefined && v !== ''));
}

/**
 * Saving: if the body replaces/removes any secret, the API needs confirm + reason (+ MFA), so the
 * request is parked until the privileged dialog is confirmed. Other saves go straight through.
 */
function useRegistrySave(group, { onSaved } = {}) {
  const [pending, setPending] = useState(null);
  const save = usePlatformMutation((body) => api.put(`/platform/settings/registry/${group}`, body), { success: 'Saved — applied immediately', onSuccess: onSaved });
  const submit = (body) => {
    if (body.secrets && Object.keys(body.secrets).length) setPending(body);
    else save.mutate(body);
  };
  const dialog = (
    <PrivilegedActionDialog
      open={Boolean(pending)}
      title="Change stored credentials"
      tone="primary"
      confirmLabel="Save credentials"
      message="Credentials are encrypted and take effect for the next request on every server. Only the field names are recorded in the audit log."
      onClose={() => setPending(null)}
      onConfirm={({ reason, mfaCode }) => save.mutateAsync({ ...pending, confirm: true, reason, ...(mfaCode ? { mfaCode } : {}) })}
    />
  );
  return { submit, saving: save.isPending, dialog };
}

function SecretInput({ name, stored, value, onChange, disabled, onRemove }) {
  return (
    <Field
      label={<span className="inline-flex items-center gap-1"><KeyRound size={12} aria-hidden="true" /> {LABELS[name] || name}</span>}
      hint={stored ? `Stored: ${stored}. Leave blank to keep it; typing replaces it.` : 'Not set'}
      className={name === 'serviceAccountJson' ? 'sm:col-span-2' : ''}
    >
      {name === 'serviceAccountJson' ? (
        <textarea className={inputCls} rows={3} autoComplete="off" spellCheck={false} disabled={disabled} value={value || ''} onChange={(e) => onChange(e.target.value)} aria-label={LABELS[name] || name} placeholder='{"type":"service_account", ...}' />
      ) : (
        <input type="password" autoComplete="new-password" className={inputCls} disabled={disabled} value={value || ''} onChange={(e) => onChange(e.target.value)} aria-label={LABELS[name] || name} />
      )}
      {!disabled && stored && onRemove && <button type="button" className="mt-1 text-xs font-semibold text-danger" onClick={onRemove}>Remove stored value</button>}
    </Field>
  );
}

/** Generic provider form (Razorpay, SMTP, MSG91, Twilio, WhatsApp, FCM, Expo). */
export function ProviderForm({ group, p, canEdit, extra }) {
  const [settings, setSettings] = useState(() => ({ ...(p.settings || {}) }));
  const [secrets, setSecrets] = useState({});
  const [enabled, setEnabled] = useState(Boolean(p.enabled));
  const [to, setTo] = useState('');
  const { submit, saving, dialog } = useRegistrySave(group, { onSaved: () => setSecrets({}) });
  const test = usePlatformMutation((body) => api.post(`/platform/settings/registry/${group}/test`, body), { success: (d) => d?.message || `Test: ${d?.status || 'done'}` });

  const onSubmit = (e) => {
    e.preventDefault();
    const s = changedSecrets(secrets);
    submit({
      provider: p.provider,
      enabled,
      settings: Object.fromEntries(Object.entries(settings).map(([k, v]) => [k, v === '' ? null : v])),
      ...(Object.keys(s).length ? { secrets: s } : {}),
    });
  };

  return (
    <Card
      title={p.label || p.provider}
      subtitle={p.lastTestAt ? `Last test ${formatWhen(p.lastTestAt)}: ${p.lastTestStatus}${p.lastTestMessage ? ` — ${p.lastTestMessage}` : ''}` : 'Never tested'}
      actions={(
        <span className="flex min-w-0 flex-wrap items-center justify-end gap-2">
          <SourceBadge source={p.source} />
          <Badge tone={p.configured ? 'green' : 'amber'}>{p.configured ? 'configured' : 'incomplete'}</Badge>
          <Badge tone={p.enabled ? 'blue' : 'gray'}>{p.enabled ? 'enabled' : 'disabled'}</Badge>
        </span>
      )}
    >
      {!p.configured && p.missing?.length > 0 && <p className="mb-3 break-words text-xs text-amber-700">Missing: {p.missing.map((m) => LABELS[m] || m).join(', ')}</p>}
      {p.secretsError && <p role="alert" className="mb-3 rounded-lg bg-danger-50 p-2 text-xs text-danger-700">Stored secrets cannot be decrypted ({p.secretsError}). Re-enter them, or restore the master key file.</p>}
      <form className="space-y-3" onSubmit={onSubmit}>
        <label className="flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" checked={enabled} disabled={!canEdit} onChange={(e) => setEnabled(e.target.checked)} /> Enabled
        </label>
        <div className="grid gap-3 sm:grid-cols-2">
          {(p.settingFields || []).map((k) => (
            <Field key={k} label={LABELS[k] || k}>
              <input className={inputCls} value={settings[k] ?? ''} disabled={!canEdit} onChange={(e) => setSettings((s) => ({ ...s, [k]: e.target.value }))} aria-label={LABELS[k] || k} />
            </Field>
          ))}
          {(p.secretFields || []).map((k) => (
            <SecretInput
              key={k}
              name={k}
              stored={p.secrets?.[k]}
              value={secrets[k]}
              disabled={!canEdit}
              onChange={(v) => setSecrets((s) => ({ ...s, [k]: v }))}
              onRemove={() => submit({ provider: p.provider, secrets: { [k]: '' } })}
            />
          ))}
        </div>
        {canEdit && <Button type="submit" loading={saving}>Save</Button>}
      </form>
      {extra}
      {canEdit && (
        <div className="mt-4 flex flex-wrap items-end gap-2 border-t border-line pt-3">
          {TEST_HINT[group] && (
            <Field label="Send test to" className="min-w-[220px] flex-1">
              <input className={inputCls} value={to} placeholder={TEST_HINT[group]} onChange={(e) => setTo(e.target.value)} aria-label="Send test to" />
            </Field>
          )}
          <Button variant="secondary" loading={test.isPending} onClick={() => test.mutate({ provider: p.provider, ...(to ? { to } : {}) })}>
            <Send size={14} aria-hidden="true" /> Test connection
          </Button>
        </div>
      )}
      {dialog}
    </Card>
  );
}

function CopyField({ label, value }) {
  const notify = useNotify();
  return (
    <Field label={label}>
      <div className="flex gap-2">
        <input className={inputCls} readOnly value={value || ''} aria-label={label} onFocus={(e) => e.target.select()} />
        <Button
          variant="secondary"
          aria-label={`Copy ${label}`}
          onClick={async () => {
            try { await navigator.clipboard.writeText(value || ''); notify.success('Copied'); } catch { notify.error('Copy failed — select the text and copy it'); }
          }}
        >
          <Copy size={14} aria-hidden="true" />
        </Button>
      </div>
    </Field>
  );
}

function PaymentsTab({ data, canEdit }) {
  const rz = data.payments.razorpay;
  const [rotateOpen, setRotateOpen] = useState(false);
  const [newSecret, setNewSecret] = useState(null);
  const rotate = usePlatformMutation(({ reason, mfaCode }) => api.post('/platform/settings/payments/webhook-secret/rotate', { confirm: true, reason, ...(mfaCode ? { mfaCode } : {}) }), {
    success: 'Webhook secret rotated', onSuccess: (d) => setNewSecret(d?.webhookSecret || null),
  });
  const wh = rz.webhook || {};
  const webhookPanel = (
    <div className="mt-4 space-y-3 border-t border-line pt-3">
      <h4 className="text-sm font-semibold text-ink">Webhook</h4>
      <CopyField label="Webhook URL (add this in Razorpay Dashboard → Webhooks)" value={rz.webhookUrl} />
      <p className="text-xs text-ink-muted">Events to tick: {(rz.events || []).join(', ')}</p>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span>Secret:</span>
        <Badge tone={rz.gateway?.webhookConfigured ? 'green' : 'amber'}>{rz.gateway?.webhookConfigured ? 'set' : 'not set'}</Badge>
        <span className="text-ink-muted">Last delivery:</span>
        {wh.lastAt ? (
          <>
            <Badge tone={wh.lastStatus === 'ok' ? 'green' : 'red'}>{wh.lastStatus}</Badge>
            <span className="text-xs text-ink-muted">{wh.lastEvent} · {formatWhen(wh.lastAt)}{wh.lastError ? ` — ${wh.lastError}` : ''}</span>
          </>
        ) : <span className="text-xs text-ink-muted">none received yet</span>}
      </div>
      {canEdit && <Button variant="secondary" onClick={() => setRotateOpen(true)}><RefreshCw size={14} aria-hidden="true" /> Generate new webhook secret</Button>}
      {newSecret && <OneTimeSecret label="New webhook secret" value={newSecret} note="Paste it into Razorpay → Webhooks now. It is shown only once; deliveries signed with the old secret are rejected from now on." />}
      <PrivilegedActionDialog
        open={rotateOpen}
        title="Rotate webhook secret"
        tone="primary"
        confirmLabel="Rotate"
        message="Razorpay will keep signing with the old secret until you paste the new one into its dashboard; deliveries fail in between."
        onClose={() => setRotateOpen(false)}
        onConfirm={(v) => rotate.mutateAsync(v)}
      />
    </div>
  );
  return (
    <div className="space-y-4">
      <p className="text-sm text-ink-muted">
        Gateway: <Badge tone={rz.gateway?.configured && rz.gateway?.enabled ? 'green' : 'amber'}>{rz.gateway?.configured ? (rz.gateway?.enabled ? `live in ${rz.gateway.mode} mode` : 'disabled') : 'not configured'}</Badge>
        {' '}Changes apply to the very next checkout and refund — no restart.
      </p>
      <ProviderForm key={rz.updatedAt || 'rz'} group="payments" p={rz} canEdit={canEdit} extra={webhookPanel} />
    </div>
  );
}

function ProvidersTab({ group, data, canEdit }) {
  const entries = Object.values(data[group] || {});
  return (
    <div className="grid gap-4 xl:grid-cols-2">
      {entries.map((p) => <ProviderForm key={`${p.provider}:${p.updatedAt || ''}`} group={group} p={p} canEdit={canEdit} />)}
    </div>
  );
}

/** Billing identity, costs and infrastructure: typed fields from the registry's `groups[].fields`. */
export function ValuesForm({ group, fields, values, sources, canEdit, children, extraBody }) {
  const [form, setForm] = useState(() => Object.fromEntries(fields.map((f) => [f.key, f.type === 'origins' ? (values[f.key] || []).join('\n') : (values[f.key] ?? '')])));
  const { submit, saving, dialog } = useRegistrySave(group);
  const onSubmit = (e) => {
    e.preventDefault();
    const out = {};
    for (const f of fields) {
      const v = form[f.key];
      if (f.type === 'origins') out[f.key] = String(v || '').split(/[\s,]+/).filter(Boolean);
      else if (f.type === 'number') out[f.key] = v === '' ? null : Number(v);
      else if (f.type === 'boolean') out[f.key] = Boolean(v);
      else out[f.key] = v === '' ? null : v;
    }
    submit({ values: out, ...(extraBody?.() || {}) });
  };
  return (
    <form className="space-y-3" onSubmit={onSubmit}>
      <div className="grid gap-3 sm:grid-cols-2">
        {fields.map((f) => {
          const hint = sources?.[f.key] ? <>Source: <SourceBadge source={sources[f.key]} /></> : undefined;
          if (f.type === 'boolean') {
            return (
              <label key={f.key} className="flex items-center gap-2 text-sm font-medium">
                <input type="checkbox" checked={Boolean(form[f.key])} disabled={!canEdit} onChange={(e) => setForm((s) => ({ ...s, [f.key]: e.target.checked }))} /> {f.label}
              </label>
            );
          }
          return (
            <Field key={f.key} label={f.label} hint={hint} className={f.type === 'textarea' || f.type === 'origins' ? 'sm:col-span-2' : ''}>
              {f.type === 'textarea' || f.type === 'origins' ? (
                <textarea className={inputCls} rows={f.type === 'origins' ? 3 : 2} disabled={!canEdit} value={form[f.key]} placeholder={f.type === 'origins' ? 'https://admin.example.com (one per line)' : ''} onChange={(e) => setForm((s) => ({ ...s, [f.key]: e.target.value }))} aria-label={f.label} />
              ) : (
                <input className={inputCls} type={f.type === 'number' ? 'number' : 'text'} step="any" min={f.min} max={f.max} disabled={!canEdit} value={form[f.key]} onChange={(e) => setForm((s) => ({ ...s, [f.key]: e.target.value }))} aria-label={f.label} />
              )}
            </Field>
          );
        })}
      </div>
      {children}
      {canEdit && <Button type="submit" loading={saving}>Save</Button>}
      {dialog}
    </form>
  );
}

function InfrastructureTab({ data, groupDef, canEdit }) {
  const infra = data.infrastructure;
  const [redisUrl, setRedisUrl] = useState('');
  const [force, setForce] = useState(false);
  const removeRedis = useRegistrySave('infrastructure');
  const test =usePlatformMutation((body) => api.post('/platform/settings/registry/infrastructure/test', body), { success: (d) => d?.message || `Redis: ${d?.status}` });
  const tone = infra.redis?.status === 'connected' ? 'green' : infra.redis?.status === 'disabled' ? 'gray' : 'amber';
  return (
    <ValuesForm
      key={JSON.stringify(infra.values)}
      group="infrastructure"
      fields={groupDef.fields}
      values={infra.values}
      sources={infra.sources}
      canEdit={canEdit}
      extraBody={() => ({ ...(redisUrl !== '' ? { secrets: { redisUrl } } : {}), ...(force ? { force: true } : {}) })}
    >
      <div className="space-y-2 rounded-lg border border-line p-3">
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="font-semibold">Redis</span>
          <Badge tone={tone}>{infra.redis?.status || 'unknown'}</Badge>
          <SourceBadge source={infra.redisUrlSource} />
          <code className="break-all text-xs text-ink-muted">{infra.redis?.url || '—'}</code>
          {infra.redis?.fallback && <span className="text-xs text-amber-700">Running on the in-memory fallback (single server only).</span>}
        </div>
        {infra.redis?.error && <p className="text-xs text-danger-700">{infra.redis.error}</p>}
        <SecretInput name="redisUrl" stored={infra.secrets?.redisUrl} value={redisUrl} disabled={!canEdit} onChange={setRedisUrl} onRemove={() => removeRedis.submit({ secrets: { redisUrl: '' } })} />
        {canEdit && (
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="secondary" loading={test.isPending} onClick={() => test.mutate(redisUrl ? { redisUrl } : {})}><PlugZap size={14} aria-hidden="true" /> Test Redis</Button>
            <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={force} onChange={(e) => setForce(e.target.checked)} /> Save even if unreachable (falls back to in-memory)</label>
          </div>
        )}
        {infra.secrets?.redisUrl && <p className="text-xs text-ink-muted">Removing the stored URL goes back to the server's REDIS_URL.</p>}
        {removeRedis.dialog}
      </div>
      <p className="text-xs text-ink-muted">
        Allowed by the server environment: {(infra.envCorsOrigins || []).join(', ') || 'none'}. Extra origins above are added at runtime; “*” is never accepted.
      </p>
    </ValuesForm>
  );
}

function SecurityTab({ data, canEdit }) {
  const key = data.security || {};
  const [open, setOpen] = useState(false);
  const status = usePlatformQuery(['settings-security-key'], '/platform/settings/security-key');
  const rotate = usePlatformMutation(({ reason, mfaCode }) => api.post('/platform/settings/security-key/rotate', { confirm: true, reason, ...(mfaCode ? { mfaCode } : {}) }), {
    success: (d) => `Master key rotated — ${d?.reencrypted ?? 0} record(s) re-encrypted`,
  });
  return (
    <div className="space-y-3">
      <dl className="grid gap-3 text-sm sm:grid-cols-2">
        <div><dt className="text-ink-muted">Fingerprint</dt><dd className="font-mono">{key.fingerprint || '—'}</dd></div>
        <div><dt className="text-ink-muted">Key ID</dt><dd className="font-mono">{key.kid || '—'}</dd></div>
        <div><dt className="text-ink-muted">Source</dt><dd><SourceBadge source={key.source === 'file' ? 'console' : key.source?.startsWith('env') ? 'env' : key.source} /> <span className="text-xs text-ink-muted">{key.source}</span></dd></div>
        <div><dt className="text-ink-muted">Key file</dt><dd className="break-all font-mono text-xs">{key.keyFile || '—'}</dd></div>
        <div><dt className="text-ink-muted">Older keys kept for decryption</dt><dd>{key.previousKeys ?? 0}</dd></div>
        <div><dt className="text-ink-muted">Last rotated</dt><dd>{formatWhen(key.rotatedAt)}</dd></div>
        <div><dt className="text-ink-muted">Records not on the current key</dt><dd>{status.data?.staleRecords ?? '—'}</dd></div>
      </dl>
      <p className="text-xs text-ink-muted">
        The master key encrypts every stored credential. It is generated automatically into a private file on the server (never in git, never shown here).
        With more than one server, they must share this file.
      </p>
      {canEdit && <Button variant="danger" onClick={() => setOpen(true)}><ShieldCheck size={14} aria-hidden="true" /> Rotate master key</Button>}
      <PrivilegedActionDialog
        open={open}
        title="Rotate master encryption key"
        confirmLabel="Rotate and re-encrypt"
        message="A new key is generated and every stored credential is re-encrypted in one transaction. Older keys are kept so backups still decrypt."
        onClose={() => setOpen(false)}
        onConfirm={(v) => rotate.mutateAsync(v)}
      />
    </div>
  );
}

export function IntegrationsPage() {
  const [search, setSearch] = useSearchParams();
  const tab = INTEGRATION_TABS.some((t) => t.key === search.get('tab')) ? search.get('tab') : 'payments';
  const { can } = usePlatformAccess();
  const query = usePlatformQuery(['settings-registry'], '/platform/settings/registry');
  const canEdit = (group) => canAny(can, ...(GROUP_PERMS[group] || []));
  const groupDef = (key) => query.data?.groups?.find((g) => g.key === key) || { fields: [] };
  return (
    <div>
      <ConsoleHeader
        theme="violet"
        icon={PlugZap}
        title="Settings & Integrations"
        subtitle="Every key and platform setting in one place. Saved here, applied instantly — no server restart, no .env edits."
        crumbs={[{ label: 'Home', to: '/app' }, { label: 'Settings & Integrations' }]}
      />
      {query.isLoading ? <Spinner /> : query.error ? <ErrorState error={query.error} onRetry={() => query.refetch()} /> : (
        <Tabs tabs={INTEGRATION_TABS} value={tab} onChange={(key) => setSearch({ tab: key }, { replace: true })} className="mb-4">
          {(active) => (
            <div>
              {active === 'payments' && <PaymentsTab data={query.data} canEdit={canEdit('payments')} />}
              {['email', 'sms', 'whatsapp', 'push'].includes(active) && <ProvidersTab group={active} data={query.data} canEdit={canEdit(active)} />}
              {(active === 'billing' || active === 'costs') && (
                <Card>
                  <ValuesForm key={`${active}:${JSON.stringify(query.data[active].values)}`} group={active} fields={groupDef(active).fields} values={query.data[active].values} canEdit={canEdit(active)} />
                </Card>
              )}
              {active === 'infrastructure' && <Card><InfrastructureTab data={query.data} groupDef={groupDef('infrastructure')} canEdit={canEdit('infrastructure')} /></Card>}
              {active === 'security' && <Card><SecurityTab data={query.data} canEdit={canEdit('security')} /></Card>}
            </div>
          )}
        </Tabs>
      )}
    </div>
  );
}
