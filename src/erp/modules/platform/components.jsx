import { useEffect, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Copy, KeyRound, ShieldAlert } from 'lucide-react';
import { api, errorMessage } from '../../api';
import {
  Badge, Button, Modal, cx, inputClasses, useNotify,
} from '../../components/ui';
import {
  LEVEL_STYLE, PLATFORM, RANGE_OPTIONS, errorCode, percentOf, utilizationLevel,
} from './lib';

/*
 * Shared Super Admin building blocks (B4). Pages compose these; nothing here holds data of its own.
 */

/** Labelled plain input used by the console forms (keeps forms free of react-hook-form plumbing). */
export function Field({ label, hint, required, className, children }) {
  return (
    <label className={cx('block text-sm', className)}>
      <span className="mb-1 block font-medium text-ink-body">
        {label}{required && <span className="text-danger"> *</span>}
      </span>
      {children}
      {hint && <span className="mt-1 block text-xs text-ink-muted">{hint}</span>}
    </label>
  );
}

export const inputCls = inputClasses(false);

/**
 * Mutation helper: toast on success/error and refresh every platform query.
 * `request(vars)` returns the axios promise.
 */
export function usePlatformMutation(request, { success, onSuccess, onError, invalidate = true } = {}) {
  const notify = useNotify();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (vars) => (await request(vars)).data,
    onSuccess: (data, vars) => {
      if (success) notify.success(typeof success === 'function' ? success(data, vars) : success);
      if (invalidate) {
        queryClient.invalidateQueries({ queryKey: [PLATFORM] });
        queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      }
      onSuccess?.(data, vars);
    },
    onError: (error, vars) => {
      if (onError?.(error, vars) === true) return;
      notify.error(errorMessage(error));
    },
  });
}

/**
 * Confirmation for privileged actions (suspend, block, delete, admin reset, price or role change).
 * The API requires `confirm: true` + a non-empty `reason`, and `mfaCode` when the actor has MFA (§9).
 * `typeToConfirm` (e.g. the school code) must be typed exactly before the button enables.
 * `onConfirm({ reason, mfaCode, typed })` must return a promise; MFA_REQUIRED / MFA_INVALID reopen
 * the dialog with the code field instead of closing.
 */
export function PrivilegedActionDialog({
  open, title, message, confirmLabel = 'Confirm', tone = 'danger', typeToConfirm, onConfirm, onClose,
  requireReason = true, children,
}) {
  const [reason, setReason] = useState('');
  const [typed, setTyped] = useState('');
  const [mfaCode, setMfaCode] = useState('');
  const [needsMfa, setNeedsMfa] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (open) {
      setReason(''); setTyped(''); setMfaCode(''); setNeedsMfa(false); setError('');
    }
  }, [open]);

  const typedOk = !typeToConfirm || typed.trim() === String(typeToConfirm);
  const reasonOk = !requireReason || reason.trim().length > 0;
  const mfaOk = !needsMfa || /^\d{6}$/.test(mfaCode.trim());

  const submit = async () => {
    setBusy(true);
    setError('');
    try {
      await onConfirm({ reason: reason.trim(), mfaCode: needsMfa ? mfaCode.trim() : undefined, typed: typed.trim() });
      onClose();
    } catch (err) {
      const code = errorCode(err);
      if (code === 'MFA_REQUIRED' || code === 'MFA_INVALID') {
        setNeedsMfa(true);
        setError(code === 'MFA_INVALID' ? 'That code is not valid. Try the current code.' : 'Enter the 6-digit code from your authenticator app.');
      } else {
        setError(errorMessage(err));
      }
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      title={title}
      size="sm"
      onClose={onClose}
      dismissible={!busy}
      footer={(
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button
            variant={tone === 'danger' ? 'danger' : 'primary'}
            onClick={submit}
            loading={busy}
            disabled={!typedOk || !reasonOk || !mfaOk}
          >
            {confirmLabel}
          </Button>
        </>
      )}
    >
      <div className="space-y-3">
        {message && (
          <p className="flex gap-2 rounded-lg bg-warning-50 p-3 text-sm text-warning-700">
            <ShieldAlert size={16} className="mt-0.5 shrink-0" aria-hidden="true" />
            <span>{message}</span>
          </p>
        )}
        {children}
        {requireReason && (
          <Field label="Reason" required hint="Recorded in the audit log with your name and IP address.">
            <textarea className={inputCls} rows={2} value={reason} onChange={(e) => setReason(e.target.value)} aria-label="Reason" />
          </Field>
        )}
        {typeToConfirm && (
          <Field label={<>Type <code className="rounded bg-surface-sunken px-1">{typeToConfirm}</code> to confirm</>} required>
            <input className={inputCls} value={typed} onChange={(e) => setTyped(e.target.value)} aria-label="Type to confirm" autoComplete="off" />
          </Field>
        )}
        {needsMfa && (
          <Field label="Authenticator code" required>
            <input className={inputCls} inputMode="numeric" maxLength={6} value={mfaCode} onChange={(e) => setMfaCode(e.target.value.replace(/\D/g, ''))} aria-label="Authenticator code" autoComplete="one-time-code" />
          </Field>
        )}
        {error && <p role="alert" className="text-sm text-danger-700">{error}</p>}
      </div>
    </Modal>
  );
}

