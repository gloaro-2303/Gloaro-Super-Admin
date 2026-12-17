import { createContext, useContext, useEffect, useId, useMemo, useRef, useState } from 'react';
import { Controller, FormProvider, useForm, useFormContext } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Check, ChevronDown, Search, Upload, X } from 'lucide-react';
import { cx } from './cx';

/*
 * Form field set built on react-hook-form + zod.
 *
 *   <Form schema={schema} defaultValues={{ name: '' }} onSubmit={save}>
 *     <TextInput name="name" label="Name" required />
 *     <Select name="classId" label="Class" loadOptions={fetchClasses} />
 *     <FormActions><Button type="submit">Save</Button></FormActions>
 *   </Form>
 *
 * Every field reads the surrounding form through useFormContext, so `name`
 * is the only wiring needed. Validation messages come from the zod schema.
 */

export const inputClasses = (invalid) => cx(
  'block w-full rounded-btn border bg-white px-3 py-2.5 text-sm text-ink outline-none transition placeholder:text-ink-faint',
  'focus:border-primary focus:ring-2 focus:ring-primary-100 disabled:cursor-not-allowed disabled:bg-surface-sunken disabled:text-ink-muted',
  invalid ? 'border-danger focus:border-danger focus:ring-danger-50' : 'border-line',
);

/** Reads a nested error ("guardian.phone") from react-hook-form state. */
function errorAt(errors, name) {
  const found = name.split('.').reduce((node, key) => (node ? node[key] : undefined), errors);
  return found?.message ? String(found.message) : found?.root?.message || '';
}

function useField(name) {
  const ctx = useFormContext();
  if (!ctx) throw new Error(`Form field "${name}" must be rendered inside <Form>.`);
  return { ...ctx, error: errorAt(ctx.formState.errors, name) };
}

const FieldIds = createContext(null);

/**
 * Label + control + hint + error wrapper. `children` receives the id/aria
 * props to spread onto the control (or read them from useFieldIds()).
 */
export function FormField({ label, hint, error, required, className, id: forcedId, as: Tag = 'div', children }) {
  const auto = useId();
  const id = forcedId || auto;
  const ids = useMemo(() => ({
    id,
    'aria-invalid': error ? true : undefined,
    'aria-describedby': [hint && `${id}-hint`, error && `${id}-error`].filter(Boolean).join(' ') || undefined,
    'aria-required': required || undefined,
  }), [id, hint, error, required]);

  return (
    <FieldIds.Provider value={ids}>
      <Tag className={cx('space-y-1.5', className)}>
        {label && Tag !== 'fieldset' && (
          <label htmlFor={id} className="block text-sm font-medium text-ink-body">
            {label}{required && <span className="ml-0.5 text-danger" aria-hidden="true">*</span>}
          </label>
        )}
        {label && Tag === 'fieldset' && (
          <legend className="mb-1.5 block text-sm font-medium text-ink-body">
            {label}{required && <span className="ml-0.5 text-danger" aria-hidden="true">*</span>}
          </legend>
        )}
        {typeof children === 'function' ? children(ids) : children}
        {hint && !error && <p id={`${id}-hint`} className="text-xs text-ink-muted">{hint}</p>}
        {error && <p id={`${id}-error`} role="alert" className="text-xs font-medium text-danger-700">{error}</p>}
      </Tag>
    </FieldIds.Provider>
  );
}

export const useFieldIds = () => useContext(FieldIds);

/**
 * Form root. Pass a zod `schema` (optional) and `onSubmit(values, methods)`.
 * Pass `methods` from your own useForm() call instead when the parent needs
 * watch()/reset() access; useZodForm() builds those with the resolver set.
 */
export function useZodForm({ schema, ...options } = {}) {
  return useForm({ mode: 'onTouched', ...options, resolver: schema ? zodResolver(schema) : options.resolver });
}

export function Form({ schema, defaultValues, values, methods: external, onSubmit, className, children, ...rest }) {
  const internal = useZodForm({ schema, defaultValues, values });
  const methods = external || internal;
  return (
    <FormProvider {...methods}>
      <form noValidate className={cx('space-y-4', className)} onSubmit={methods.handleSubmit((data) => onSubmit?.(data, methods))} {...rest}>
        {children}
      </form>
    </FormProvider>
  );
}

