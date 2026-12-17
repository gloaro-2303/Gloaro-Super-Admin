import { Badge } from '../../../components/ui';
import { Field, inputCls } from '../components';

/*
 * E3 — Integrations Marketplace: shared pieces for the Super Admin catalogue manager and the
 * school Integrations page. Config forms are rendered from the catalogue entry's config schema,
 * so a new field added by the Super Admin shows up without a frontend change.
 */

export const STATUS_TONE = { available: 'green', beta: 'blue', coming_soon: 'gray', disabled: 'red' };
export const STATUS_LABEL = { available: 'Available', beta: 'Beta', coming_soon: 'Coming soon', disabled: 'Disabled' };
export const DELIVERY_TONE = { succeeded: 'green', pending: 'blue', sending: 'blue', failed: 'amber', dead: 'red' };

export function StatusBadge({ status }) {
  return <Badge tone={STATUS_TONE[status] || 'gray'}>{STATUS_LABEL[status] || status}</Badge>;
}

const emptyFor = (field) => (field.type === 'boolean' ? false : '');

/** Form state from a schema + stored values. Secret inputs always start blank (blank = keep). */
export function initialValues(fields = [], settings = {}) {
  const values = {};
  for (const field of fields) {
    if (field.secret) { values[field.key] = ''; continue; }
    const stored = settings?.[field.key];
    values[field.key] = stored ?? field.default ?? emptyFor(field);
  }
  return values;
}

/**
 * Form state → API body. Numbers are coerced, blank optional text becomes null, secret fields are
 * sent only when typed (blank keeps the stored value) or explicitly cleared (null).
 */
export function configPayload(fields = [], values = {}, clear = {}) {
  const body = {};
  for (const field of fields) {
    const raw = values[field.key];
    if (field.secret) {
      if (clear[field.key]) body[field.key] = null;
      else if (typeof raw === 'string' && raw.trim()) body[field.key] = raw.trim();
      continue;
    }
    if (field.type === 'boolean') { body[field.key] = Boolean(raw); continue; }
    if (raw === '' || raw === undefined || raw === null) { body[field.key] = null; continue; }
    if (field.type === 'number') { body[field.key] = Number(raw); continue; }
    body[field.key] = typeof raw === 'string' ? raw.trim() : raw;
  }
  return body;
}

/** Missing required fields (secrets count as present when already stored). */
export function missingRequired(fields = [], values = {}, secrets = {}, clear = {}) {
  return fields.filter((field) => {
    if (!field.required) return false;
    if (field.secret) return clear[field.key] || (!secrets?.[field.key]?.set && !String(values[field.key] || '').trim());
    const v = values[field.key];
    return v === '' || v === null || v === undefined;
  }).map((field) => field.label || field.key);
}

const optionsOf = (field) => (field.options || []).map((o) => (typeof o === 'object' ? o : { value: o, label: o }));

/** Inputs for a config schema. `secrets` = { key: { set, hint } } from the API (masked). */
export function DynamicFields({ fields = [], values, onChange, secrets = {}, clear = {}, onClear, disabled, idPrefix = 'cfg' }) {
  const set = (key, value) => onChange({ ...values, [key]: value });
  if (!fields.length) return <p className="text-sm text-ink-muted">This integration has no settings.</p>;
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {fields.map((field) => {
        const id = `${idPrefix}-${field.key}`;
        const common = { id, disabled, className: inputCls, 'aria-label': field.label || field.key };
        let input;
        if (field.type === 'boolean') {
          input = (
            <label className="flex items-center gap-2 text-sm text-ink-body">
              <input id={id} type="checkbox" disabled={disabled} checked={Boolean(values[field.key])} onChange={(e) => set(field.key, e.target.checked)} />
              {field.help || 'Enabled'}
            </label>
          );
        } else if (field.type === 'select') {
          input = (
            <select {...common} value={values[field.key] ?? ''} onChange={(e) => set(field.key, e.target.value)}>
              {!field.required && <option value="">—</option>}
              {optionsOf(field).map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
            </select>
          );
        } else if (field.type === 'textarea') {
          input = <textarea {...common} rows={3} value={values[field.key] ?? ''} placeholder={field.placeholder} onChange={(e) => set(field.key, e.target.value)} />;
        } else if (field.secret) {
          const stored = secrets?.[field.key];
          input = (
            <div className="space-y-1">
              <input
                {...common}
                type="password"
                autoComplete="new-password"
                value={values[field.key] ?? ''}
                disabled={disabled || clear[field.key]}
                placeholder={stored?.set ? `Saved (${stored.hint || '••••'}) — leave blank to keep` : field.placeholder || 'Not set'}
                onChange={(e) => set(field.key, e.target.value)}
              />
              {stored?.set && onClear && !field.required && (
                <label className="flex items-center gap-2 text-xs text-ink-muted">
                  <input type="checkbox" checked={Boolean(clear[field.key])} onChange={(e) => onClear({ ...clear, [field.key]: e.target.checked })} /> Remove the saved value
                </label>
              )}
            </div>
          );
        } else {
          const type = { number: 'number', email: 'email', url: 'url' }[field.type] || 'text';
          input = <input {...common} type={type} min={field.min} max={field.max} value={values[field.key] ?? ''} placeholder={field.placeholder} onChange={(e) => set(field.key, e.target.value)} />;
        }
        return (
          <Field key={field.key} label={field.label || field.key} hint={field.type === 'boolean' ? undefined : field.help} required={field.required} className={field.type === 'textarea' ? 'sm:col-span-2' : undefined}>
            {input}
          </Field>
        );
      })}
    </div>
  );
}

/** Download a blob response as a file. */
export function saveBlob(data, filename, type) {
  const blob = data instanceof Blob ? data : new Blob([data], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = filename;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