/** Used / limit bar with the §7 utilization bands. `limit` null = unlimited. */
export function UtilizationBar({ label, used = 0, limit, level: forcedLevel, compact = false }) {
  const level = forcedLevel || utilizationLevel(used, limit);
  const style = LEVEL_STYLE[level] || LEVEL_STYLE.normal;
  const percent = percentOf(used, limit);
  return (
    <div className="min-w-0" data-level={level}>
      <div className="mb-1 flex items-center justify-between gap-2 text-xs">
        {label && <span className="font-medium text-ink-body">{label}</span>}
        <span className={cx('tabular-nums', limit ? style.text : 'text-ink-muted')}>
          {Number(used).toLocaleString('en-IN')} / {limit ? Number(limit).toLocaleString('en-IN') : '∞'}
          {percent !== null && !compact && ` (${percent}%)`}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-surface-sunken" role="progressbar" aria-valuenow={percent ?? 0} aria-valuemin={0} aria-valuemax={100} aria-label={label || 'Utilization'}>
        <div className={cx('h-full rounded-full transition-all', limit ? style.bar : 'bg-ink-faint/40')} style={{ width: `${limit ? Math.min(100, percent) : 100}%` }} />
      </div>
      {!compact && limit ? <p className={cx('mt-1 text-[11px]', style.text)}>{style.label}</p> : null}
    </div>
  );
}

/** Range picker (§1 date filters). value = { range, from, to }. */
export function DateRangeFilter({ value, onChange, className }) {
  const current = value || { range: '30d' };
  return (
    <div className={cx('flex flex-wrap items-end gap-2', className)}>
      <label className="text-xs">
        <span className="mb-1 block font-medium text-ink-muted">Period</span>
        <select className={cx(inputCls, 'py-2')} value={current.range} onChange={(e) => onChange({ ...current, range: e.target.value })} aria-label="Period">
          {RANGE_OPTIONS.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </label>
      {current.range === 'custom' && (
        <>
          <label className="text-xs">
            <span className="mb-1 block font-medium text-ink-muted">From</span>
            <input type="date" className={cx(inputCls, 'py-2')} value={current.from || ''} max={current.to || undefined} onChange={(e) => onChange({ ...current, from: e.target.value })} aria-label="From date" />
          </label>
          <label className="text-xs">
            <span className="mb-1 block font-medium text-ink-muted">To</span>
            <input type="date" className={cx(inputCls, 'py-2')} value={current.to || ''} min={current.from || undefined} onChange={(e) => onChange({ ...current, to: e.target.value })} aria-label="To date" />
          </label>
        </>
      )}
    </div>
  );
}

/** A secret the API returns exactly once (temporary password, MFA secret, recovery codes). */
export function OneTimeSecret({ label = 'Temporary password', value, note = 'This is shown only once. Copy it now and share it securely.' }) {
  const notify = useNotify();
  if (!value) return null;
  const text = Array.isArray(value) ? value.join('\n') : String(value);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      notify.success('Copied');
    } catch {
      notify.error('Copy failed — select the text and copy it manually.');
    }
  };
  return (
    <div className="rounded-xl border border-warning/40 bg-warning-50 p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-sm font-semibold text-warning-700"><KeyRound size={15} aria-hidden="true" /> {label}</span>
        <Button size="sm" variant="secondary" onClick={copy}><Copy size={14} /> Copy</Button>
      </div>
      <pre className="whitespace-pre-wrap break-all rounded-lg bg-white p-3 font-mono text-sm text-ink-strong" data-testid="one-time-secret">{text}</pre>
      <p className="mt-2 text-xs text-warning-700">{note}</p>
    </div>
  );
}