export function FormActions({ className, children }) {
  return <div className={cx('flex flex-wrap items-center justify-end gap-2 pt-2', className)}>{children}</div>;
}

/** Shows `errors.root` (e.g. a server error set with setError('root', ...)). */
export function FormError() {
  const { formState } = useFormContext();
  const message = formState.errors.root?.message || formState.errors.root?.server?.message;
  if (!message) return null;
  return <div role="alert" className="rounded-btn border border-danger/30 bg-danger-50 px-3 py-2 text-sm text-danger-700">{message}</div>;
}

export function TextInput({ name, label, hint, required, className, type = 'text', ...rest }) {
  const { register, error } = useField(name);
  return (
    <FormField label={label} hint={hint} error={error} required={required} className={className}>
      {(ids) => <input type={type} className={inputClasses(error)} {...ids} {...register(name, type === 'number' ? { valueAsNumber: true } : undefined)} {...rest} />}
    </FormField>
  );
}

export function Textarea({ name, label, hint, required, className, rows = 4, ...rest }) {
  const { register, error } = useField(name);
  return (
    <FormField label={label} hint={hint} error={error} required={required} className={className}>
      {(ids) => <textarea rows={rows} className={inputClasses(error)} {...ids} {...register(name)} {...rest} />}
    </FormField>
  );
}

/** Native date input; value is the "YYYY-MM-DD" string. */
export function DatePicker(props) {
  return <TextInput type="date" {...props} />;
}

/** Native time input; value is the "HH:MM" string. */
export function TimePicker(props) {
  return <TextInput type="time" {...props} />;
}

const normalise = (list = []) => list.map((option) => (typeof option === 'object' ? option : { value: option, label: String(option) }));

/**
 * Loads options once (and again when `deps` change) from
 * `loadOptions(): Promise<Array<{value,label}>>`.
 */
export function useAsyncOptions(loadOptions, deps = []) {
  const [state, setState] = useState({ options: [], loading: Boolean(loadOptions), error: null });
  const loader = useRef(loadOptions);
  loader.current = loadOptions;
  useEffect(() => {
    if (!loader.current) return undefined;
    let alive = true;
    setState((prev) => ({ ...prev, loading: true, error: null }));
    Promise.resolve(loader.current())
      .then((options) => alive && setState({ options: normalise(options), loading: false, error: null }))
      .catch((error) => alive && setState({ options: [], loading: false, error }));
    return () => { alive = false; };
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  return state;
}

/**
 * Single select. Static `options` or async `loadOptions` (+ `deps`).
 * Values are kept as given (strings unless `valueAsNumber`).
 */
export function Select({ name, label, hint, required, className, options, loadOptions, deps, placeholder = 'Select…', valueAsNumber, ...rest }) {
  const { register, error } = useField(name);
  const remote = useAsyncOptions(loadOptions, deps);
  const list = loadOptions ? remote.options : normalise(options);
  const message = error || (remote.error ? 'Could not load options' : '');
  return (
    <FormField label={label} hint={hint} error={message} required={required} className={className}>
      {(ids) => (
        <div className="relative">
          <select
            className={cx(inputClasses(message), 'appearance-none pr-9')}
            disabled={remote.loading || rest.disabled}
            aria-busy={remote.loading || undefined}
            {...ids}
            {...register(name, valueAsNumber ? { setValueAs: (v) => (v === '' ? undefined : Number(v)) } : undefined)}
            {...rest}
          >
            <option value="">{remote.loading ? 'Loading…' : placeholder}</option>
            {list.map((option) => <option key={option.value} value={option.value} disabled={option.disabled}>{option.label}</option>)}
          </select>
          <ChevronDown size={16} aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-faint" />
        </div>
      )}
    </FormField>
  );
}

/**
 * Multi select as a searchable checkbox list with removable chips.
 * Value is an array of option values.
 */
export function MultiSelect({ name, label, hint, required, className, options, loadOptions, deps, searchable = true, maxHeight = 'max-h-48' }) {
  const { control, error } = useField(name);
  const remote = useAsyncOptions(loadOptions, deps);
  const list = loadOptions ? remote.options : normalise(options);
  const [query, setQuery] = useState('');
  const visible = query ? list.filter((option) => option.label.toLowerCase().includes(query.toLowerCase())) : list;

  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => {
        const value = Array.isArray(field.value) ? field.value : [];
        const toggle = (v) => field.onChange(value.includes(v) ? value.filter((x) => x !== v) : [...value, v]);
        return (
          <FormField as="fieldset" label={label} hint={hint} error={error} required={required} className={className}>
            {(ids) => (
              <div className={cx('rounded-btn border bg-white', error ? 'border-danger' : 'border-line')} aria-describedby={ids['aria-describedby']}>
                {value.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 border-b border-line-soft p-2">
                    {value.map((v) => {
                      const option = list.find((o) => o.value === v);
                      return (
                        <span key={v} className="inline-flex items-center gap-1 rounded-full bg-primary-50 px-2 py-0.5 text-xs font-medium text-primary-700">
                          {option?.label ?? v}
                          <button type="button" aria-label={`Remove ${option?.label ?? v}`} className="rounded-full hover:bg-primary-100" onClick={() => toggle(v)}><X size={12} aria-hidden="true" /></button>
                        </span>
                      );
                    })}
                  </div>
                )}
                {searchable && (
                  <div className="relative border-b border-line-soft">
                    <Search size={14} aria-hidden="true" className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-faint" />
                    <input type="search" aria-label={`Search ${label || name}`} value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search…" className="w-full rounded-t-btn py-2 pl-8 pr-3 text-sm outline-none" />
                  </div>
                )}
                <div className={cx('overflow-y-auto p-1', maxHeight)}>
                  {remote.loading && <div className="px-2 py-1.5 text-sm text-ink-muted">Loading…</div>}
                  {!remote.loading && visible.length === 0 && <div className="px-2 py-1.5 text-sm text-ink-muted">No options</div>}
                  {visible.map((option) => (
                    <label key={option.value} className="flex cursor-pointer items-center gap-2 rounded-md px-2 py-1.5 text-sm text-ink-body hover:bg-surface-subtle">
                      <input type="checkbox" className="h-4 w-4 rounded border-line-strong text-primary focus:ring-primary" checked={value.includes(option.value)} onChange={() => toggle(option.value)} onBlur={field.onBlur} disabled={option.disabled} />
                      {option.label}
                    </label>
                  ))}
                </div>
              </div>
            )}
          </FormField>
        );
      }}
    />
  );
}