/* ------------------------------------------------------------------ module permission matrix -- */

/** How a resolved module (resolveSchoolModules row) is displayed: inherited from the plan or customised. */
export function moduleState(mod) {
  if (!mod) return { kind: 'unknown', label: 'Unknown', tone: 'gray', customised: false };
  if (mod.isCore) return { kind: 'core', label: 'Core (always on)', tone: 'blue', customised: false };
  if (mod.source === 'inactive' || mod.isActive === false) return { kind: 'inactive', label: 'Inactive in catalogue', tone: 'gray', customised: false };
  if (mod.override) {
    return mod.override.enabled
      ? { kind: 'override-on', label: 'Customised: enabled', tone: 'purple', customised: true }
      : { kind: 'override-off', label: 'Customised: disabled', tone: 'red', customised: true };
  }
  if (mod.source === 'dependency-off') return { kind: 'dependency-off', label: 'Off (dependency disabled)', tone: 'amber', customised: false };
  if (mod.source === 'no-plan') return { kind: 'no-plan', label: 'No plan (unrestricted)', tone: 'gray', customised: false };
  return mod.enabled
    ? { kind: 'inherited-on', label: 'Inherited: in plan', tone: 'green', customised: false }
    : { kind: 'inherited-off', label: 'Inherited: not in plan', tone: 'gray', customised: false };
}

/** Next override mode when the admin flips a module: matching the plan again means "inherit". */
export function toggleMode(mod) {
  const wantOn = !mod.enabled;
  const planDefault = Boolean(mod.inPlan);
  return wantOn === planDefault ? 'inherit' : (wantOn ? 'on' : 'off');
}

const MODES = [
  { value: 'inherit', label: 'Plan default' },
  { value: 'on', label: 'Force on' },
  { value: 'off', label: 'Force off' },
];

const currentMode = (mod) => (mod.override ? (mod.override.enabled ? 'on' : 'off') : 'inherit');

const channelValue = (v) => (v === true ? 'on' : v === false ? 'off' : 'inherit');
const channelParse = (v) => (v === 'on' ? true : v === 'off' ? false : null);

/**
 * School module permission matrix: one row per module, grouped by category, with the plan default,
 * the override (inherit / on / off), web + mobile channel switches and the effective result.
 * `onChange(changes)` receives the PATCH /platform/schools/:id/modules `changes` array.
 */