export function Checkbox({ name, label, description, className, ...rest }) {
  const { register, error } = useField(name);
  const id = useId();
  return (
    <div className={cx('space-y-1', className)}>
      <label htmlFor={id} className="flex cursor-pointer items-start gap-2.5">
        <input id={id} type="checkbox" className="mt-0.5 h-4 w-4 rounded border-line-strong text-primary focus:ring-primary" aria-invalid={error ? true : undefined} aria-describedby={error ? `${id}-error` : undefined} {...register(name)} {...rest} />
        <span>
          <span className="block text-sm font-medium text-ink-body">{label}</span>
          {description && <span className="block text-xs text-ink-muted">{description}</span>}
        </span>
      </label>
      {error && <p id={`${id}-error`} role="alert" className="text-xs font-medium text-danger-700">{error}</p>}
    </div>
  );
}

export function RadioGroup({ name, label, hint, required, options, inline = false, className }) {
  const { register, error } = useField(name);
  const list = normalise(options);
  return (
    <FormField as="fieldset" label={label} hint={hint} error={error} required={required} className={className}>
      {(ids) => (
        <div role="radiogroup" aria-describedby={ids['aria-describedby']} aria-invalid={ids['aria-invalid']} className={cx(inline ? 'flex flex-wrap gap-4' : 'space-y-2')}>
          {list.map((option) => (
            <label key={option.value} className="flex cursor-pointer items-center gap-2 text-sm text-ink-body">
              <input type="radio" value={option.value} className="h-4 w-4 border-line-strong text-primary focus:ring-primary" disabled={option.disabled} {...register(name)} />
              {option.label}
            </label>
          ))}
        </div>
      )}
    </FormField>
  );
}