export function ModuleMatrix({ modules = [], onChange, busy, readOnly }) {
  const [filter, setFilter] = useState('all');
  const groups = {};
  for (const mod of modules) {
    const state = moduleState(mod);
    if (filter === 'customised' && !state.customised) continue;
    if (filter === 'enabled' && !mod.enabled) continue;
    if (filter === 'disabled' && mod.enabled) continue;
    (groups[mod.category || 'General'] ||= []).push(mod);
  }
  const customisedCount = modules.filter((m) => moduleState(m).customised).length;

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center gap-2 text-xs">
        {['all', 'enabled', 'disabled', 'customised'].map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={cx('rounded-full border px-3 py-1 capitalize', filter === f ? 'border-primary bg-primary text-white' : 'border-line bg-white text-ink-soft hover:border-primary')}
          >
            {f}{f === 'customised' ? ` (${customisedCount})` : ''}
          </button>
        ))}
      </div>
      {Object.keys(groups).length === 0 && <p className="py-6 text-center text-sm text-ink-muted">No modules match this filter.</p>}
      {Object.entries(groups).map(([category, rows]) => (
        <div key={category} className="mb-4 overflow-x-auto rounded-xl border border-line">
          <table className="w-full min-w-[720px] text-sm">
            <caption className="bg-surface-subtle px-3 py-2 text-left text-xs font-semibold uppercase tracking-wide text-ink-muted">{category}</caption>
            <thead>
              <tr className="border-b border-line text-left text-xs text-ink-muted">
                <th className="px-3 py-2 font-medium">Module</th>
                <th className="px-3 py-2 font-medium">Plan default</th>
                <th className="px-3 py-2 font-medium">School setting</th>
                <th className="px-3 py-2 font-medium">Web</th>
                <th className="px-3 py-2 font-medium">Mobile</th>
                <th className="px-3 py-2 font-medium">Effective</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((mod) => {
                const state = moduleState(mod);
                const locked = readOnly || mod.isCore || busy;
                return (
                  <tr key={mod.key} className={cx('border-b border-line last:border-0', state.customised && 'bg-violet-50/50')} data-testid={`module-row-${mod.key}`} data-state={state.kind}>
                    <td className="px-3 py-2">
                      <p className="font-medium text-ink-strong">{mod.name}</p>
                      <p className="text-xs text-ink-muted">{mod.key}{mod.dependencies?.length ? ` · needs ${mod.dependencies.join(', ')}` : ''}</p>
                    </td>
                    <td className="px-3 py-2">{mod.isCore ? <Badge tone="blue">Core</Badge> : mod.inPlan ? <Badge tone="green">Included</Badge> : <Badge tone="gray">Not included</Badge>}</td>
                    <td className="px-3 py-2">
                      <select
                        className={cx(inputCls, 'py-1.5 text-xs')}
                        value={currentMode(mod)}
                        disabled={locked}
                        aria-label={`${mod.name} setting`}
                        onChange={(e) => onChange([{ key: mod.key, mode: e.target.value }])}
                      >
                        {MODES.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
                      </select>
                    </td>
                    {['webEnabled', 'mobileEnabled'].map((field) => (
                      <td key={field} className="px-3 py-2">
                        <select
                          className={cx(inputCls, 'py-1.5 text-xs')}
                          value={channelValue(mod.override?.[field])}
                          disabled={locked || !mod.enabled}
                          aria-label={`${mod.name} ${field === 'webEnabled' ? 'web' : 'mobile'} access`}
                          onChange={(e) => onChange([{ key: mod.key, mode: currentMode(mod), [field]: channelParse(e.target.value) }])}
                        >
                          <option value="inherit">Default</option>
                          <option value="on">On</option>
                          <option value="off">Off</option>
                        </select>
                      </td>
                    ))}
                    <td className="px-3 py-2">
                      <div className="flex flex-col gap-1">
                        <Badge tone={state.tone}>{state.label}</Badge>
                        {mod.enabled && (
                          <span className="text-[11px] text-ink-muted">
                            {mod.web ? 'Web ✓' : 'Web ✕'} · {mod.mobile ? 'Mobile ✓' : 'Mobile ✕'}
                          </span>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ))}
    </div>
  );
}

/** Small key/value grid for detail panels. */
export function InfoGrid({ items, className }) {
  return (
    <dl className={cx('grid gap-x-6 gap-y-3 sm:grid-cols-2 lg:grid-cols-3', className)}>
      {items.filter(Boolean).map(([label, value]) => (
        <div key={label} className="min-w-0">
          <dt className="text-xs text-ink-muted">{label}</dt>
          <dd className="break-words text-sm font-medium text-ink-strong">{value ?? '—'}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Thin wrapper so privileged endpoints always send confirm + reason (+ mfaCode). */
export const privileged = (url, extra = {}) => ({ reason, mfaCode }) => api.post(url, {
  ...extra, reason, confirm: true, ...(mfaCode ? { mfaCode } : {}),
});