/* ---------------------------------------------------------------- files */

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes)) return '';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/** True when `file` matches an accept list like "image/*,.pdf,application/zip". */
export function matchesAccept(file, accept) {
  if (!accept) return true;
  const name = (file.name || '').toLowerCase();
  const type = (file.type || '').toLowerCase();
  return accept.split(',').map((rule) => rule.trim().toLowerCase()).filter(Boolean).some((rule) => {
    if (rule.startsWith('.')) return name.endsWith(rule);
    if (rule.endsWith('/*')) return type.startsWith(rule.slice(0, -1));
    return type === rule;
  });
}

/** Returns an error message, or '' when every file passes. */
export function validateFiles(files, { accept, maxSize, maxFiles } = {}) {
  const list = [...(files || [])];
  if (maxFiles && list.length > maxFiles) return `You can attach at most ${maxFiles} file${maxFiles === 1 ? '' : 's'}.`;
  for (const file of list) {
    if (!matchesAccept(file, accept)) return `"${file.name}" is not an allowed file type.`;
    if (maxSize && file.size > maxSize) return `"${file.name}" is larger than ${formatBytes(maxSize)}.`;
  }
  return '';
}

/**
 * File input with type/size/count validation. Value is File[] (multiple) or
 * File | null. Invalid picks are rejected and reported as a field error.
 */
export function FileUpload({ name, label, hint, required, className, accept, maxSize, maxFiles, multiple = false, disabled }) {
  const { control, error, setError, clearErrors } = useField(name);
  const input = useRef(null);
  const [dragging, setDragging] = useState(false);
  const rules = [accept && `Allowed: ${accept}`, maxSize && `max ${formatBytes(maxSize)}`, multiple && maxFiles && `up to ${maxFiles} files`].filter(Boolean).join(' · ');

  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => {
        const current = multiple ? (Array.isArray(field.value) ? field.value : []) : (field.value ? [field.value] : []);
        const accept_ = (picked) => {
          const next = multiple ? [...current, ...picked] : picked.slice(0, 1);
          const problem = validateFiles(next, { accept, maxSize, maxFiles: multiple ? maxFiles : 1 });
          if (problem) { setError(name, { type: 'file', message: problem }); return; }
          clearErrors(name);
          field.onChange(multiple ? next : next[0] || null);
        };
        const remove = (index) => {
          const next = current.filter((_, i) => i !== index);
          field.onChange(multiple ? next : null);
        };
        return (
          <FormField label={label} hint={hint || rules} error={error} required={required} className={className}>
            {(ids) => (
              <div>
                <div
                  className={cx('flex flex-col items-center gap-2 rounded-btn border-2 border-dashed px-4 py-6 text-center transition', dragging ? 'border-primary bg-primary-50' : error ? 'border-danger' : 'border-line', disabled && 'opacity-60')}
                  onDragOver={(event) => { event.preventDefault(); if (!disabled) setDragging(true); }}
                  onDragLeave={() => setDragging(false)}
                  onDrop={(event) => { event.preventDefault(); setDragging(false); if (!disabled) accept_([...event.dataTransfer.files]); }}
                >
                  <Upload size={20} aria-hidden="true" className="text-ink-faint" />
                  <span className="text-sm text-ink-soft">Drag files here or</span>
                  <button type="button" disabled={disabled} className="text-sm font-semibold text-primary hover:underline" onClick={() => input.current?.click()}>browse</button>
                  <input
                    ref={input}
                    type="file"
                    className="sr-only"
                    accept={accept}
                    multiple={multiple}
                    disabled={disabled}
                    onBlur={field.onBlur}
                    onChange={(event) => { accept_([...event.target.files]); event.target.value = ''; }}
                    {...ids}
                  />
                </div>
                {current.length > 0 && (
                  <ul className="mt-2 space-y-1">
                    {current.map((file, index) => (
                      <li key={`${file.name}-${index}`} className="flex items-center justify-between gap-2 rounded-btn bg-surface-subtle px-3 py-1.5 text-sm">
                        <span className="flex min-w-0 items-center gap-2"><Check size={14} aria-hidden="true" className="text-success" /><span className="truncate">{file.name}</span><span className="text-xs text-ink-muted">{formatBytes(file.size)}</span></span>
                        <button type="button" aria-label={`Remove ${file.name}`} className="rounded-full p-1 text-ink-muted hover:bg-surface-sunken" onClick={() => remove(index)}><X size={14} aria-hidden="true" /></button>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </FormField>
        );
      }}
    />
  );
}
